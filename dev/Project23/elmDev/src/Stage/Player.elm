module Stage.Player exposing
    ( Playback
    , Phase(..)
    , ViewMode(..)
    , Msg(..)
    , Key(..)
    , Outcome(..)
    , Result
    , PickedChoice
    , init
    , update
    , view
    , currentBeat
    , activeActor
    )

{-| 無狀態的舞台播放器。

設計原則：
- 播放器不持有任何遊戲狀態（不 import Domain.*）。它只依賴 `Stage.Script.Script` 這份輸入格式。
- 所有演出進度都放在呼叫端保存的 `Playback` 值裡，`update` / `view` 都是純函式。
- 播放結束（或每次做出選擇）時，透過 `Outcome` 把結果交還呼叫端：
  - `ChoiceMade`：當下選了哪個選項（正式流程可立即寫回引擎）；
  - `Completed`：整份播放結果（依序的選擇清單）。
- 操作：空白鍵＝下一句（按住快進）；↑↓ 移動選項、Enter 確認；滑鼠點擊對話框推進、點選項直接選擇。
- 打字機：由外部每 30ms 送一次 `Tick` 推進字數；按住空白鍵時額外每 80ms 送 `FastTick`。

@docs Playback, Phase, Msg, Key, Outcome, Result, PickedChoice
@docs init, update, view, currentBeat, activeActor

-}

import Dict exposing (Dict)
import Html exposing (Html, button, div, img, p, span, text)
import Html.Attributes exposing (alt, class, classList, disabled, src, style, title)
import Html.Events exposing (onClick)
import Html.Keyed as Keyed
import Stage.Script as StageScript exposing (Beat(..), Flow(..))
import Stage.Script exposing (ChoiceBeatData, ChoiceOption, LineBeatData, Script)


type alias PickedChoice =
    { beatId : String
    , optionIndex : Int
    , label : String
    }


{-| 播放結束時交還給呼叫端的結果。
-}
type alias Result =
    { scriptId : String
    , scriptTitle : String
    , choices : List PickedChoice
    }


type Phase
    = Playing
    | Finished Result


{-| 顯示模式：
    Theater＝劇院模式（預設），事件圖佔畫面上方、下方預留對話框空間，避免對話框擋住背景圖；
    FullScreen＝全畫面模式，背景滿版、對話框疊在下方（傳統版面）。
-}
type ViewMode
    = Theater
    | FullScreen


{-| 一次播放的全部進度（由呼叫端保存，播放器本身無狀態）。
    showStand 控制是否顯示右側空間的前景去背立繪，預設開啟。
    showAvatar 控制是否顯示對話框左方外側的去背大頭像，預設開啟。
    viewMode 控制劇院／全畫面版面，預設劇院模式。
-}
type alias Playback =
    { cursor : Int
    , revealed : Int
    , selected : Int
    , choices : List PickedChoice
    , vars : Dict String Int
    , phase : Phase
    , fastForward : Bool
    , showStand : Bool
    , showAvatar : Bool
    , viewMode : ViewMode
    }


type Key
    = SpaceKey
    | EnterKey
    | ArrowUpKey
    | ArrowDownKey
    | OtherKey


type Msg
    = Tick
    | FastTick
    | KeyDown Key Bool
    | KeyUp Key
    | ClickAdvance
    | ClickOption Int
    | ToggleStand
    | ToggleAvatar
    | ToggleViewMode
    | Abort


type Outcome
    = ChoiceMade PickedChoice
    | Completed Result



-- 查詢


currentBeat : Script -> Playback -> Maybe Beat
currentBeat script playback =
    List.drop playback.cursor script.beats
        |> List.head


activeActor : Script -> Playback -> Maybe StageScript.CastMember
activeActor script playback =
    let
        latestSpeaker =
            script.beats
                |> List.take (playback.cursor + 1)
                |> List.filterMap
                    (\beat ->
                        case beat of
                            LineBeat line ->
                                case line.speaker of
                                    StageScript.Character id ->
                                        Just id

                                    _ ->
                                        Nothing

                            _ ->
                                Nothing
                    )
                |> List.reverse
                |> List.head
    in
    case Maybe.andThen (\id -> StageScript.castMember id script) latestSpeaker of
        Just member ->
            Just member

        Nothing ->
            List.head script.cast



-- 初始化


init : Script -> Playback
init script =
    let
        start =
            { cursor = 0
            , revealed = 0
            , selected = 0
            , choices = []
            , vars = script.initialVars
            , phase = Playing
            , fastForward = False
            , showStand = True
            , showAvatar = True
            , viewMode = Theater
            }
    in
    if List.isEmpty script.beats then
        Tuple.first (finish script start)

    else
        Tuple.first (enterBeat script 0 start)



-- UPDATE


update : Msg -> Script -> Playback -> ( Playback, List Outcome )
update msg script playback =
    case msg of
        ToggleStand ->
            ( { playback | showStand = not playback.showStand }, [] )

        ToggleAvatar ->
            ( { playback | showAvatar = not playback.showAvatar }, [] )

        ToggleViewMode ->
            ( { playback
                | viewMode =
                    case playback.viewMode of
                        Theater ->
                            FullScreen

                        FullScreen ->
                            Theater
              }
            , []
            )

        _ ->
            updatePlaying msg script playback


updatePlaying : Msg -> Script -> Playback -> ( Playback, List Outcome )
updatePlaying msg script playback =
    case playback.phase of
        Finished _ ->
            ( playback, [] )

        Playing ->
            case msg of
                Tick ->
                    case currentBeat script playback of
                        Just (LineBeat line) ->
                            if playback.revealed < String.length line.text then
                                ( { playback | revealed = playback.revealed + 1 }, [] )

                            else
                                ( playback, [] )

                        _ ->
                            ( playback, [] )

                FastTick ->
                    if not playback.fastForward then
                        ( playback, [] )

                    else
                        case currentBeat script playback of
                            Just (LineBeat _) ->
                                advanceLine script playback

                            Just (ChoiceBeat _) ->
                                ( { playback | fastForward = False }, [] )

                            _ ->
                                ( { playback | fastForward = False }, [] )

                KeyDown key isRepeat ->
                    case key of
                        SpaceKey ->
                            if isRepeat then
                                -- 長按的重複事件交給 FastTick 處理
                                ( playback, [] )

                            else
                                case currentBeat script playback of
                                    Just (LineBeat _) ->
                                        advanceLine script { playback | fastForward = True }

                                    _ ->
                                        ( playback, [] )

                        EnterKey ->
                            case currentBeat script playback of
                                Just (LineBeat _) ->
                                    advanceLine script playback

                                Just (ChoiceBeat _) ->
                                    pickOption script playback.selected playback

                                _ ->
                                    ( playback, [] )

                        ArrowDownKey ->
                            ( moveSelection 1 script playback, [] )

                        ArrowUpKey ->
                            ( moveSelection -1 script playback, [] )

                        OtherKey ->
                            ( playback, [] )

                KeyUp key ->
                    case key of
                        SpaceKey ->
                            ( { playback | fastForward = False }, [] )

                        _ ->
                            ( playback, [] )

                ClickAdvance ->
                    case currentBeat script playback of
                        Just (LineBeat _) ->
                            advanceLine script playback

                        _ ->
                            ( playback, [] )

                ClickOption optionIndex ->
                    case currentBeat script playback of
                        Just (ChoiceBeat _) ->
                            pickOption script optionIndex playback

                        _ ->
                            ( playback, [] )

                Abort ->
                    ( playback, [] )

                ToggleStand ->
                    ( playback, [] )

                ToggleAvatar ->
                    ( playback, [] )

                ToggleViewMode ->
                    ( playback, [] )



-- 流程推進


advanceLine : Script -> Playback -> ( Playback, List Outcome )
advanceLine script playback =
    case currentBeat script playback of
        Just (LineBeat line) ->
            goFlow script playback.cursor line.next playback

        _ ->
            ( playback, [] )


goFlow : Script -> Int -> Flow -> Playback -> ( Playback, List Outcome )
goFlow script fromIndex flow playback =
    case resolveFlow script fromIndex flow of
        Just nextIndex ->
            enterBeat script nextIndex playback

        Nothing ->
            finish script playback


resolveFlow : Script -> Int -> Flow -> Maybe Int
resolveFlow script fromIndex flow =
    case flow of
        NextBeat ->
            if fromIndex + 1 < List.length script.beats then
                Just (fromIndex + 1)

            else
                Nothing

        Goto id ->
            StageScript.findBeatIndex id script

        FlowEnd ->
            Nothing


{-| 進入指定 index 的 beat；若落在分歧節點則立即求值並跳轉（最多 32 層）。
-}
enterBeat : Script -> Int -> Playback -> ( Playback, List Outcome )
enterBeat script index playback =
    enterLoop script index playback 0


enterLoop : Script -> Int -> Playback -> Int -> ( Playback, List Outcome )
enterLoop script index playback depth =
    if depth > 32 then
        finish script playback

    else
        case List.drop index script.beats |> List.head of
            Nothing ->
                finish script playback

            Just (BranchBeat branch) ->
                let
                    target =
                        if evalCondition playback.vars branch.condition then
                            branch.trueNext

                        else
                            branch.falseNext
                in
                case resolveFlow script index target of
                    Just nextIndex ->
                        enterLoop script nextIndex playback (depth + 1)

                    Nothing ->
                        finish script playback

            Just (ChoiceBeat choiceBeat) ->
                ( { playback
                    | cursor = index
                    , revealed = 0
                    , selected = firstSelectable choiceBeat.options
                  }
                , []
                )

            Just (LineBeat _) ->
                ( { playback | cursor = index, revealed = 0 }, [] )


finish : Script -> Playback -> ( Playback, List Outcome )
finish script playback =
    let
        result =
            { scriptId = script.id
            , scriptTitle = script.title
            , choices = List.reverse playback.choices
            }
    in
    ( { playback | phase = Finished result, fastForward = False }
    , [ Completed result ]
    )



-- 選項


pickOption : Script -> Int -> Playback -> ( Playback, List Outcome )
pickOption script optionIndex playback =
    case currentBeat script playback of
        Just (ChoiceBeat choiceBeat) ->
            case List.filter (\option -> option.index == optionIndex) choiceBeat.options |> List.head of
                Just option ->
                    if option.enabled then
                        let
                            picked =
                                { beatId = choiceBeat.id
                                , optionIndex = option.index
                                , label = option.label
                                }

                            playback1 =
                                { playback
                                    | choices = picked :: playback.choices
                                    , vars = List.foldl applyVarOp playback.vars option.vars
                                    , fastForward = False
                                }

                            ( playback2, outcomes ) =
                                goFlow script playback.cursor option.next playback1
                        in
                        ( playback2, ChoiceMade picked :: outcomes )

                    else
                        ( playback, [] )

                Nothing ->
                    ( playback, [] )

        _ ->
            ( playback, [] )


firstSelectable : List ChoiceOption -> Int
firstSelectable options =
    options
        |> List.filter .enabled
        |> List.head
        |> Maybe.map .index
        |> Maybe.withDefault 0


moveSelection : Int -> Script -> Playback -> Playback
moveSelection direction script playback =
    case currentBeat script playback of
        Just (ChoiceBeat choiceBeat) ->
            let
                selectable =
                    List.filter .enabled choiceBeat.options
            in
            case selectable of
                [] ->
                    playback

                options ->
                    let
                        currentPos =
                            options
                                |> List.indexedMap Tuple.pair
                                |> List.filter (\( _, option ) -> option.index == playback.selected)
                                |> List.head
                                |> Maybe.map Tuple.first
                                |> Maybe.withDefault 0

                        nextPos =
                            modBy (List.length options) (currentPos + direction)

                        nextOption =
                            List.drop nextPos options |> List.head
                    in
                    case nextOption of
                        Just option ->
                            { playback | selected = option.index }

                        Nothing ->
                            playback

        _ ->
            playback



-- 腳本變數


applyVarOp : StageScript.VarOp -> Dict String Int -> Dict String Int
applyVarOp op vars =
    case op of
        StageScript.SetVar key ->
            Dict.insert key 1 vars

        StageScript.ClearVar key ->
            Dict.remove key vars

        StageScript.AddVar key delta ->
            Dict.update key (\current -> Just (Maybe.withDefault 0 current + delta)) vars


evalCondition : Dict String Int -> StageScript.Condition -> Bool
evalCondition vars condition =
    case condition of
        StageScript.HasVar key ->
            Dict.member key vars

        StageScript.AllVars keys ->
            List.all (\key -> Dict.member key vars) keys

        StageScript.VarAtLeast key threshold ->
            Maybe.withDefault 0 (Dict.get key vars) >= threshold

        StageScript.AllOf conditions ->
            List.all (evalCondition vars) conditions

        StageScript.AlwaysTrue ->
            True



-- VIEW


view : { closeLabel : Maybe String } -> Script -> Playback -> Html Msg
view config script playback =
    let
        beat =
            currentBeat script playback

        actor =
            activeActor script playback

        modeClass =
            case playback.viewMode of
                Theater ->
                    "stage-mode-theater"

                FullScreen ->
                    "stage-mode-full"
    in
    div [ class ("stage-overlay " ++ modeClass) ]
        [ div (class "stage-scene" :: backdropStyle script) []
        , div [ class "stage-topbar" ]
            [ span [ class "stage-title" ] [ text ("▶ " ++ script.title) ]
            , div [ class "stage-topbar-actions" ]
                [ button
                    [ class "stage-toggle stage-mode-toggle"
                    , classList [ ( "on", playback.viewMode == Theater ) ]
                    , onClick ToggleViewMode
                    , title "切換顯示模式（劇院／全畫面）"
                    ]
                    [ text
                        (if playback.viewMode == Theater then
                            "模式：劇院"

                         else
                            "模式：全畫面"
                        )
                    ]
                , button
                    [ class "stage-toggle"
                    , classList [ ( "on", playback.showStand ) ]
                    , onClick ToggleStand
                    , title "切換前景立繪顯示"
                    ]
                    [ text (if playback.showStand then "立繪：開" else "立繪：關") ]
                , button
                    [ class "stage-toggle"
                    , classList [ ( "on", playback.showAvatar ) ]
                    , onClick ToggleAvatar
                    , title "切換對話框左側大頭像顯示"
                    ]
                    [ text (if playback.showAvatar then "大頭像：開" else "大頭像：關") ]
                , case config.closeLabel of
                    Just label ->
                        button [ class "stage-close", onClick Abort ] [ text label ]

                    Nothing ->
                        text ""
                ]
            ]
        , if playback.showStand then
            case actor of
                Just member ->
                    viewActor member beat

                Nothing ->
                    text ""

          else
            text ""
        , if playback.showAvatar then
            case actor of
                Just member ->
                    viewAvatar member beat

                Nothing ->
                    text ""

          else
            text ""
        , case playback.phase of
            Finished _ ->
                div [ class "stage-dialogue" ]
                    [ div [ class "stage-namebar" ]
                        [ span [ class "stage-speaker narrator" ] [ text "— 劇終 —" ] ]
                    , p [ class "stage-text" ] [ text "播放結束。" ]
                    ]

            Playing ->
                case beat of
                    Just (LineBeat line) ->
                        viewDialogue script line playback

                    Just (ChoiceBeat choiceBeat) ->
                        viewChoiceBeat choiceBeat playback

                    _ ->
                        text ""
        , div [ class "stage-footer" ]
            [ text "空白鍵：下一句（按住快進）　↑↓：選擇　Enter：確認　滑鼠點擊：推進／選擇" ]
        ]


backdropStyle : Script -> List (Html.Attribute msg)
backdropStyle script =
    case script.backdropUrl of
        Just url ->
            [ style "background-image" ("url('" ++ url ++ "')") ]

        Nothing ->
            []


{-| 依當前 beat 的動作提示，算出情緒動畫 class 與 Keyed 重播用 key。
    立繪（showStand）與大頭像（showAvatar）共用同一組情緒位置變化。
-}
motionForBeat : StageScript.CastMember -> Maybe Beat -> ( String, String )
motionForBeat member maybeBeat =
    case maybeBeat of
        Just (LineBeat line) ->
            case List.filter (\cue -> cue.actor == member.id) line.motions |> List.head of
                Just cue ->
                    ( " motion-" ++ StageScript.motionName cue.motion
                    , line.id ++ "|" ++ StageScript.motionName cue.motion
                    )

                Nothing ->
                    ( "", line.id ++ "|idle" )

        _ ->
            ( "", "idle" )


viewActor : StageScript.CastMember -> Maybe Beat -> Html Msg
viewActor member maybeBeat =
    let
        ( motionClass, key ) =
            motionForBeat member maybeBeat
    in
    Keyed.node "div" [ class "stage-actor" ]
        [ ( key
          , div [ class "stage-actor-inner" ]
                [ case member.standUrl of
                    Just url ->
                        img [ class ("stage-stand" ++ motionClass), src url, alt member.name ] []

                    Nothing ->
                        div [ class "stage-stand-fallback" ] [ text member.name ]
                ]
          )
        ]


{-| 對話框左方外側的去背大頭像，與立繪套用相同的情緒位置變化。
-}
viewAvatar : StageScript.CastMember -> Maybe Beat -> Html Msg
viewAvatar member maybeBeat =
    let
        ( motionClass, key ) =
            motionForBeat member maybeBeat
    in
    Keyed.node "div" [ class "stage-avatar" ]
        [ ( key
          , case member.avatarUrl of
                Just url ->
                    img [ class ("stage-avatar-img" ++ motionClass), src url, alt member.name ] []

                Nothing ->
                    div [ class "stage-avatar-fallback" ] [ text member.name ]
          )
        ]


viewDialogue : Script -> LineBeatData -> Playback -> Html Msg
viewDialogue script line playback =
    let
        totalChars =
            String.length line.text

        typing =
            playback.revealed < totalChars

        shown =
            String.left playback.revealed line.text

        isNarrator =
            line.speaker == StageScript.Narrator

        isInnerThought =
            line.speaker == StageScript.InnerThought

        speakerClass =
            if isInnerThought then
                "stage-speaker inner-thought"

            else if isNarrator then
                "stage-speaker narrator"

            else
                "stage-speaker"

        dialogueClass =
            if isInnerThought then
                "stage-dialogue inner-thought"

            else
                "stage-dialogue"
    in
    div [ class dialogueClass, onClick ClickAdvance ]
        [ div [ class "stage-namebar" ]
            [ span [ class speakerClass ]
                [ text (StageScript.speakerLabel script line.speaker) ]
            , case line.expression of
                Just expression ->
                    span [ class "stage-expr" ] [ text expression ]

                Nothing ->
                    text ""
            , case line.sfx of
                Just sfx ->
                    span [ class "stage-sfx" ] [ text ("♪ " ++ sfx) ]

                Nothing ->
                    text ""
            , span [ class "stage-counter" ]
                [ text
                    (String.fromInt (visiblePosition script playback)
                        ++ " / "
                        ++ String.fromInt (List.length (visibleBeats script))
                    )
                ]
            ]
        , p [ class ("stage-text" ++ (if isInnerThought then " inner-thought" else "")) ]
            [ text shown
            , if typing then
                span [ class "stage-caret" ] [ text "▍" ]

              else
                text ""
            ]
        ]


{-| 不含分歧節點的可見 beat（用於進度顯示）。
-}
visibleBeats : Script -> List Beat
visibleBeats script =
    List.filter isVisibleBeat script.beats


isVisibleBeat : Beat -> Bool
isVisibleBeat beat =
    case beat of
        BranchBeat _ ->
            False

        _ ->
            True


visiblePosition : Script -> Playback -> Int
visiblePosition script playback =
    script.beats
        |> List.take (playback.cursor + 1)
        |> List.filter isVisibleBeat
        |> List.length


viewChoiceBeat : ChoiceBeatData -> Playback -> Html Msg
viewChoiceBeat choiceBeat playback =
    div [ class "stage-choice-panel" ]
        [ div [ class "stage-choice-prompt" ]
            [ text (Maybe.withDefault "請選擇你的回應" choiceBeat.prompt) ]
        , div [ class "stage-choice-list" ]
            (List.map (viewOption playback.selected) choiceBeat.options)
        ]


viewOption : Int -> ChoiceOption -> Html Msg
viewOption selected option =
    button
        [ class "stage-choice-btn"
        , classList
            [ ( "selected", option.index == selected )
            , ( "locked", not option.enabled )
            ]
        , disabled (not option.enabled)
        , onClick (ClickOption option.index)
        ]
        [ span [ class "stage-choice-label" ] [ text option.label ]
        , case option.lockReason of
            Just reason ->
                span [ class "stage-choice-lock" ] [ text ("🔒 " ++ reason) ]

            Nothing ->
                text ""
        ]
