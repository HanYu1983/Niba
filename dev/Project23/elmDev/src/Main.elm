port module Main exposing (..)

import Browser
import Browser.Events
import Browser.Navigation as Nav
import Contract.StageAdapter as StageAdapter
import Contract.ViewModel as VM
import Dict
import Domain.Data as Data
import Domain.Engine as Engine
import Domain.ImageManifest as ImageManifest exposing (ImageManifest)
import Domain.Save as Save
import Domain.Types exposing (ActionId, ActionResult(..), EventId, HeroineId, ItemId, LocationId, NextScreen(..), PlayerStats)
import Html exposing (..)
import Html.Attributes exposing (..)
import Html.Events exposing (onClick, onInput)
import Json.Decode as Decode exposing (Value)
import Json.Encode as Encode
import Set
import Stage.Player as Stage
import Stage.Script as StageScript
import Time
import Url



-- PORTS（全螢幕）


port toggleFullscreen : () -> Cmd msg


port fullscreenChanged : (Bool -> msg) -> Sub msg


port playSfx : String -> Cmd msg


port setBgm : String -> Cmd msg


port setMuted : Bool -> Cmd msg


-- 記憶槽位（localStorage）：寫入、更新最後遊玩、讀取全部


port saveSlot : Value -> Cmd msg


port markLastSlot : Int -> Cmd msg


port loadSlots : () -> Cmd msg


port slotsLoaded : (Value -> msg) -> Sub msg



-- MAIN


main : Program Value Model Msg
main =
    Browser.application
        { init = init
        , view = view
        , update = update
        , subscriptions = subscriptions
        , onUrlChange = UrlChanged
        , onUrlRequest = LinkClicked
        }



-- MODEL


type Tab
    = MapTab
    | FocusTab
    | ProfileTab
    | InventoryTab
    | StatsTab
    | StageTestTab


type Screen
    = TitleScreen
    | GameScreen


type TitleAction
    = TitleMenu
    | TitleNewSlot
    | TitleLoadSlot


type Mode
    = NormalMode
    | LocationMode LocationId
    | DialogueMode
    | SettlementMode
    | EndingMode


type alias RevokePrompt =
    { eventId : EventId
    , message : String
    }


{-| 舞台播放的用途：測試頁播放（只回傳結果，不動遊戲狀態）／正式事件播放（播完重放引擎結算）。
-}
type StagePurpose
    = TestPlayback
    | EventPlayback EventId


{-| 進行中的舞台播放：劇本（播放器格式）＋播放進度＋用途。
-}
type alias StageSession =
    { script : StageScript.Script
    , playback : Stage.Playback
    , purpose : StagePurpose
    }


type alias Model =
    { key : Nav.Key
    , url : Url.Url
    , gameData : Maybe Data.GameData
    , images : ImageManifest
    , state : Domain.Types.GameState
    , screen : Screen
    , titleAction : TitleAction
    , titleMessage : Maybe String
    , activeSlot : Maybe Int
    , saveStore : Save.SaveStore
    , tab : Tab
    , mode : Mode
    , pendingRevoke : Maybe RevokePrompt
    , toast : Maybe String
    , loadError : Maybe String
    , testEventId : String
    , stage : Maybe StageSession
    , stageResult : Maybe Stage.Result
    , stageError : Maybe String
    , isFullscreen : Bool
    , muted : Bool
    , currentBgm : String
    }


placeholderState : Domain.Types.GameState
placeholderState =
    { clock =
        { day = 1
        , maxDay = 21
        , slot = Domain.Types.Morning
        , isHoliday = False
        , weather = Domain.Types.Cloudy
        , eveningRainChance = 0
        }
    , player =
        { stamina = 0
        , maxStamina = 100
        , money = 0
        , stats = PlayerStats 0 0 0
        , inventory = Dict.empty
        , flags = Set.empty
        }
    , focus = { maxSlots = 0, slots = [] }
    , heroines = Dict.empty
    , locations = Dict.empty
    , events = Dict.empty
    , intels = Dict.empty
    , activeDialogue = Nothing
    , lastSettlement = Nothing
    , endingResult = Nothing
    , dailySupplyUses = Dict.empty
    , currentLocationId = ""
    , rngSeed = 0
    , itemNames = Dict.empty
    , actionCounts = Dict.empty
    }


init : Value -> Url.Url -> Nav.Key -> ( Model, Cmd Msg )
init flags url key =
    let
        baseModel =
            { key = key
            , url = url
            , gameData = Nothing
            , images = ImageManifest.empty
            , state = placeholderState
            , screen = TitleScreen
            , titleAction = TitleMenu
            , titleMessage = Nothing
            , activeSlot = Nothing
            , saveStore = Save.emptyStore
            , tab = MapTab
            , mode = NormalMode
            , pendingRevoke = Nothing
            , toast = Nothing
            , loadError = Nothing
            , testEventId = "ev_lin_chat1"
            , stage = Nothing
            , stageResult = Nothing
            , stageError = Nothing
            , isFullscreen = False
            , muted = False
            , currentBgm = ""
            }
    in
    case Decode.decodeValue (Decode.field "gameData" Data.decodeGameData) flags of
        Ok gameData ->
            let
                images =
                    Decode.decodeValue (Decode.field "imageManifest" ImageManifest.decode) flags
                        |> Result.withDefault ImageManifest.empty
            in
            ( { baseModel
              | gameData = Just gameData
              , images = images
              , currentBgm = "bgm_romance"
              }
            , setBgm "bgm_romance"
            )

        Err err ->
            ( { baseModel | loadError = Just (Decode.errorToString err) }
            , Cmd.none
            )



-- UPDATE


type Msg
    = LinkClicked Browser.UrlRequest
    | UrlChanged Url.Url
    | SwitchTab Tab
    | OpenLocation LocationId
    | BackToMap
    | ExecuteAction LocationId ActionId
    | BuyItem ItemId Int
    | UseSupplyItem ItemId
    | SwitchFocus Int HeroineId
    | StartEvent EventId
    | ConfirmRevoke
    | CancelRevoke
    | AcknowledgeSettlement
    | RestartGame
    | ClearToast
    | StageInput String
    | StagePlay
    | StageDemo
    | StageMsg Stage.Msg
    | ToggleFullscreen
    | FullscreenChanged Bool
    | ToggleMute
    | GoToTitle
    | TitleNewGame
    | TitleContinue
    | TitleLoad
    | TitleCancel
    | TitleChooseNewSlot Int
    | TitleChooseLoadSlot Int
    | SlotsLoaded Value


modeFor : NextScreen -> Mode -> Mode
modeFor nextScreen currentMode =
    case nextScreen of
        StayMap ->
            currentMode

        EnterDialogue ->
            DialogueMode

        ShowSettlement ->
            SettlementMode

        ShowEnding ->
            EndingMode


{-| 在既有指令後附加一個音效指令。
-}
withSfx : String -> ( Model, Cmd Msg ) -> ( Model, Cmd Msg )
withSfx id ( nextModel, cmd ) =
    ( nextModel, Cmd.batch [ cmd, playSfx id ] )


applyResult : Model -> ( Domain.Types.GameState, ActionResult ) -> ( Model, Cmd Msg )
applyResult model ( newState, result ) =
    case result of
        ActionSuccess { nextScreen, toastMessage } ->
            let
                sfx =
                    case nextScreen of
                        ShowSettlement ->
                            "sfx_settlement"

                        ShowEnding ->
                            "sfx_confirm"

                        _ ->
                            "sfx_action"
            in
            ( { model
              | state = newState
              , mode = modeFor nextScreen model.mode
              , toast = toastMessage
              , pendingRevoke = Nothing
              }
            , playSfx sfx
            )

        ActionFailure { reason, message } ->
            let
                prompt =
                    if reason == Domain.Types.RequireRevokeConfirm then
                        model.pendingRevoke

                    else
                        Nothing
            in
            ( { model | toast = Just message, pendingRevoke = prompt }
            , playSfx "sfx_error"
            )


{-| 正式事件開始後，把事件劇本轉成播放器格式並開啟舞台播放。
-}
openEventStage : Model -> EventId -> Model
openEventStage model eventId =
    case Dict.get eventId model.state.events of
        Nothing ->
            model

        Just ev ->
            let
                script =
                    StageAdapter.scriptFromEvent model.images model.state ev
            in
            { model
                | stage =
                    Just
                        { script = script
                        , playback = Stage.init script
                        , purpose = EventPlayback eventId
                        }
            }


{-| 正式事件播放完畢：把播放器回傳的選擇序列重放進引擎，取得結算並切換畫面。
-}
finishEventPlayback : Model -> Stage.Result -> ( Model, Cmd Msg )
finishEventPlayback model result =
    let
        choices =
            List.map (\choice -> ( choice.beatId, choice.optionIndex )) result.choices

        ( newState, actionResult ) =
            Engine.replayEventWithChoices model.state choices
    in
    case actionResult of
        ActionSuccess _ ->
            applyResult { model | stage = Nothing, stageResult = Nothing } ( newState, actionResult )

        ActionFailure { message } ->
            ( { model
                | stage = Nothing
                , mode = NormalMode
                , state = clearActiveDialogue newState
                , toast = Just message
              }
            , Cmd.none
            )


clearActiveDialogue : Domain.Types.GameState -> Domain.Types.GameState
clearActiveDialogue state =
    { state | activeDialogue = Nothing }


{-| 從記憶槽回復遊戲狀態，並更新「最後遊玩的記憶槽」。
-}
loadEntry : Model -> Save.SaveSlotEntry -> ( Model, Cmd Msg )
loadEntry model entry =
    let
        state =
            entry.state

        mode =
            if state.endingResult /= Nothing then
                EndingMode

            else if state.lastSettlement /= Nothing then
                SettlementMode

            else
                NormalMode
    in
    ( { model
        | state = state
        , screen = GameScreen
        , titleAction = TitleMenu
        , titleMessage = Nothing
        , activeSlot = Just entry.slot
        , tab = MapTab
        , mode = mode
        , pendingRevoke = Nothing
        , stage = Nothing
        , stageResult = Nothing
        , stageError = Nothing
        , toast = Just ("已讀取記憶槽 " ++ String.fromInt entry.slot ++ "。")
      }
    , Cmd.batch [ markLastSlot entry.slot, playSfx "sfx_confirm" ]
    )


{-| 依舞台播放進度決定打字機音效：逐字敲擊（節流）、換句鈴聲、確認音。
-}
playbackSfx : StageScript.Script -> Stage.Playback -> Stage.Playback -> Stage.Msg -> Cmd Msg
playbackSfx script before after subMsg =
    let
        typing =
            if after.revealed > before.revealed && modBy 4 after.revealed == 0 then
                [ "sfx_typewriter_key" ]

            else
                []

        lineFinished =
            case Stage.currentBeat script after of
                Just (StageScript.LineBeat line) ->
                    let
                        total =
                            String.length line.text
                    in
                    if total > 0 && before.revealed < total && after.revealed == total then
                        [ "sfx_typewriter_bell" ]

                    else
                        []

                _ ->
                    []

        control =
            case subMsg of
                Stage.ClickOption _ ->
                    [ "sfx_confirm" ]

                Stage.KeyDown Stage.EnterKey _ ->
                    [ "sfx_confirm" ]

                Stage.ClickAdvance ->
                    [ "sfx_click" ]

                _ ->
                    []
    in
    Cmd.batch (List.map playSfx (typing ++ lineFinished ++ control))


{-| 依畫面狀態決定該播的背景音樂。
-}
desiredBgm : Model -> String
desiredBgm model =
    case model.screen of
        TitleScreen ->
            "bgm_romance"

        GameScreen ->
            case model.mode of
                EndingMode ->
                    "bgm_ending"

                _ ->
                    case model.stage of
                        Just _ ->
                            "bgm_romance"

                        Nothing ->
                            "bgm_campus"


{-| 自動記憶：只要遊戲狀態有任何副作用變動（推進時段、買道具、使用補給、
    切換傾心、進入地點、執行行動、事件開始／結算／放棄、重新開始等），
    就寫回玩家開始遊戲時選擇的記憶槽位。純 UI 操作（切分頁、Toast、靜音等）
    不更動 state，因此不會觸發記憶。
-}
autoSaveCmd : Model -> Model -> Cmd Msg
autoSaveCmd before after =
    if
        before.screen == GameScreen
            && before.state /= after.state
    then
        case after.activeSlot of
            Just slot ->
                saveSlot (Save.encodePayload slot after.state)

            Nothing ->
                Cmd.none

    else
        Cmd.none


update : Msg -> Model -> ( Model, Cmd Msg )
update msg model =
    let
        ( nextModel, cmd ) =
            updateCore msg model

        desired =
            desiredBgm nextModel

        bgmCmd =
            if desired == model.currentBgm then
                Cmd.none

            else
                setBgm desired
    in
    ( { nextModel | currentBgm = desired }
    , Cmd.batch [ cmd, bgmCmd, autoSaveCmd model nextModel ]
    )


updateCore : Msg -> Model -> ( Model, Cmd Msg )
updateCore msg model =
    case msg of
        LinkClicked urlRequest ->
            case urlRequest of
                Browser.Internal url ->
                    ( model, Nav.pushUrl model.key (Url.toString url) )

                Browser.External href ->
                    ( model, Nav.load href )

        UrlChanged url ->
            ( { model | url = url }, Cmd.none )

        SwitchTab tab ->
            ( { model | tab = tab, mode = NormalMode, toast = Nothing }, playSfx "sfx_click" )

        OpenLocation locationId ->
            let
                ( newState, result ) =
                    Engine.enterLocation locationId model.state
            in
            case result of
                ActionSuccess _ ->
                    ( { model
                      | state = newState
                      , mode = LocationMode locationId
                      , toast = Nothing
                      }
                    , playSfx "sfx_click"
                    )

                ActionFailure { message } ->
                    ( { model | toast = Just message }, playSfx "sfx_error" )

        BackToMap ->
            ( { model | mode = NormalMode, tab = MapTab, toast = Nothing }, playSfx "sfx_cancel" )

        ExecuteAction locationId actionId ->
            applyResult { model | toast = Nothing } (Engine.executeMapAction model.state locationId actionId)

        BuyItem itemId quantity ->
            applyResult { model | toast = Nothing } (Engine.buyItem model.state itemId quantity)

        UseSupplyItem itemId ->
            applyResult { model | toast = Nothing } (Engine.useSupplyItem model.state itemId)

        SwitchFocus slotIndex heroineId ->
            applyResult { model | toast = Nothing } (Engine.switchFocus model.state slotIndex heroineId)

        StartEvent eventId ->
            let
                prompt =
                    { eventId = eventId, message = "" }

                ( newState, result ) =
                    Engine.startEvent model.state eventId False
            in
            case result of
                ActionFailure { reason, message } ->
                    let
                        sfx =
                            if reason == Domain.Types.RequireRevokeConfirm then
                                "sfx_cancel"

                            else
                                "sfx_error"
                    in
                    if reason == Domain.Types.RequireRevokeConfirm then
                        ( { model
                          | state = newState
                          , pendingRevoke = Just { prompt | message = message }
                          , toast = Nothing
                          }
                        , playSfx sfx
                        )

                    else
                        ( { model | state = newState, toast = Just message, pendingRevoke = Nothing }
                        , playSfx sfx
                        )

                ActionSuccess _ ->
                    let
                        ( nextModel, _ ) =
                            applyResult { model | pendingRevoke = Nothing } ( newState, result )
                    in
                    ( openEventStage nextModel eventId, playSfx "sfx_event_start" )

        ConfirmRevoke ->
            case model.pendingRevoke of
                Nothing ->
                    ( model, Cmd.none )

                Just prompt ->
                    let
                        ( newState, result ) =
                            Engine.startEvent model.state prompt.eventId True
                    in
                    case result of
                        ActionFailure { message } ->
                            ( { model
                                | state = newState
                                , pendingRevoke = Nothing
                                , toast = Just message
                              }
                            , playSfx "sfx_error"
                            )

                        ActionSuccess _ ->
                            let
                                ( nextModel, _ ) =
                                    applyResult { model | pendingRevoke = Nothing } ( newState, result )
                            in
                            ( openEventStage nextModel prompt.eventId, playSfx "sfx_event_start" )

        CancelRevoke ->
            ( { model | pendingRevoke = Nothing, toast = Just "已取消，可先處理尚未完成的主動事件。" }
            , playSfx "sfx_cancel"
            )

        AcknowledgeSettlement ->
            applyResult
                { model | mode = NormalMode, tab = MapTab, toast = Nothing }
                (Engine.acknowledgeSettlement model.state)

        RestartGame ->
            case model.gameData of
                Nothing ->
                    ( model, Cmd.none )

                Just gameData ->
                    ( { model
                      | state = Engine.newGame gameData
                      , tab = MapTab
                      , mode = NormalMode
                      , pendingRevoke = Nothing
                      , stage = Nothing
                      , stageResult = Nothing
                      , stageError = Nothing
                      , toast = Just "新的三週開始了。"
                      }
                    , playSfx "sfx_confirm"
                    )

        ClearToast ->
            ( { model | toast = Nothing }, Cmd.none )

        ToggleFullscreen ->
            ( model, toggleFullscreen () )

        FullscreenChanged active ->
            ( { model | isFullscreen = active }, Cmd.none )

        ToggleMute ->
            ( { model | muted = not model.muted }, setMuted (not model.muted) )

        GoToTitle ->
            ( { model
                | screen = TitleScreen
                , titleAction = TitleMenu
                , titleMessage = Nothing
                , mode = NormalMode
                , tab = MapTab
                , pendingRevoke = Nothing
                , stage = Nothing
                , toast = Nothing
              }
            , Cmd.batch [ loadSlots (), playSfx "sfx_cancel" ]
            )

        TitleNewGame ->
            ( { model | titleAction = TitleNewSlot, titleMessage = Nothing }, playSfx "sfx_click" )

        TitleLoad ->
            ( { model | titleAction = TitleLoadSlot, titleMessage = Nothing }, playSfx "sfx_click" )

        TitleCancel ->
            ( { model | titleAction = TitleMenu, titleMessage = Nothing }, playSfx "sfx_cancel" )

        TitleContinue ->
            case Save.lastEntry model.saveStore of
                Nothing ->
                    ( { model | titleMessage = Just "尚無遊玩紀錄，請先選擇「新遊戲」建立記憶槽。" }
                    , playSfx "sfx_error"
                    )

                Just entry ->
                    loadEntry model entry

        TitleChooseNewSlot slot ->
            case model.gameData of
                Nothing ->
                    ( model, Cmd.none )

                Just gameData ->
                    let
                        newState =
                            Engine.newGame gameData

                        nextModel =
                            { model
                                | state = newState
                                , screen = GameScreen
                                , titleAction = TitleMenu
                                , titleMessage = Nothing
                                , activeSlot = Just slot
                                , tab = MapTab
                                , mode = NormalMode
                                , pendingRevoke = Nothing
                                , stage = Nothing
                                , stageResult = Nothing
                                , stageError = Nothing
                                , toast =
                                    Just
                                        ("新的三週開始，之後每推進一個時段會自動記憶至記憶槽 "
                                            ++ String.fromInt slot
                                            ++ "。"
                                        )
                            }
                    in
                    ( nextModel
                    , Cmd.batch
                        [ saveSlot (Save.encodePayload slot newState)
                        , playSfx "sfx_confirm"
                        ]
                    )

        TitleChooseLoadSlot slot ->
            case Save.entryAt slot model.saveStore of
                Nothing ->
                    ( { model | titleMessage = Just ("記憶槽 " ++ String.fromInt slot ++ " 是空的。") }
                    , playSfx "sfx_error"
                    )

                Just entry ->
                    loadEntry model entry

        SlotsLoaded value ->
            case Decode.decodeValue Save.decodeStore value of
                Ok store ->
                    ( { model | saveStore = store }, Cmd.none )

                Err _ ->
                    ( model, Cmd.none )

        StageInput value ->
            ( { model | testEventId = value, stageError = Nothing }, Cmd.none )

        StagePlay ->
            let
                eventId =
                    String.trim model.testEventId
            in
            case Dict.get eventId model.state.events of
                Nothing ->
                    ( { model
                        | stageError =
                            Just
                                ("找不到事件「"
                                    ++ eventId
                                    ++ "」，請確認事件 ID 是否正確。"
                                )
                        , stageResult = Nothing
                      }
                    , Cmd.none
                    )

                Just ev ->
                    let
                        script =
                            StageAdapter.scriptFromEvent model.images model.state ev
                    in
                    ( { model
                        | stage =
                            Just
                                { script = script
                                , playback = Stage.init script
                                , purpose = TestPlayback
                                }
                        , stageError = Nothing
                        , stageResult = Nothing
                      }
                    , playSfx "sfx_event_start"
                    )

        StageDemo ->
            let
                script =
                    StageAdapter.demoScript model.images
            in
            ( { model
                | stage =
                    Just
                        { script = script
                        , playback = Stage.init script
                        , purpose = TestPlayback
                        }
                , stageError = Nothing
                , stageResult = Nothing
              }
            , playSfx "sfx_event_start"
            )

        StageMsg subMsg ->
            case model.stage of
                Nothing ->
                    ( model, Cmd.none )

                Just session ->
                    case subMsg of
                        Stage.Abort ->
                            case session.purpose of
                                TestPlayback ->
                                    ( { model | stage = Nothing }, playSfx "sfx_cancel" )

                                EventPlayback _ ->
                                    -- 正式事件播放中退出：由於尚未寫回引擎，直接放棄事件即可
                                    ( { model
                                        | stage = Nothing
                                        , mode = NormalMode
                                        , state = clearActiveDialogue model.state
                                        , toast = Just "已放棄事件。"
                                      }
                                    , playSfx "sfx_cancel"
                                    )

                        _ ->
                            let
                                ( nextPlayback, outcomes ) =
                                    Stage.update subMsg session.script session.playback

                                sfxCmd =
                                    playbackSfx session.script session.playback nextPlayback subMsg

                                completedResult =
                                    outcomes
                                        |> List.filterMap
                                            (\outcome ->
                                                case outcome of
                                                    Stage.Completed result ->
                                                        Just result

                                                    _ ->
                                                        Nothing
                                            )
                                        |> List.head
                            in
                            case completedResult of
                                Nothing ->
                                    ( { model
                                        | stage =
                                            Just { session | playback = nextPlayback }
                                      }
                                    , sfxCmd
                                    )

                                Just result ->
                                    case session.purpose of
                                        TestPlayback ->
                                            ( { model
                                                | stage = Nothing
                                                , stageResult = Just result
                                              }
                                            , Cmd.batch [ sfxCmd, playSfx "sfx_settlement" ]
                                            )

                                        EventPlayback _ ->
                                            let
                                                ( nextModel, cmd ) =
                                                    finishEventPlayback model result
                                            in
                                            ( nextModel, Cmd.batch [ sfxCmd, cmd ] )



-- SUBSCRIPTIONS


subscriptions : Model -> Sub Msg
subscriptions model =
    let
        fsSub =
            Sub.batch
                [ fullscreenChanged FullscreenChanged
                , slotsLoaded SlotsLoaded
                ]
    in
    case model.stage of
        Nothing ->
            fsSub

        Just session ->
            Sub.batch
                [ fsSub
                , Browser.Events.onKeyDown stageKeyDown
                , Browser.Events.onKeyUp stageKeyUp
                , Time.every 30 (\_ -> StageMsg Stage.Tick)
                , if session.playback.fastForward then
                    Time.every 80 (\_ -> StageMsg Stage.FastTick)

                  else
                    Sub.none
                ]


stageKeyDown : Decode.Decoder Msg
stageKeyDown =
    Decode.map2
        (\key repeat -> StageMsg (Stage.KeyDown (stageKeyOf key) repeat))
        (Decode.field "key" Decode.string)
        (Decode.oneOf [ Decode.field "repeat" Decode.bool, Decode.succeed False ])


stageKeyUp : Decode.Decoder Msg
stageKeyUp =
    Decode.map
        (\key -> StageMsg (Stage.KeyUp (stageKeyOf key)))
        (Decode.field "key" Decode.string)


stageKeyOf : String -> Stage.Key
stageKeyOf key =
    case key of
        " " ->
            Stage.SpaceKey

        "Enter" ->
            Stage.EnterKey

        "ArrowUp" ->
            Stage.ArrowUpKey

        "ArrowDown" ->
            Stage.ArrowDownKey

        _ ->
            Stage.OtherKey



-- VIEW


view : Model -> Browser.Document Msg
view model =
    case model.loadError of
        Just err ->
            { title = "三週物語｜資料載入失敗"
            , body =
                [ node "style" [] [ text styles ]
                , div [ class "frame-wrap" ]
                    [ div [ class "frame" ]
                        [ div [ class "frame-bg" ] []
                        , div [ class "content" ]
                            [ div [ class "panel" ]
                                [ h2 [] [ text "資料載入失敗" ]
                                , p [] [ text "無法讀取 assets/game-data.json 或解碼內容：" ]
                                , pre [] [ text err ]
                                ]
                            ]
                        ]
                    ]
                ]
            }

        Nothing ->
            case model.screen of
                TitleScreen ->
                    viewTitle model

                GameScreen ->
                    viewGame model


{-| 把 UI 紋理路徑注入 .frame 的 CSS 自訂變數，供按鈕與面板背景套用。
    若某紋理不存在，CSS 的 var(..., none) 會回退到原本純色／玻璃底色。
-}
textureStyle : ImageManifest -> List (Html.Attribute msg)
textureStyle images =
    let
        texVar name texId wash =
            case ImageManifest.textureUrl images texId of
                Just url ->
                    let
                        value =
                            if String.isEmpty wash then
                                "url('" ++ url ++ "')"

                            else
                                wash ++ ", url('" ++ url ++ "')"
                    in
                    [ "--" ++ name ++ ": " ++ value ]

                Nothing ->
                    []

        declarations =
            texVar "tex-panel" "tex_panel" "linear-gradient(rgba(255,252,253,0.62), rgba(255,252,253,0.62))"
                ++ texVar "tex-button" "tex_button" ""
                ++ texVar "tex-card" "tex_card" "linear-gradient(rgba(255,255,255,0.72), rgba(255,255,255,0.72))"
    in
    if List.isEmpty declarations then
        []

    else
        -- Elm 0.19 的 Html.Attributes.style 用 domNode.style[key]=... 無法設 CSS 自訂屬性，
        -- 需以 attribute "style" 直接輸出 inline style 字串。
        [ attribute "style" (String.join "; " declarations) ]


{-| 舞台底圖（滿版）：地點頁用該地點場景，其他頁面依分頁挑一個代表場景。
-}
frameBackgroundUrl : Model -> Maybe String
frameBackgroundUrl model =
    case model.mode of
        LocationMode locationId ->
            ImageManifest.sceneUrl model.images locationId

        _ ->
            let
                sceneId =
                    case model.tab of
                        MapTab ->
                            "loc_home"

                        FocusTab ->
                            "loc_cafe"

                        ProfileTab ->
                            "loc_park"

                        InventoryTab ->
                            "loc_mall"

                        StatsTab ->
                            "loc_gym"

                        StageTestTab ->
                            "loc_library"
            in
            ImageManifest.sceneUrl model.images sceneId


{-| 標題頁：新遊戲（選記憶槽位）／繼續遊戲（最後遊玩槽位）／讀取遊戲（選記憶槽位）。
-}
viewTitle : Model -> Browser.Document Msg
viewTitle model =
    let
        frameBgStyle =
            case ImageManifest.sceneUrl model.images "loc_park" of
                Just url ->
                    [ style "background-image" ("url('" ++ url ++ "')") ]

                Nothing ->
                    []
    in
    { title = "三週物語｜標題"
    , body =
        [ node "style" [] [ text styles ]
        , div [ class "frame-wrap" ]
            [ div (class "frame title-frame" :: textureStyle model.images)
                [ div (class "frame-bg title-bg" :: frameBgStyle) []
                , div [ class "title-overlay" ]
                    [ div [ class "title-hero" ]
                        [ div [ class "title-kicker" ] [ text "戀愛文字時間管理" ]
                        , h1 [ class "title-main" ] [ text "三週物語" ]
                        , div [ class "title-rule" ] []
                        , p [ class "title-tagline" ] [ text "二十一天，四個時段，三份心動。" ]
                        ]
                    , div [ class "title-panel" ]
                        (case model.titleAction of
                            TitleMenu ->
                                [ div [ class "title-panel-head" ] [ h2 [] [ text "請選擇" ] ]
                                , div [ class "title-menu" ]
                                    [ titleMenuButton "✿" "新遊戲" True TitleNewGame
                                    , titleMenuButton
                                        "▶"
                                        "繼續遊戲"
                                        (Save.lastEntry model.saveStore /= Nothing)
                                        TitleContinue
                                    , titleMenuButton
                                        "▤"
                                        "讀取遊戲"
                                        (not (List.isEmpty model.saveStore.entries))
                                        TitleLoad
                                    ]
                                , case Save.lastEntry model.saveStore of
                                    Just entry ->
                                        div [ class "title-hint" ]
                                            [ text
                                                ("繼續遊戲將讀取最後遊玩的記憶槽 "
                                                    ++ String.fromInt entry.slot
                                                    ++ "："
                                                    ++ Save.summaryOf entry
                                                )
                                            ]

                                    Nothing ->
                                        div [ class "title-hint" ] [ text "尚未有遊玩紀錄，從「新遊戲」開始吧。" ]
                                ]

                            TitleNewSlot ->
                                titleSlotPicker
                                    "新遊戲・選擇記憶槽位"
                                    True
                                    model.saveStore
                                    TitleChooseNewSlot
                                    TitleCancel

                            TitleLoadSlot ->
                                titleSlotPicker
                                    "讀取遊戲・選擇記憶槽位"
                                    False
                                    model.saveStore
                                    TitleChooseLoadSlot
                                    TitleCancel
                        )
                    , case model.titleMessage of
                        Just msg ->
                            div [ class "title-message" ] [ text msg ]

                        Nothing ->
                            text ""
                    , div [ class "title-footer" ] [ text "遊戲進度有任何變動時，會自動記憶至目前使用的記憶槽位" ]
                    ]
                ]
            ]
        ]
    }


titleMenuButton : String -> String -> Bool -> Msg -> Html Msg
titleMenuButton glyph label enabled msg =
    button
        [ class "title-btn"
        , disabled (not enabled)
        , onClick msg
        ]
        [ span [ class "title-btn-glyph" ] [ text glyph ]
        , span [ class "title-btn-label" ] [ text label ]
        ]


titleSlotPicker :
    String
    -> Bool
    -> Save.SaveStore
    -> (Int -> Msg)
    -> Msg
    -> List (Html Msg)
titleSlotPicker heading isNew store onPick onBack =
    [ div [ class "title-panel-head" ]
        [ h2 [] [ text heading ]
        , button [ class "btn btn-ghost btn-sm", onClick onBack ] [ text "← 返回" ]
        ]
    , div [ class "title-slot-list" ]
        (List.range 1 Save.slotCount
            |> List.map
                (\slot ->
                    let
                        entry =
                            Save.entryAt slot store
                    in
                    button
                        [ class "title-slot"
                        , classList [ ( "filled", entry /= Nothing ) ]
                        , disabled (not isNew && entry == Nothing)
                        , onClick (onPick slot)
                        ]
                        [ div [ class "title-slot-num" ] [ text ("記憶槽 " ++ String.fromInt slot) ]
                        , case entry of
                            Just e ->
                                div [ class "title-slot-info" ]
                                    [ div [ class "title-slot-summary" ] [ text (Save.summaryOf e) ]
                                    , div [ class "title-slot-time" ] [ text (formatSavedAt e.savedAt) ]
                                    ]

                            Nothing ->
                                div [ class "title-slot-info empty" ]
                                    [ text
                                        (if isNew then
                                            "空槽位・開始新遊戲（將覆蓋原有紀錄）"

                                         else
                                            "空槽位"
                                        )
                                    ]
                        ]
                )
        )
    ]


formatSavedAt : String -> String
formatSavedAt s =
    if String.length s >= 16 then
        String.left 10 s ++ " " ++ String.dropLeft 11 (String.left 16 s)

    else
        s


viewGame : Model -> Browser.Document Msg
viewGame model =
    let
        hud =
            VM.getHudState model.state

        frameBgStyle =
            case frameBackgroundUrl model of
                Just url ->
                    [ style "background-image" ("url('" ++ url ++ "')") ]

                Nothing ->
                    []
    in
    { title = "三週物語｜戀愛文字時間管理"
    , body =
        [ node "style" [] [ text styles ]
        , div [ class "frame-wrap" ]
            [ div (class "frame" :: textureStyle model.images)
                [ div (class "frame-bg" :: frameBgStyle) []
                , viewHud model.isFullscreen model.muted hud
                , viewNav model.activeSlot model
                , div [ class "content" ] [ viewBody model ]
                , viewToast model.toast
                , viewRevokePrompt model.pendingRevoke
                , viewSettlement (VM.getLastEventSettlement model.state) model.mode
                , viewEnding (VM.getEndingResult model.state) model.mode
                , viewStage model
                ]
            ]
        ]
    }


viewHud : Bool -> Bool -> VM.HudViewModel -> Html Msg
viewHud isFullscreen muted hud =
    div [ class "hud" ]
        [ div [ class "hud-brand" ]
            [ span [ class "brand-mark" ] [ text "✿" ]
            , span [ class "brand-title" ] [ text "三週物語" ]
            ]
        , div [ class "hud-time" ]
            [ span [ class "pill pill-day" ] [ text ("第 " ++ String.fromInt hud.day ++ " / " ++ String.fromInt hud.maxDay ++ " 天") ]
            , span [ class "pill pill-slot" ] [ text hud.slotText ]
            , span [ class "pill pill-weather" ] [ text (hud.weatherText ++ "・傍晚降雨 " ++ String.fromInt hud.eveningRainChance ++ "%") ]
            , if hud.isHoliday then
                span [ class "pill pill-holiday" ] [ text "假日" ]

              else
                span [ class "pill pill-weekday" ] [ text "平日" ]
            ]
        , div [ class "hud-resources" ]
            [ div [ class "stamina-block", title "跨日睡眠固定 +65，不回滿" ]
                [ div [ class "resource-label" ]
                    [ text ("體力 " ++ String.fromInt hud.stamina ++ " / " ++ String.fromInt hud.maxStamina) ]
                , div [ class "stamina-track" ]
                    [ div
                        [ class "stamina-fill"
                        , style "width" (String.fromInt (hud.stamina * 100 // hud.maxStamina) ++ "%")
                        ]
                        []
                    ]
                ]
            , resourceChip "金錢" ("¥" ++ String.fromInt hud.money) "money"
            , resourceChip "知性" (String.fromInt hud.stats.intelligence) ""
            , resourceChip "體格" (String.fromInt hud.stats.physique) ""
            , resourceChip "魅力" (String.fromInt hud.stats.charm) ""
            ]
        , button
            [ class "icon-btn"
            , title (if isFullscreen then "退出全螢幕" else "切換全螢幕")
            , onClick ToggleFullscreen
            ]
            [ span [ class "icon-btn-glyph" ] [ text (if isFullscreen then "⤡" else "⛶") ]
            , span [ class "icon-btn-label" ] [ text (if isFullscreen then "退出全螢幕" else "全螢幕") ]
            ]
        , button
            [ class "icon-btn"
            , classList [ ( "muted", muted ) ]
            , title (if muted then "開啟音效與音樂" else "靜音")
            , onClick ToggleMute
            ]
            [ span [ class "icon-btn-glyph" ] [ text (if muted then "🔇" else "🔊") ]
            , span [ class "icon-btn-label" ] [ text (if muted then "靜音" else "音效") ]
            ]
        ]


resourceChip : String -> String -> String -> Html Msg
resourceChip label value extraClass =
    div [ class "resource-chip" ]
        [ span [ class "chip-label" ] [ text label ]
        , span [ class ("chip-value " ++ extraClass) ] [ text value ]
        ]


viewNav : Maybe Int -> Model -> Html Msg
viewNav activeSlot model =
    div [ class "nav" ]
        [ navButton MapTab "地圖" model.tab
        , navButton FocusTab "傾心清單" model.tab
        , navButton ProfileTab "角色檔案" model.tab
        , navButton InventoryTab "背包" model.tab
        , navButton StatsTab "統計" model.tab
        , navButton StageTestTab "劇本測試" model.tab
        , div [ class "nav-spacer" ] []
        , case activeSlot of
            Just slot ->
                div [ class "nav-save-badge", title "遊戲狀態有任何變動時會自動記憶至此槽位" ]
                    [ text ("自動記憶・槽 " ++ String.fromInt slot) ]

            Nothing ->
                text ""
        , button [ class "nav-btn nav-title-btn", onClick GoToTitle ] [ text "⌂ 返回標題" ]
        ]


navButton : Tab -> String -> Tab -> Html Msg
navButton tab label activeTab =
    button
        [ class "nav-btn"
        , classList [ ( "active", tab == activeTab ) ]
        , onClick (SwitchTab tab)
        ]
        [ text label ]


viewBody : Model -> Html Msg
viewBody model =
    case model.mode of
        NormalMode ->
            case model.tab of
                MapTab ->
                    viewMap model.images (VM.getMapLocations model.state)

                FocusTab ->
                    viewFocus model.state

                ProfileTab ->
                    viewProfiles model.images (VM.getHeroineProfiles model.state)

                InventoryTab ->
                    viewInventory model.images (VM.getInventory model.state)

                StatsTab ->
                    viewStats model.state

                StageTestTab ->
                    viewStageTest model

        LocationMode locationId ->
            viewLocationDetail model.images (VM.getLocationDetail model.state locationId)

        DialogueMode ->
            div [ class "panel" ] [ div [ class "muted-center" ] [ text "對話進行中……" ] ]

        SettlementMode ->
            div [ class "panel" ] [ div [ class "muted-center" ] [ text "結算中……" ] ]

        EndingMode ->
            div [ class "panel" ] [ div [ class "muted-center" ] [ text "三週結束" ] ]


viewMap : ImageManifest -> List VM.LocationSummaryVM -> Html Msg
viewMap images locations =
    div [ class "panel" ]
        [ div [ class "panel-header" ]
            [ h2 [] [ text "校園與街景" ]
            , span [ class "subtitle" ] [ text "選擇地點，查看在場角色、常駐行動與商店" ]
            ]
        , div [ class "panel-scroll" ]
            [ div [ class "location-grid" ] (List.map (viewLocationCard images) locations) ]
        ]


viewLocationCard : ImageManifest -> VM.LocationSummaryVM -> Html Msg
viewLocationCard images loc =
    let
        coverStyle =
            case ImageManifest.sceneUrl images loc.locationId of
                Just url ->
                    [ style "background-image" ("url('" ++ url ++ "')") ]

                Nothing ->
                    []
    in
    div [ class "card location-card" ]
        [ div (class "location-cover" :: coverStyle)
            [ div [ class "location-cover-overlay" ]
                [ h3 [ class "location-cover-title" ] [ text loc.name ]
                , if loc.triggerableEventCount > 0 then
                    span [ class "badge badge-event" ] [ text ("事件 ×" ++ String.fromInt loc.triggerableEventCount) ]

                  else
                    text ""
                ]
            ]
        , div [ class "location-body" ]
            [ if List.isEmpty loc.presentHeroines then
                div [ class "heroine-badges heroine-badges-empty" ]
                    [ span [ class "muted" ] [ text "目前沒有人在場" ] ]

              else
                div [ class "heroine-badges" ]
                    (List.map (viewHeroineBadge images) loc.presentHeroines)
            , div [ class "card-meta" ]
                [ if loc.hasShop then
                    span [ class "badge badge-shop" ] [ text "商店" ]

                  else
                    text ""
                , button [ class "btn btn-primary btn-sm", onClick (OpenLocation loc.locationId) ] [ text "進入地點" ]
                ]
            ]
        ]


viewHeroineBadge : ImageManifest -> VM.PresentHeroineBadgeVM -> Html Msg
viewHeroineBadge images badge =
    let
        -- 未解鎖角色的大頭像以「問號 + 黑底」佔位；進入地點後立繪仍正常顯示。
        avatarStyle =
            if badge.unlocked then
                case ImageManifest.avatarUrl images badge.heroineId of
                    Just url ->
                        [ style "background-image" ("url('" ++ url ++ "')") ]

                    Nothing ->
                        []

            else
                []

        avatarClass =
            classList
                [ ( "heroine-avatar", True )
                , ( "heroine-avatar-locked", not badge.unlocked )
                ]
    in
    div [ class "heroine-badge", title badge.name ]
        [ div (avatarClass :: avatarStyle)
            [ if badge.unlocked then
                text ""

              else
                span [ class "heroine-avatar-q" ] [ text "?" ]
            ]
        , span [ class "heroine-badge-name" ] [ text badge.name ]
        ]


viewLocationDetail : ImageManifest -> VM.LocationDetailVM -> Html Msg
viewLocationDetail images detail =
    div [ class "detail-view" ]
        [ div [ class "detail-stands" ]
            (List.map (viewDetailStand images) detail.presentHeroines)
        , div [ class "panel detail-panel detail-panel-left" ]
            [ div [ class "panel-header" ]
                [ div [ class "header-left" ]
                    [ button [ class "btn btn-ghost btn-sm", onClick BackToMap ] [ text "← 返回地圖" ]
                    , h2 [] [ text detail.locationName ]
                    ]
                ]
            , div [ class "panel-scroll" ]
                [ h3 [ class "section-title" ] [ text "常駐行動（消耗 1 格時間）" ]
                , div [ class "stack" ] (List.map (viewAction detail.locationId) detail.actions)
                , if List.isEmpty detail.shopItems then
                    text ""

                  else
                    div []
                        [ h3 [ class "section-title" ] [ text "商店（不消耗時間格）" ]
                        , div [ class "item-grid item-grid-shop" ] (List.map (viewShopItem images) detail.shopItems)
                        ]
                ]
            ]
        , div [ class "panel detail-panel detail-panel-right" ]
            [ div [ class "panel-header" ]
                [ h2 [] [ text "在場角色與可觸發事件" ] ]
            , div [ class "panel-scroll" ]
                [ if List.isEmpty detail.presentHeroines then
                    div [ class "card empty-note" ] [ text "此刻沒有攻略對象在場。" ]

                  else
                    div [ class "stack" ] (List.map viewPresentHeroine detail.presentHeroines)
                ]
            ]
        ]


viewDetailStand : ImageManifest -> VM.PresentHeroineVM -> Html Msg
viewDetailStand images heroine =
    case ImageManifest.standUrl images heroine.heroineId of
        Just url ->
            img [ class "detail-hero-stand", src url, alt heroine.name ] []

        Nothing ->
            text ""


viewAction : LocationId -> VM.ActionVM -> Html Msg
viewAction locationId action =
    let
        effects =
            [ if action.staminaDelta /= 0 then
                Just ("體力 " ++ signed action.staminaDelta)

              else
                Nothing
            , if action.moneyDelta /= 0 then
                Just ("金錢 +" ++ String.fromInt action.moneyDelta)

              else
                Nothing
            , statSummary action.statRewards
            ]
                |> List.filterMap identity
                |> String.join "・"
    in
    div [ class "card row-card" ]
        [ div [ class "row-info" ]
            [ div [ class "row-title" ] [ text action.label ]
            , div [ class "row-desc" ] [ text effects ]
            , case action.disableReason of
                Just reason ->
                    div [ class "row-warn" ] [ text reason ]

                Nothing ->
                    text ""
            ]
        , button
            [ class "btn btn-primary btn-sm"
            , disabled (not action.canExecute)
            , onClick (ExecuteAction locationId action.actionId)
            ]
            [ text "執行" ]
        ]


viewPresentHeroine : VM.PresentHeroineVM -> Html Msg
viewPresentHeroine present =
    div [ class "card heroine-card" ]
        [ div [ class "card-title-row" ]
            [ h3 [] [ text present.name ]
            , span [ class "badge badge-trust" ] [ text ("信任 " ++ String.fromInt present.trust) ]
            ]
        , if List.isEmpty present.triggerableEvents then
            div [ class "muted" ] [ text "此刻沒有可觸發的事件，可先查看傾心清單或從事常駐行動。" ]

          else
            div [ class "stack-sm" ]
                (List.map (viewTriggerableEvent present.heroineId) present.triggerableEvents)
        ]


viewTriggerableEvent : HeroineId -> VM.TriggerableEventVM -> Html Msg
viewTriggerableEvent heroineId ev =
    div [ class "event-row" ]
        [ div [ class "event-row-head" ]
            [ span [ class ("badge " ++ badgeForType ev.eventType) ] [ text (VM.eventTypeLabel ev.eventType) ]
            , strong [] [ text ev.title ]
            ]
        , if List.isEmpty ev.revokeWarnings then
            text ""

          else
            div [ class "revoke-warn" ]
                [ text
                    ("⚠ 完成後將撤銷："
                        ++ (ev.revokeWarnings |> List.map .title |> String.join "、")
                    )
                ]
        , button
            [ class "btn btn-romance btn-sm"
            , onClick (StartEvent ev.eventId)
            ]
            [ text "開始事件" ]
        ]


badgeForType : Domain.Types.EventType -> String
badgeForType eventType =
    case eventType of
        Domain.Types.Passive ->
            "badge-passive"

        Domain.Types.Active ->
            "badge-active"


viewItemArt : ImageManifest -> String -> Html Msg
viewItemArt images itemId =
    case ImageManifest.itemUrl images itemId of
        Just url ->
            div
                [ class "item-card-art"
                , style "background-image" ("url('" ++ url ++ "')")
                ]
                []

        Nothing ->
            div [ class "item-card-art item-card-art-fallback" ] [ text "✦" ]


viewShopItem : ImageManifest -> VM.ShopItemVM -> Html Msg
viewShopItem images item =
    div [ class "card item-card" ]
        [ viewItemArt images item.itemId
        , div [ class "item-card-body" ]
            [ div [ class "item-card-title" ]
                [ text item.name
                , span [ class "price-tag" ] [ text ("¥" ++ String.fromInt item.price) ]
                ]
            , div [ class "item-card-desc" ] [ text item.description ]
            , case item.dailyUseLimit of
                Just limit ->
                    div [ class "item-card-meta" ] [ text ("今日已用 " ++ String.fromInt item.dailyUsed ++ " / " ++ String.fromInt limit) ]

                Nothing ->
                    text ""
            , case item.disableReason of
                Just reason ->
                    div [ class "item-card-warn" ] [ text reason ]

                Nothing ->
                    text ""
            , div [ class "item-card-action" ]
                [ button
                    [ class "btn btn-outline btn-sm"
                    , disabled (not item.canBuy)
                    , onClick (BuyItem item.itemId 1)
                    ]
                    [ text "購買" ]
                ]
            ]
        ]


viewFocus : Domain.Types.GameState -> Html Msg
viewFocus state =
    let
        overview =
            VM.getFocusOverview state

        profiles =
            VM.getHeroineProfiles state

        focusedIds =
            overview.slots
                |> List.filterMap .heroineId
                |> dedupe
    in
    div [ class "panel" ]
        [ div [ class "panel-header" ]
            [ h2 [] [ text "傾心系統" ]
            , span [ class "subtitle" ] [ text "僅列出已解鎖角色；切換瞬間生效並重置 6 格冷卻，每次消耗 1 格時間的行動使冷卻 -1" ]
            ]
        , div [ class "panel-scroll" ]
            [ if List.isEmpty profiles then
                div [ class "card empty-note" ] [ text "尚無已解鎖的角色；完成某角色的第一個事件後，才會解鎖並顯示於此。" ]

              else
                text ""
            , div [ class "focus-slots" ]
                (List.map (\slot -> viewFocusSlot slot profiles) overview.slots)
            , div [ class "focus-details" ]
                (List.map (\id -> viewHeroineFocus (VM.getHeroineFocusList state id)) focusedIds)
            ]
        ]


dedupe : List HeroineId -> List HeroineId
dedupe list =
    List.foldl
        (\item acc ->
            if List.member item acc then
                acc

            else
                acc ++ [ item ]
        )
        []
        list


viewFocusSlot : VM.FocusSlotVM -> List VM.HeroineProfileVM -> Html Msg
viewFocusSlot slot profiles =
    div [ class "card focus-slot" ]
        [ div [ class "card-title-row" ]
            [ span [ class "slot-index" ] [ text ("欄位 " ++ String.fromInt (slot.slotIndex + 1)) ]
            , case slot.heroineName of
                Just name ->
                    strong [ class "slot-heroine" ] [ text name ]

                Nothing ->
                    span [ class "muted" ] [ text "尚未傾心" ]
            , span [ class ("badge " ++ (if slot.canSwitch then "badge-ready" else "badge-cool")) ]
                [ text (if slot.canSwitch then "可切換" else ("冷卻 " ++ String.fromInt slot.cooldownRemaining ++ " 格")) ]
            ]
        , if slot.canSwitch then
            div [ class "switch-row" ]
                (List.map
                    (\p ->
                        button
                            [ class "btn btn-outline btn-xs"
                            , disabled (Just p.heroineId == slot.heroineId)
                            , onClick (SwitchFocus slot.slotIndex p.heroineId)
                            ]
                            [ text ("切換 → " ++ p.name) ]
                    )
                    profiles
                )

          else
            text ""
        ]


viewHeroineFocus : VM.HeroineFocusDetailVM -> Html Msg
viewHeroineFocus detail =
    div [ class "card focus-detail" ]
        [ div [ class "card-title-row" ]
            [ h3 [] [ text (detail.heroineName ++ "・潛在事件") ]
            , span [ class "badge badge-trust" ] [ text ("信任 " ++ String.fromInt detail.trust) ]
            ]
        , div [ class "stack-sm" ]
            (List.map viewPotentialEvent detail.potentialEvents)
        ]


viewPotentialEvent : VM.PotentialEventVM -> Html Msg
viewPotentialEvent ev =
    div [ class "potential-event" ]
        [ div [ class "potential-head" ]
            [ span [ class ("badge " ++ badgeForType ev.eventType) ] [ text (VM.eventTypeLabel ev.eventType) ]
            , strong [] [ text ev.displayTitle ]
            , span [ class ("status-tag status-" ++ statusClass ev.status) ] [ text (VM.eventStatusLabel ev.status) ]
            ]
        , case ev.timeWindowHint of
            Just hint ->
                div [ class "time-hint" ] [ text ("⏱ " ++ hint) ]

            Nothing ->
                text ""
        , if List.isEmpty ev.conditions then
            text ""

          else
            ul [ class "condition-list" ]
                (List.map
                    (\c ->
                        li [ classList [ ( "met", c.isMet ), ( "unmet", not c.isMet ) ] ]
                            [ text ((if c.isMet then "✓ " else "○ ") ++ c.description) ]
                    )
                    ev.conditions
                )
        ]


statusClass : Domain.Types.EventStatus -> String
statusClass status =
    case status of
        Domain.Types.Locked ->
            "locked"

        Domain.Types.Available ->
            "available"

        Domain.Types.Completed ->
            "completed"

        Domain.Types.Expired ->
            "expired"

        Domain.Types.Revoked ->
            "revoked"


viewProfiles : ImageManifest -> List VM.HeroineProfileVM -> Html Msg
viewProfiles images profiles =
    div [ class "panel" ]
        [ div [ class "panel-header" ]
            [ h2 [] [ text "角色檔案" ]
            , span [ class "subtitle" ] [ text "已完成第一個事件而解鎖的角色，其情報與關係階段可隨時檢視" ]
            ]
        , div [ class "panel-scroll" ]
            [ if List.isEmpty profiles then
                div [ class "card empty-note" ] [ text "尚無已解鎖的角色；完成某角色的第一個事件後，才會解鎖並顯示於此。" ]

              else
                div [ class "profile-grid" ] (List.map (viewProfile images) profiles)
            ]
        ]


viewProfile : ImageManifest -> VM.HeroineProfileVM -> Html Msg
viewProfile images profile =
    let
        portraitStyle =
            case ImageManifest.avatarUrl images profile.heroineId of
                Just url ->
                    [ style "background-image" ("url('" ++ url ++ "')") ]

                Nothing ->
                    []

        avatarStyle =
            case ImageManifest.avatarUrl images profile.heroineId of
                Just url ->
                    [ style "background-image" ("url('" ++ url ++ "')") ]

                Nothing ->
                    []

        locationBgUrl =
            profile.currentLocation
                |> Maybe.andThen (\loc -> ImageManifest.sceneUrl images loc.locationId)

        visualStyle =
            case locationBgUrl of
                Just url ->
                    [ style "background-image" ("url('" ++ url ++ "')")
                    , style "background-size" "cover"
                    , style "background-position" "center"
                    ]

                Nothing ->
                    []
    in
    div [ class "card profile-card" ]
        [ div
            (classList
                [ ( "profile-visual", True )
                , ( "has-bg", locationBgUrl /= Nothing )
                ]
                :: visualStyle
            )
            ([ div (class "profile-portrait" :: portraitStyle) []
             ]
                ++ (case profile.currentLocation of
                        Just loc ->
                            [ span [ class "profile-location-tag" ] [ text loc.name ] ]

                        Nothing ->
                            []
                   )
            )
        , div [ class "profile-body" ]
            [ div [ class "profile-head" ]
                [ div (class "profile-avatar" :: avatarStyle) []
                , div [ class "profile-title" ]
                    [ h3 [] [ text profile.name ]
                    , span [ class "badge badge-trust" ] [ text ("信任 " ++ String.fromInt profile.trust) ]
                    ]
                ]
            , p [ class "bio" ] [ text profile.bio ]
            , div [ class "stage-tags" ]
                [ span [ class ("badge " ++ (if profile.icebreakerDone then "badge-ready" else "badge-muted")) ] [ text "破冰" ]
                , span [ class ("badge " ++ (if profile.finalDone then "badge-ready" else "badge-muted")) ] [ text "最終關係" ]
                , if profile.unresolvedNegativeFlag then
                    span [ class "badge badge-danger" ] [ text "未消除的心結" ]

                  else
                    text ""
                ]
            , h4 [ class "intel-title" ] [ text ("已取得情報（" ++ String.fromInt (List.length profile.unlockedIntel) ++ "）") ]
            , if List.isEmpty profile.unlockedIntel then
                div [ class "muted" ] [ text "尚無情報，可透過「打聽情報」或情報刊物取得。" ]

              else
                ul [ class "intel-list" ]
                    (List.map
                        (\intel ->
                            li []
                                [ span [ class "intel-cat" ] [ text (intel.categoryText ++ "：") ]
                                , text intel.summary
                                ]
                        )
                        profile.unlockedIntel
                    )
            ]
        ]


viewInventory : ImageManifest -> List VM.InventoryItemVM -> Html Msg
viewInventory images items =
    div [ class "panel" ]
        [ div [ class "panel-header" ]
            [ h2 [] [ text "背包" ]
            , span [ class "subtitle" ] [ text "關鍵道具與補給品；使用補給品不消耗時間格" ]
            ]
        , div [ class "panel-scroll" ]
            [ if List.isEmpty items then
                div [ class "card empty-note" ] [ text "背包空空如也，到有商店的地點添購吧。" ]

              else
                div [ class "item-grid" ] (List.map (viewInventoryItem images) items)
            ]
        ]


viewInventoryItem : ImageManifest -> VM.InventoryItemVM -> Html Msg
viewInventoryItem images item =
    div [ class "card item-card" ]
        [ viewItemArt images item.itemId
        , div [ class "item-card-body" ]
            [ div [ class "item-card-title" ]
                [ text item.name
                , span [ class "qty-tag" ] [ text ("×" ++ String.fromInt item.quantity) ]
                ]
            , div [ class "item-card-desc" ] [ text item.description ]
            , case item.disableReason of
                Just reason ->
                    div [ class "item-card-warn" ] [ text reason ]

                Nothing ->
                    text ""
            , div [ class "item-card-action" ]
                [ if item.isSupply then
                    button
                        [ class "btn btn-outline btn-sm"
                        , disabled (not item.canUse)
                        , onClick (UseSupplyItem item.itemId)
                        ]
                        [ text "使用" ]

                  else
                    span [ class "badge badge-muted" ] [ text "道具" ]
                ]
            ]
        ]


{-| 行動統計：記錄每個地點各常駐行動的累計執行次數。
-}
viewStats : Domain.Types.GameState -> Html Msg
viewStats state =
    let
        locations =
            state.locations
                |> Dict.values
                |> List.sortBy .id

        countOf locationId actionId =
            Dict.get (Domain.Types.actionCountKey locationId actionId) state.actionCounts
                |> Maybe.withDefault 0

        totalCount =
            locations
                |> List.concatMap
                    (\l ->
                        List.map (\a -> countOf l.id a.id) l.availableActions
                    )
                |> List.sum
    in
    div [ class "panel" ]
        [ div [ class "panel-header" ]
            [ h2 [] [ text "行動統計" ]
            , span [ class "subtitle" ]
                [ text "記錄各地點常駐行動的累計執行次數（成功執行才計入，隨存檔保存）" ]
            , span [ class "stats-total" ]
                [ text ("總執行次數：" ++ String.fromInt totalCount) ]
            ]
        , div [ class "panel-scroll" ]
            [ div [ class "stats-locations" ]
                (List.map
                    (\l -> viewStatsLocation countOf l)
                    locations
                )
            ]
        ]


viewStatsLocation : (LocationId -> ActionId -> Int) -> Domain.Types.Location -> Html Msg
viewStatsLocation countOf location =
    let
        rows =
            List.map
                (\a ->
                    { label = a.label
                    , count = countOf location.id a.id
                    }
                )
                location.availableActions

        subtotal =
            List.map .count rows |> List.sum

        maxCount =
            rows
                |> List.map .count
                |> List.maximum
                |> Maybe.withDefault 0
    in
    div [ class "card stats-location" ]
        [ div [ class "stats-location-head" ]
            [ span [ class "stats-location-name" ] [ text location.name ]
            , span [ class "stats-location-subtotal" ]
                [ text ("小計 " ++ String.fromInt subtotal) ]
            ]
        , div [ class "stats-rows" ]
            (List.map
                (\row ->
                    div [ class "stats-row" ]
                        [ span [ class "stats-row-label" ] [ text row.label ]
                        , div [ class "stats-bar-track" ]
                            [ div
                                [ class "stats-bar-fill"
                                , style "width"
                                    (if maxCount > 0 then
                                        (String.fromInt (row.count * 100 // maxCount) ++ "%")
                                     else
                                        "0%"
                                    )
                                ]
                                []
                            ]
                        , span [ class "stats-row-count" ] [ text (String.fromInt row.count) ]
                        ]
                )
                rows
            )
        ]


viewToast : Maybe String -> Html Msg
viewToast toast =
    case toast of
        Nothing ->
            text ""

        Just message ->
            div [ class "toast" ]
                [ span [] [ text message ]
                , button [ class "toast-close", onClick ClearToast ] [ text "✕" ]
                ]


viewRevokePrompt : Maybe RevokePrompt -> Html Msg
viewRevokePrompt prompt =
    case prompt of
        Nothing ->
            text ""

        Just promptData ->
            div [ class "overlay" ]
                [ div [ class "modal modal-sm" ]
                    [ h3 [] [ text "撤銷警告" ]
                    , p [] [ text promptData.message ]
                    , div [ class "modal-actions" ]
                        [ button [ class "btn btn-ghost", onClick CancelRevoke ] [ text "先去處理主動事件" ]
                        , button [ class "btn btn-danger", onClick ConfirmRevoke ] [ text "確定繼續" ]
                        ]
                    ]
                ]


viewSettlement : Maybe VM.EventSettlementVM -> Mode -> Html Msg
viewSettlement settlement mode =
    case ( settlement, mode ) of
        ( Just s, SettlementMode ) ->
            div [ class "overlay" ]
                [ div [ class "modal modal-sm" ]
                    [ h3 [] [ text "事件結算" ]
                    , div [ class "settlement-title" ] [ text s.eventTitle ]
                    , div [ class "settlement-grid" ]
                        [ settlementStat "信任度" s.trustDelta
                        , settlementStat "體力" s.staminaDelta
                        ]
                    , if List.isEmpty s.consumedItems then
                        text ""

                      else
                        div [ class "settlement-line" ]
                            [ text ("消耗道具：" ++ String.join "、" s.consumedItems) ]
                    , if List.isEmpty s.unlockedIntelSummaries then
                        text ""

                      else
                        div [ class "settlement-block" ]
                            [ div [ class "settlement-label" ] [ text "取得情報" ]
                            , ul []
                                (List.map (\i -> li [] [ text i ]) s.unlockedIntelSummaries)
                            ]
                    , if List.isEmpty s.revokedEventTitles then
                        text ""

                      else
                        div [ class "settlement-warn" ]
                            [ text ("已撤銷事件：" ++ String.join "、" s.revokedEventTitles) ]
                    , div [ class "modal-actions" ]
                        [ button [ class "btn btn-primary", onClick AcknowledgeSettlement ] [ text "確認" ]
                        ]
                    ]
                ]

        _ ->
            text ""


settlementStat : String -> Int -> Html Msg
settlementStat label delta =
    div [ class "settlement-stat" ]
        [ span [ class "settlement-label" ] [ text label ]
        , span [ class (if delta >= 0 then "delta-plus" else "delta-minus") ]
            [ text (signed delta) ]
        ]


signed : Int -> String
signed n =
    if n >= 0 then
        "+" ++ String.fromInt n

    else
        String.fromInt n


viewEnding : Maybe VM.EndingResultVM -> Mode -> Html Msg
viewEnding ending mode =
    case ( ending, mode ) of
        ( Just e, EndingMode ) ->
            let
                info =
                    endingInfo e

                profiles =
                    endingProfiles e
            in
            div [ class "overlay" ]
                [ div [ class "modal ending-modal" ]
                    [ div [ class "ending-kicker" ] [ text "第 21 天・夜晚" ]
                    , h2 [ class "ending-title" ] [ text info.title ]
                    , p [ class "ending-desc" ] [ text info.description ]
                    , div [ class "stack-sm" ] (List.map viewEndingProfile profiles)
                    , div [ class "modal-actions" ]
                        [ button [ class "btn btn-outline", onClick GoToTitle ] [ text "返回標題" ]
                        , button [ class "btn btn-primary", onClick RestartGame ] [ text "重新開始三週" ]
                        ]
                    ]
                ]

        _ ->
            text ""


type alias EndingInfo =
    { title : String, description : String }


endingInfo : VM.EndingResultVM -> EndingInfo
endingInfo ending =
    case ending of
        VM.RomanceVM profile ->
            { title = "戀人結局｜" ++ profile.name
            , description = "三週的每一次取捨，都在最後匯成同一個名字。你們牽起了手。"
            }

        VM.FinalChoiceVM candidates ->
            { title = "最終抉擇"
            , description =
                "多人同時走進了彼此的心。請在「"
                    ++ (candidates |> List.map .name |> String.join "、")
                    ++ "」之間，做出最後的選擇。"
            }

        VM.ShurabaSpecialVM heroines ->
            { title = "修羅場・特殊結局"
            , description =
                "你對「"
                    ++ (heroines |> List.map .name |> String.join "、")
                    ++ "」都許下了排他承諾，三週的時間管理終於迎來代價。"
            }

        VM.FriendBittersweetVM profile ->
            { title = "友人・遺憾未滿"
            , description = "與" ++ profile.name ++ "的距離停在差一步的地方，帶著一點甘甜與遺憾。"
            }

        VM.SoloGrowthVM mStat ->
            { title = "個人成長結局"
            , description =
                case mStat of
                    Just stat ->
                        "這三週你把自己磨得更亮了：「" ++ stat ++ "」成為最明顯的收穫。"

                    Nothing ->
                        "這三週你累積了足以改變生活的底氣。"
            }

        VM.SoloPlainVM ->
            { title = "平淡的三週"
            , description = "時間就這樣過去了，什麼都沒能抓牢，但也許下一次會不一樣。"
            }


endingProfiles : VM.EndingResultVM -> List VM.HeroineProfileVM
endingProfiles ending =
    case ending of
        VM.RomanceVM profile ->
            [ profile ]

        VM.FinalChoiceVM candidates ->
            candidates

        VM.ShurabaSpecialVM heroines ->
            heroines

        VM.FriendBittersweetVM profile ->
            [ profile ]

        VM.SoloGrowthVM _ ->
            []

        VM.SoloPlainVM ->
            []


viewEndingProfile : VM.HeroineProfileVM -> Html Msg
viewEndingProfile profile =
    div [ class "card ending-profile" ]
        [ strong [] [ text profile.name ]
        , span [ class "badge badge-trust" ] [ text ("信任 " ++ String.fromInt profile.trust) ]
        , div [ class "muted" ] [ text profile.bio ]
        ]


statSummary : PlayerStats -> Maybe String
statSummary stats =
    let
        parts =
            [ ( "知性", stats.intelligence )
            , ( "體格", stats.physique )
            , ( "魅力", stats.charm )
            ]
                |> List.filterMap
                    (\( label, value ) ->
                        if value > 0 then
                            Just (label ++ " +" ++ String.fromInt value)

                        else
                            Nothing
                    )
    in
    if List.isEmpty parts then
        Nothing

    else
        Just (String.join "・" parts)



-- 劇本測試頁（舞台播放器）



viewStage : Model -> Html Msg
viewStage model =
    case model.stage of
        Nothing ->
            text ""

        Just session ->
            let
                closeLabel =
                    case session.purpose of
                        TestPlayback ->
                            Just "結束播放"

                        EventPlayback _ ->
                            Nothing
            in
            Html.map StageMsg (Stage.view { closeLabel = closeLabel } session.script session.playback)


viewStageTest : Model -> Html Msg
viewStageTest model =
    let
        events =
            model.state.events
                |> Dict.values
                |> List.map (\ev -> { id = Domain.Types.eventIdOf ev, title = (Domain.Types.baseOf ev).title })
    in
    div [ class "panel" ]
        [ div [ class "panel-header" ]
            [ h2 [] [ text "劇本測試" ]
            , span [ class "subtitle" ] [ text "輸入事件 ID 播放演出；僅供測試舞台播放器，不會更動遊戲狀態" ]
            ]
        , div [ class "panel-scroll" ]
            [ div [ class "test-play-row" ]
                [ input
                    [ class "test-input"
                    , type_ "text"
                    , placeholder "輸入事件 ID，例如 ev_lin_chat1"
                    , value model.testEventId
                    , onInput StageInput
                    ]
                    []
                , button [ class "btn btn-primary", onClick StagePlay ] [ text "▶ 播放" ]
                , button [ class "btn btn-outline", onClick StageDemo ] [ text "播放示範腳本" ]
                ]
            , case model.stageError of
                Just err ->
                    div [ class "test-error" ] [ text err ]

                Nothing ->
                    text ""
            , div [ class "test-section-title" ] [ text "可播放事件（點擊填入 ID）" ]
            , div [ class "test-event-chips" ] (List.map viewTestEventChip events)
            , viewStageResult model.stageResult
            , div [ class "test-help" ]
                [ text "操作：空白鍵＝下一句（按住快進）｜↑↓＝移動選項｜Enter＝確認選項｜滑鼠點擊對話框可推進、點選項可直接選擇" ]
            ]
        ]


viewTestEventChip : { id : String, title : String } -> Html Msg
viewTestEventChip ev =
    button
        [ class "test-event-chip"
        , onClick (StageInput ev.id)
        ]
        [ span [ class "test-chip-id" ] [ text ev.id ]
        , span [ class "test-chip-title" ] [ text ev.title ]
        ]


viewStageResult : Maybe Stage.Result -> Html Msg
viewStageResult maybeResult =
    case maybeResult of
        Nothing ->
            text ""

        Just result ->
            div [ class "test-result" ]
                [ div [ class "test-result-head" ]
                    [ h3 [] [ text "播放結束・已返回選擇結果" ]
                    , span [ class "badge badge-trust" ] [ text ("事件 " ++ result.scriptId) ]
                    ]
                , div [ class "muted" ] [ text ("劇本：" ++ result.scriptTitle) ]
                , if List.isEmpty result.choices then
                    div [ class "muted" ] [ text "這次播放沒有做出任何選擇。" ]

                  else
                    ol [ class "test-result-list" ]
                        (List.map
                            (\choice ->
                                li []
                                    [ span [ class "test-result-beat" ] [ text ("[" ++ choice.beatId ++ "]") ]
                                    , text (" 選項 #" ++ String.fromInt choice.optionIndex ++ "：" ++ choice.label)
                                    ]
                            )
                            result.choices
                        )
                ]



-- STYLES


styles : String
styles =
    """
:root {
  --bg: #14101a;
  --surface: #ffffff;
  --surface-alt: #fbf1ee;
  --ink: #3b3038;
  --muted: #8a7a83;
  --line: #ecdde2;
  --accent: #d96b8a;
  --accent-deep: #b84d70;
  --accent-soft: #f9e4eb;
  --gold: #c9964c;
  --ok: #4a9a6a;
  --danger: #c95656;
  --shadow: 0 0.429em 1.571em rgba(120, 70, 90, 0.08);
  --fw: min(100vw, 177.7778vh);
  --u: calc(var(--fw) / 1280);
}
* { box-sizing: border-box; }
html, body { height: 100%; overflow: hidden; }
body {
  margin: 0;
  background: var(--bg);
  color: var(--ink);
  font-family: "Microsoft JhengHei", "PingFang TC", "Noto Sans TC", system-ui, sans-serif;
  font-size: 14px;
  line-height: 1.6;
}
.frame-wrap {
  position: fixed; inset: 0; display: flex; align-items: center; justify-content: center;
  background: radial-gradient(circle at 50% 40%, #261b29 0%, #100c14 72%);
  overflow: hidden;
}
.frame {
  position: relative;
  width: var(--fw);
  height: calc(var(--fw) * 0.5625);
  overflow: hidden;
  background: #2a1d26;
  font-size: calc(14 * var(--u));
  line-height: 1.6;
  color: var(--ink);
  box-shadow: 0 0 5.714em rgba(0, 0, 0, 0.55);
  user-select: none;
}
.frame-bg {
  position: absolute; inset: 0; background-color: #2a1d26;
  background-size: cover; background-position: center;
  background-image: linear-gradient(160deg, #3a2a34 0%, #5a3d4b 55%, #2e222b 100%);
}
.frame-bg::after {
  content: ""; position: absolute; inset: 0; pointer-events: none;
  background: linear-gradient(180deg, rgba(18, 10, 16, 0.42) 0%, rgba(18, 10, 16, 0.1) 32%, rgba(18, 10, 16, 0.34) 100%);
}
.hud {
  position: absolute; z-index: 20;
  top: 1.6%; left: 1.5%; right: 1.5%; height: 9.4%;
  display: flex; align-items: center; gap: 0.857em;
  padding: 0 1em;
  background-color: rgba(255, 251, 252, 0.9);
  background-image: var(--tex-card, none);
  background-size: 14.286em 14.286em;
  background-repeat: repeat;
  backdrop-filter: blur(0.571em);
  border: 1px solid rgba(255, 255, 255, 0.75);
  border-radius: 0.929em;
  box-shadow: 0 0.571em 1.714em rgba(20, 10, 16, 0.25);
}
.hud-brand { display: flex; align-items: center; gap: 0.357em; flex: none; }
.brand-mark { font-size: 1.571em; color: var(--accent); line-height: 1; }
.brand-title { font-size: 1.286em; font-weight: 700; letter-spacing: 0.086em; white-space: nowrap; }
.hud-time { display: flex; gap: 0.429em; align-items: center; min-width: 0; overflow: hidden; }
.pill {
  padding: 0.179em 0.643em; border-radius: 71.357em; font-size: 0.821em; font-weight: 600;
  background: var(--accent-soft); color: var(--accent-deep); border: 1px solid var(--line);
  white-space: nowrap;
}
.pill-day { background: var(--ink); color: #fff; border-color: var(--ink); }
.pill-holiday { background: #fff2d9; color: #a9701c; }
.pill-weekday { background: #eef3f7; color: #5b7388; }
.hud-resources { display: flex; align-items: center; gap: 0.5em; margin-left: auto; flex: none; }
.stamina-block { width: 11.429em; flex: none; }
.resource-label { font-size: 0.75em; font-weight: 700; color: var(--muted); white-space: nowrap; }
.stamina-track {
  height: 0.571em; border-radius: 7.071em; background: #f0e3e8; overflow: hidden; margin: 0.179em 0 0;
}
.stamina-fill { height: 100%; background: linear-gradient(90deg, #e58aa4, var(--accent)); border-radius: 7.071em; transition: width .3s; }
.resource-chip {
  display: flex; flex-direction: column; align-items: center; line-height: 1.15; flex: none;
  padding: 0.143em 0.5em; border-radius: 0.571em; background: var(--surface); border: 1px solid var(--line);
}
.chip-label { font-size: 0.679em; color: var(--muted); }
.chip-value { font-size: 1.071em; font-weight: 700; }
.chip-value.money { color: var(--gold); }
.icon-btn {
  display: flex; align-items: center; gap: 0.286em; flex: none;
  border: 1px solid var(--line); background: var(--surface); color: var(--accent-deep);
  border-radius: 0.643em; padding: 0.286em 0.643em; font: inherit; font-size: 0.821em; font-weight: 700;
  cursor: pointer; white-space: nowrap; transition: all .15s;
}
.icon-btn:hover { border-color: var(--accent); background: var(--accent-soft); }
.icon-btn.muted { color: var(--muted); }
.icon-btn-glyph { font-size: 0.929em; line-height: 1; }
.nav {
  position: absolute; z-index: 20;
  left: 1.5%; top: 12.6%; width: 11.4%;
  display: flex; flex-direction: column; gap: 0.571em;
}
.nav-btn {
  width: 100%; height: 3.143em; padding: 0 0.571em;
  border: 1px solid rgba(255, 255, 255, 0.7); border-radius: 0.786em;
  background-color: rgba(255, 251, 252, 0.86); color: var(--ink);
  background-image: var(--tex-panel, none);
  background-size: 14.286em 14.286em;
  background-repeat: repeat;
  backdrop-filter: blur(0.429em);
  font: inherit; font-size: 0.929em; font-weight: 700; letter-spacing: 0.036em;
  cursor: pointer; transition: all .15s;
  box-shadow: 0 0.286em 0.857em rgba(20, 10, 16, 0.18);
}
.nav-btn:hover { border-color: var(--accent); color: var(--accent-deep); transform: translateX(0.107em); }
.nav-btn.active {
  background-color: #d96b8a;
  background-image: var(--tex-button, linear-gradient(135deg, #e17a9b, #c95880));
  background-size: 9.143em 9.143em;
  background-repeat: repeat;
  background-blend-mode: soft-light;
  color: #fff; border-color: transparent;
  box-shadow: 0 0.429em 1.143em rgba(184, 77, 112, 0.42);
}
.content { position: absolute; z-index: 10; left: 14.4%; right: 1.5%; top: 12.6%; bottom: 2.4%; }
.content > .panel { position: absolute; inset: 0; }
.panel {
  background-color: rgba(255, 252, 253, 0.93);
  background-image: var(--tex-panel, none);
  background-size: 14.286em 14.286em;
  background-repeat: repeat;
  backdrop-filter: blur(0.571em);
  border: 1px solid rgba(255, 255, 255, 0.75); border-radius: 1.143em;
  padding: 1.143em 1.286em 1em; box-shadow: 0 0.714em 2.143em rgba(20, 10, 16, 0.28);
  display: flex; flex-direction: column; overflow: hidden;
}
.panel-header { flex: none; display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 0.571em; margin-bottom: 0.857em; }
.panel-header h2 { margin: 0; font-size: 1.286em; letter-spacing: 0.029em; }
.header-left { display: flex; align-items: center; gap: 0.857em; }
.subtitle { font-size: 0.857em; color: var(--muted); }
.panel-scroll { flex: 1; min-height: 0; overflow-y: auto; padding-right: 0.429em; }
.panel-scroll::-webkit-scrollbar { width: 0.357em; }
.panel-scroll::-webkit-scrollbar-thumb { background: #e3cfd7; border-radius: 71.357em; }
.panel-scroll::-webkit-scrollbar-track { background: transparent; }
.section-title { font-size: 1em; margin: 0.286em 0 0.714em; color: var(--accent-deep); }
.panel-scroll > .section-title:first-child { margin-top: 0; }
.location-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.857em; }
.profile-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.857em; align-items: start; }
.card {
  background-color: var(--surface);
  background-image: var(--tex-card, none);
  background-size: 12.857em 12.857em;
  background-repeat: repeat;
  border: 1px solid var(--line); border-radius: 0.857em;
  padding: 1em; display: flex; flex-direction: column; gap: 0.571em;
}
.location-card {
  background-color: #fff;
  background-image: var(--tex-card, linear-gradient(180deg, #fff 0%, #fff9fb 100%));
  background-size: 12.857em 12.857em;
  background-repeat: repeat;
  padding: 0; overflow: hidden; gap: 0;
}
.location-cover {
  position: relative; aspect-ratio: 16 / 9; background-size: cover; background-position: center;
  background-color: #f3e6ea; display: flex; align-items: flex-end;
}
.location-cover::after {
  content: ""; position: absolute; inset: 0;
  background: linear-gradient(180deg, rgba(40, 24, 32, 0) 45%, rgba(40, 24, 32, 0.62) 100%);
  pointer-events: none;
}
.location-cover-overlay {
  position: relative; z-index: 1; width: 100%; display: flex; align-items: center;
  justify-content: space-between; gap: 0.571em; padding: 0.714em 0.857em;
}
.location-cover-title { margin: 0; font-size: 1.143em; color: #fff; text-shadow: 0 1px 0.357em rgba(0, 0, 0, 0.55); }
.location-body { padding: 0.857em; display: flex; flex-direction: column; gap: 0.714em; }
.heroine-badges { display: flex; align-items: center; gap: 0.714em; flex-wrap: wrap; min-height: 3em; }
.heroine-badges-empty { min-height: 3em; }
.heroine-badge { display: flex; align-items: center; gap: 0.429em; }
.heroine-avatar {
  width: 2.714em; height: 2.714em; border-radius: 50%; flex: none;
  background-size: cover; background-position: center top; background-color: var(--accent-soft);
  border: 0.143em solid #fff; box-shadow: 0 0.143em 0.571em rgba(120, 70, 90, 0.22);
  display: flex; align-items: center; justify-content: center;
}
.heroine-avatar-locked { background-color: #141016; border-color: #6b5b66; }
.heroine-avatar-q { font-size: 1.6em; font-weight: 800; color: #e8d9c8; line-height: 1; }
.heroine-badge-name { font-size: 0.857em; font-weight: 700; color: var(--accent-deep); }
.card-title-row { display: flex; align-items: center; gap: 0.571em; flex-wrap: wrap; }
.card-title-row h3 { margin: 0; font-size: 1.071em; }
.card-meta { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0.429em; min-height: 1.714em; }
.heroine-tags { display: flex; gap: 0.357em; flex-wrap: wrap; }
.heroine-tag { font-size: 0.786em; padding: 0.143em 0.571em; border-radius: 0.571em; background: var(--accent-soft); color: var(--accent-deep); font-weight: 600; }
.muted { color: var(--muted); font-size: 0.857em; }
.muted-center { text-align: center; color: var(--muted); padding: 2.857em; }
.badge { font-size: 0.786em; font-weight: 700; padding: 0.143em 0.571em; border-radius: 71.357em; white-space: nowrap; }
.badge-event { background: #ffe9d6; color: #b96c20; }
.badge-shop, .badge-ready { background: #e5f6ec; color: var(--ok); }
.badge-trust { background: var(--accent-soft); color: var(--accent-deep); }
.badge-passive { background: #fff0d9; color: #b9771f; }
.badge-active { background: #e8f0fb; color: #4a75b0; }
.badge-cool { background: #f0e9ed; color: var(--muted); }
.badge-muted { background: #f2ecf0; color: var(--muted); }
.badge-danger { background: #fde8e8; color: var(--danger); }
.btn {
  border: none; border-radius: 0.643em; padding: 0.643em 1.143em; font: inherit; font-weight: 700;
  cursor: pointer; transition: all .15s; align-self: flex-start;
}
.btn:disabled { opacity: .45; cursor: not-allowed; }
.btn-primary {
  background-color: var(--accent);
  background-image: var(--tex-button, none);
  background-size: 9.143em 9.143em;
  background-repeat: repeat;
  background-blend-mode: soft-light;
  color: #fff;
}
.btn-primary:hover:not(:disabled) { background-color: var(--accent-deep); }
.btn-romance {
  background-color: #d96b8a;
  background-image: var(--tex-button, linear-gradient(90deg, #e17a9b, #c95880));
  background-size: 9.143em 9.143em;
  background-repeat: repeat;
  background-blend-mode: soft-light;
  color: #fff;
}
.btn-romance:hover:not(:disabled) { filter: brightness(.94); }
.btn-outline {
  background-color: #fff;
  background-image: var(--tex-card, none);
  background-size: 12.857em 12.857em;
  background-repeat: repeat;
  color: var(--accent-deep); border: 1px solid var(--accent);
}
.btn-outline:hover:not(:disabled) { background-color: var(--accent-soft); }
.btn-ghost { background: transparent; color: var(--muted); }
.btn-ghost:hover { color: var(--ink); }
.btn-danger {
  background-color: var(--danger);
  background-image: var(--tex-button, none);
  background-size: 9.143em 9.143em;
  background-repeat: repeat;
  background-blend-mode: soft-light;
  color: #fff;
}
.btn-sm { padding: 0.429em 0.857em; font-size: 0.857em; }
.btn-xs { padding: 0.286em 0.643em; font-size: 0.786em; }
.detail-view { position: absolute; inset: 0; }
.detail-stands {
  position: absolute; top: 0; bottom: 0; left: 22%; right: 22%; z-index: 0;
  display: flex; align-items: flex-end; justify-content: center; gap: 0.857em; pointer-events: none;
}
.detail-hero-stand {
  height: 94%; width: auto; max-width: 32%; object-fit: contain;
  transform-origin: center bottom; filter: drop-shadow(0 0.571em 1.429em rgba(20, 10, 16, 0.5));
}
.detail-panel { position: absolute; top: 0; bottom: 0; z-index: 1; }
.detail-panel-left { left: 0; width: 34%; }
.detail-panel-right { right: 0; width: 34%; }
.stack, .stack-sm { display: flex; flex-direction: column; gap: 0.714em; }
.row-card { flex-direction: row; align-items: center; justify-content: space-between; gap: 0.857em; }
.row-main { display: flex; align-items: center; gap: 0.857em; flex: 1; min-width: 0; }
.row-info { flex: 1; min-width: 0; }
.row-title { font-weight: 700; display: flex; align-items: center; gap: 0.571em; flex-wrap: wrap; }
.row-desc { font-size: 0.857em; color: var(--muted); }
.row-meta { font-size: 0.786em; color: var(--gold); }
.row-warn { font-size: 0.786em; color: var(--danger); }
.price-tag { font-size: 0.857em; color: var(--gold); font-weight: 700; }
.qty-tag { font-size: 0.857em; color: var(--accent-deep); }
/* 道具卡片網格：讓道具圖有足夠顯示空間 */
.item-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.857em; align-items: stretch; }
.item-grid-shop { grid-template-columns: repeat(2, 1fr); }
.item-card { padding: 0; overflow: hidden; gap: 0; }
.item-card-art {
  width: 100%; aspect-ratio: 1 / 1; background-color: #faf4f6;
  background-size: contain; background-repeat: no-repeat; background-position: center;
  border-bottom: 1px solid var(--line);
}
.item-card-art-fallback {
  display: flex; align-items: center; justify-content: center;
  background: var(--accent-soft); color: var(--accent-deep); font-size: 2.286em;
}
.item-card-body {
  padding: 0.714em 0.857em 0.857em; display: flex; flex-direction: column; gap: 0.429em; flex: 1;
}
.item-card-title { font-weight: 700; display: flex; align-items: center; gap: 0.429em; flex-wrap: wrap; font-size: 0.929em; }
.item-card-desc { font-size: 0.786em; color: var(--muted); line-height: 1.55; flex: 1; }
.item-card-meta { font-size: 0.786em; color: var(--gold); }
.item-card-warn { font-size: 0.786em; color: var(--danger); }
.item-card-action { margin-top: 0.286em; }
.item-card-action .btn { width: 100%; }
.empty-note { color: var(--muted); }
.event-row { border-top: 1px dashed var(--line); padding-top: 0.571em; display: flex; flex-direction: column; gap: 0.429em; align-items: flex-start; }
.event-row:first-child { border-top: none; padding-top: 0; }
.event-row-head { display: flex; align-items: center; gap: 0.571em; flex-wrap: wrap; }
.revoke-warn { font-size: 0.786em; color: var(--danger); background: #fdeeee; padding: 0.286em 0.571em; border-radius: 0.429em; }
.focus-slots { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.857em; margin-bottom: 1.286em; }
.slot-index { font-size: 0.786em; color: var(--muted); font-weight: 700; }
.slot-heroine { font-size: 1.071em; color: var(--accent-deep); }
.switch-row { display: flex; gap: 0.429em; flex-wrap: wrap; }
.focus-details { display: flex; flex-direction: column; gap: 1em; }
.potential-event { border: 1px solid var(--line); border-radius: 0.714em; padding: 0.714em 0.857em; background: #fffdfd; }
.potential-head { display: flex; align-items: center; gap: 0.571em; flex-wrap: wrap; }
.time-hint { font-size: 0.786em; color: var(--gold); margin-top: 0.286em; }
.condition-list { list-style: none; margin: 0.429em 0 0; padding: 0; font-size: 0.857em; }
.condition-list li { padding: 1px 0; }
.condition-list li.met { color: var(--ok); }
.condition-list li.unmet { color: var(--muted); }
.status-tag { font-size: 0.786em; font-weight: 700; margin-left: auto; }
.status-locked { color: var(--muted); }
.status-available { color: var(--ok); }
.status-completed { color: var(--accent); }
.status-expired, .status-revoked { color: var(--danger); }
.profile-grid { align-items: start; }
.profile-card { padding: 0; overflow: hidden; gap: 0; }
.profile-visual {
  position: relative;
  height: 11.429em; display: flex; align-items: flex-end; justify-content: center; overflow: hidden;
  background: linear-gradient(160deg, #fdf1f5 0%, #f8e6ec 60%, #f3e3ea 100%);
  border-bottom: 1px solid var(--line);
}
.profile-visual.has-bg::after {
  content: ""; position: absolute; inset: 0; pointer-events: none;
  background: linear-gradient(to bottom, rgba(255, 255, 255, 0) 55%, rgba(255, 247, 250, 0.55) 100%);
}
.profile-portrait {
  position: relative; z-index: 1;
  width: 100%; height: 100%;
  background-size: contain; background-repeat: no-repeat; background-position: center bottom;
}
.profile-location-tag {
  position: absolute; top: 0.714em; left: 0.714em; z-index: 2;
  font-size: 0.786em; font-weight: 700; color: var(--accent-deep);
  background: rgba(255, 255, 255, 0.88); padding: 0.214em 0.714em; border-radius: 71.357em;
  box-shadow: 0 0.143em 0.429em rgba(120, 70, 90, 0.18);
}
.profile-body { padding: 1em; display: flex; flex-direction: column; gap: 0.571em; }
.profile-head { display: flex; align-items: center; gap: 0.714em; }
.profile-avatar {
  width: 3.714em; height: 3.714em; border-radius: 50%; flex: none;
  background-size: cover; background-position: center top; background-color: var(--accent-soft);
  border: 0.143em solid #fff; box-shadow: 0 0.143em 0.571em rgba(120, 70, 90, 0.22);
}
.profile-title { display: flex; align-items: center; gap: 0.571em; flex-wrap: wrap; }
.profile-title h3 { margin: 0; font-size: 1.143em; }
.bio { margin: 0; font-size: 0.929em; color: var(--ink); }
.stage-tags { display: flex; gap: 0.429em; flex-wrap: wrap; }
.intel-title { margin: 0.429em 0 0; font-size: 0.857em; color: var(--accent-deep); }
.intel-list { margin: 0.286em 0 0; padding-left: 1.286em; font-size: 0.857em; }
.intel-list li { margin-bottom: 0.286em; }
.intel-cat { color: var(--accent-deep); font-weight: 700; }
.toast {
  position: absolute; right: 2%; bottom: 3.5%; max-width: 31.429em; z-index: 60;
  background: var(--ink); color: #fff; padding: 0.714em 1em; border-radius: 0.714em;
  box-shadow: 0 0.714em 2.143em rgba(0,0,0,.25); display: flex; align-items: center; gap: 0.857em;
  font-size: 0.929em;
}
.toast-close { background: none; border: none; color: #e6c8d2; cursor: pointer; font-size: 1em; }
.overlay {
  position: absolute; inset: 0; z-index: 80;
  background: rgba(30, 18, 26, .55); backdrop-filter: blur(0.214em);
  display: flex; align-items: center; justify-content: center;
  padding: 1.429em;
}
.modal {
  background-color: var(--surface);
  background-image: var(--tex-panel, none);
  background-size: 14.286em 14.286em;
  background-repeat: repeat;
  border-radius: 1.143em; padding: 1.714em; width: 100%; max-width: 40em;
  max-height: 92%; overflow-y: auto;
  box-shadow: 0 1.429em 4.286em rgba(60, 30, 45, .35); border: 1px solid var(--line);
}
.modal-sm { max-width: 30em; }
.modal h3 { margin: 0 0 0.714em; }
.modal p { margin: 0 0 1em; }
.modal-actions { display: flex; justify-content: flex-end; gap: 0.714em; margin-top: 1.286em; }
.dialogue-header { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid var(--line); padding-bottom: 0.714em; }
.dialogue-event { font-size: 0.857em; color: var(--muted); font-weight: 700; }
.speaker-row { display: flex; align-items: center; gap: 0.571em; margin-top: 1em; flex-wrap: wrap; }
.speaker-name { font-size: 1.143em; font-weight: 700; color: var(--accent-deep); }
.expr-tag { font-size: 0.786em; background: var(--accent-soft); color: var(--accent-deep); padding: 1px 0.571em; border-radius: 0.429em; }
.sfx-tag { font-size: 0.786em; color: var(--gold); }
.dialogue-text { font-size: 1.143em; line-height: 1.9; margin: 0.857em 0 0.429em; min-height: 5em; }
.choice-list { display: flex; flex-direction: column; gap: 0.571em; margin-top: 1em; }
.choice-btn {
  text-align: left; background: #fff; border: 1px solid var(--line); border-radius: 0.714em;
  padding: 0.786em 1em; font: inherit; cursor: pointer; display: flex; justify-content: space-between;
  align-items: center; gap: 0.714em; transition: all .15s;
}
.choice-btn:hover:not(:disabled) { border-color: var(--accent); background: var(--accent-soft); }
.choice-btn.locked { opacity: .5; cursor: not-allowed; }
.lock-reason { font-size: 0.786em; color: var(--muted); }
.settlement-title { font-size: 1.143em; font-weight: 700; color: var(--accent-deep); margin-bottom: 0.714em; }
.settlement-grid { display: flex; gap: 0.857em; margin-bottom: 0.857em; }
.settlement-stat { flex: 1; background: var(--surface-alt); border-radius: 0.714em; padding: 0.571em 0.857em; display: flex; justify-content: space-between; }
.settlement-label { font-size: 0.857em; color: var(--muted); }
.delta-plus { color: var(--ok); font-weight: 700; }
.delta-minus { color: var(--danger); font-weight: 700; }
.settlement-line, .settlement-warn { font-size: 0.857em; margin-bottom: 0.571em; }
.settlement-warn { color: var(--danger); background: #fdeeee; padding: 0.429em 0.714em; border-radius: 0.571em; }
.settlement-block { font-size: 0.857em; margin-bottom: 0.571em; }
.settlement-block ul { margin: 0.286em 0 0; padding-left: 1.286em; }
.ending-modal { max-width: 41.429em; text-align: center; }
.ending-kicker { font-size: 0.857em; color: var(--muted); letter-spacing: 0.214em; }
.ending-title { font-size: 1.714em; color: var(--accent-deep); margin: 0.571em 0; }
.ending-desc { font-size: 1em; color: var(--ink); }
.ending-profile { text-align: left; flex-direction: row; align-items: center; flex-wrap: wrap; }
.ending-profile .muted { flex-basis: 100%; }
.ending-modal .modal-actions { justify-content: center; }

/* ---- 行動統計頁 ---- */
.stats-total {
  font-size: 0.857em; font-weight: 700; color: var(--accent-deep);
  background: var(--accent-soft); border: 1px solid var(--line);
  padding: 0.214em 0.857em; border-radius: 0.571em;
}
.stats-locations { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.857em; }
.stats-location { padding: 0.857em 1.143em; }
.stats-location-head {
  display: flex; align-items: baseline; justify-content: space-between; gap: 0.571em;
  margin-bottom: 0.714em; padding-bottom: 0.429em; border-bottom: 1px solid var(--line);
}
.stats-location-name { font-size: 1.071em; font-weight: 700; color: var(--accent-deep); }
.stats-location-subtotal { font-size: 0.786em; font-weight: 700; color: var(--muted); }
.stats-rows { display: flex; flex-direction: column; gap: 0.571em; }
.stats-row { display: flex; align-items: center; gap: 0.714em; }
.stats-row-label { flex: 0 0 10.714em; font-size: 0.857em; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.stats-bar-track { flex: 1; height: 0.571em; border-radius: 0.571em; background: var(--accent-soft); overflow: hidden; }
.stats-bar-fill { height: 100%; border-radius: 0.571em; background: linear-gradient(90deg, #e58aa4, var(--accent)); transition: width .3s; }
.stats-row-count { flex: 0 0 2.857em; text-align: right; font-size: 0.929em; font-weight: 700; color: var(--ink); font-variant-numeric: tabular-nums; }

/* ---- 劇本測試頁 ---- */
.test-play-row { display: flex; gap: 0.714em; flex-wrap: wrap; align-items: center; margin-bottom: 0.857em; }
.test-input {
  flex: 1 1 18.571em; min-width: 14.286em; padding: 0.714em 1em; border: 1px solid var(--line);
  border-radius: 0.714em; font: inherit; background: #fffdfd; color: var(--ink);
}
.test-input:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 0.214em rgba(217, 107, 138, 0.15); }
.test-error { font-size: 0.857em; color: var(--danger); background: #fdeeee; padding: 0.571em 0.857em; border-radius: 0.571em; margin-bottom: 0.857em; }
.test-section-title { font-size: 0.857em; font-weight: 700; color: var(--accent-deep); margin: 1em 0 0.571em; }
.test-event-chips { display: flex; flex-wrap: wrap; gap: 0.571em; margin-bottom: 1em; }
.test-event-chip {
  display: flex; flex-direction: column; align-items: flex-start; gap: 1px; text-align: left;
  background: #fffdfd; border: 1px solid var(--line); border-radius: 0.714em; padding: 0.5em 0.857em;
  cursor: pointer; font: inherit; transition: all .12s;
}
.test-event-chip:hover { border-color: var(--accent); background: var(--accent-soft); }
.test-chip-id { font-size: 0.786em; font-weight: 700; color: var(--accent-deep); font-family: Consolas, monospace; }
.test-chip-title { font-size: 0.857em; color: var(--muted); }
.test-result { background: var(--surface-alt); border: 1px solid var(--line); border-radius: 0.857em; padding: 1em 1.143em; margin-bottom: 0.857em; }
.test-result-head { display: flex; align-items: center; gap: 0.571em; flex-wrap: wrap; margin-bottom: 0.286em; }
.test-result-head h3 { margin: 0; font-size: 1.071em; }
.test-result-list { margin: 0.571em 0 0; padding-left: 1.429em; font-size: 0.929em; }
.test-result-list li { margin-bottom: 0.286em; }
.test-result-beat { font-family: Consolas, monospace; font-size: 0.857em; color: var(--accent-deep); font-weight: 700; }
.test-help { font-size: 0.786em; color: var(--muted); margin-top: 0.857em; border-top: 1px dashed var(--line); padding-top: 0.714em; }

/* ---- 舞台播放器 ---- */
.stage-overlay {
  position: absolute; inset: 0; z-index: 90; overflow: hidden;
  display: flex; flex-direction: column; justify-content: flex-end;
  background: #000;
}
.stage-scene {
  position: absolute; inset: 0; background-color: #000;
  background-size: cover; background-position: center;
  background-image: linear-gradient(160deg, #3a2a34 0%, #5a3d4b 55%, #2e222b 100%);
}
.stage-scene::after {
  content: ""; position: absolute; inset: 0; pointer-events: none;
  background: linear-gradient(180deg, rgba(20, 12, 18, 0.18) 0%, rgba(20, 12, 18, 0.04) 45%, rgba(20, 12, 18, 0.72) 100%);
}
/* 劇院模式：事件圖只佔上方 72%、等比完整顯示（contain，不裁切），
   未被背景圖覆蓋的留邊與下方 28% 對話框區皆為純黑 */
.stage-mode-theater .stage-scene {
  bottom: auto; height: 72%;
  background-size: contain; background-repeat: no-repeat;
  background-position: center center; background-color: #000;
  background-image: none;
}
.stage-mode-theater .stage-scene::after { background: none; }
.stage-mode-theater::before {
  content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 28%; z-index: 0;
  background: #000;
}
/* 全畫面模式：背景滿版、對話框疊在下方（與原版面一致） */
.stage-mode-full .stage-scene { inset: 0; }
.stage-topbar {
  position: absolute; top: 0; left: 0; right: 0; z-index: 3;
  display: flex; align-items: center; justify-content: space-between; gap: 0.857em;
  padding: 0.857em 1.286em;
}
.stage-title { color: #fff; font-weight: 700; font-size: 0.929em; letter-spacing: 1px; text-shadow: 0 1px 0.429em rgba(0, 0, 0, 0.55); }
.stage-topbar-actions { display: flex; align-items: center; gap: 0.571em; flex: none; }
.stage-toggle {
  background: rgba(255, 255, 255, 0.16); color: rgba(255, 255, 255, 0.88);
  border: 1px solid rgba(255, 255, 255, 0.35);
  border-radius: 0.571em; padding: 0.357em 0.857em; font: inherit; font-size: 0.857em; font-weight: 700;
  cursor: pointer; white-space: nowrap; transition: all .15s;
}
.stage-toggle:hover { background: rgba(255, 255, 255, 0.28); color: #fff; }
.stage-toggle.on { background: var(--accent); border-color: var(--accent); color: #fff; }
.stage-mode-toggle { min-width: 7.143em; }
.stage-close {
  background: rgba(255, 255, 255, 0.16); color: #fff; border: 1px solid rgba(255, 255, 255, 0.35);
  border-radius: 0.571em; padding: 0.357em 0.857em; font: inherit; font-size: 0.857em; cursor: pointer;
}
.stage-close:hover { background: rgba(255, 255, 255, 0.28); }
/* 右側空間的前景去背立繪：高度滿畫面，腳底貼齊畫面底部，寬度依原始比例自動展開 */
.stage-actor {
  position: absolute; inset: 0; z-index: 1; pointer-events: none;
  display: flex; align-items: flex-end; justify-content: flex-end;
  padding: 0 0.429em 0 0;
}
.stage-actor-inner { height: 100%; display: flex; align-items: flex-end; justify-content: flex-end; }
/* 劇院模式：事件圖 contain 置中，右方留黑底，立繪向右移讓人物落進黑底、少壓事件圖 */
.stage-mode-theater .stage-actor-inner { transform: translateX(7em); }
.stage-stand {
  height: 100%; width: auto; max-width: none; object-fit: contain; object-position: right bottom;
  transform-origin: center bottom; filter: drop-shadow(0 0.714em 1.857em rgba(0, 0, 0, 0.4));
}
.stage-stand-fallback {
  width: 15.714em; height: 22.857em; border-radius: 1.143em; background: rgba(255, 255, 255, 0.12);
  color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 700;
}
/* 對話框左方外側的去背大頭像：透明區可見後方背景圖，並套用與立繪相同的情緒動作 */
.stage-avatar {
  position: absolute; z-index: 2; pointer-events: none;
  left: 0.857em; bottom: 1.714em; width: 11.429em; height: 16.571em;
  display: flex; align-items: flex-end; justify-content: center;
}
.stage-avatar-img {
  height: 100%; width: auto; max-width: 100%; object-fit: contain;
  transform-origin: center bottom;
  filter: drop-shadow(0 0.571em 1.143em rgba(0, 0, 0, 0.45));
}
.stage-avatar-fallback {
  width: 100%; height: 70%; border-radius: 1.143em; background: rgba(255, 255, 255, 0.12);
  color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 700;
}
@keyframes stage-jump {
  0% { transform: translateY(0); }
  25% { transform: translateY(-2.571em); }
  45% { transform: translateY(0); }
  60% { transform: translateY(-1.143em); }
  78% { transform: translateY(0); }
  100% { transform: translateY(0); }
}
@keyframes stage-shake {
  0%, 100% { transform: translateX(0) rotate(0); }
  15% { transform: translateX(-0.714em) rotate(-1.5deg); }
  30% { transform: translateX(0.643em) rotate(1.5deg); }
  45% { transform: translateX(-0.571em) rotate(-1deg); }
  60% { transform: translateX(0.5em) rotate(1deg); }
  75% { transform: translateX(-0.286em); }
  90% { transform: translateX(0.214em); }
}
@keyframes stage-bob {
  0%, 100% { transform: translateY(0); }
  30% { transform: translateY(-0.714em); }
  50% { transform: translateY(0); }
  70% { transform: translateY(-0.429em); }
  85% { transform: translateY(0); }
}
@keyframes stage-nod {
  0%, 100% { transform: translateY(0) scaleY(1); }
  35% { transform: translateY(0.571em) scaleY(0.97); }
  65% { transform: translateY(0) scaleY(1); }
}
@keyframes stage-sink {
  0% { transform: translateY(0) scale(1); }
  40% { transform: translateY(1.571em) scale(0.97); }
  100% { transform: translateY(1.143em) scale(0.97); }
}
@keyframes stage-recoil {
  0% { transform: translateX(0) scale(1) rotate(0); }
  30% { transform: translateX(1.857em) scale(0.96) rotate(1.5deg); }
  60% { transform: translateX(1em) scale(0.98) rotate(0.6deg); }
  100% { transform: translateX(0) scale(1) rotate(0); }
}
@keyframes stage-leanin {
  0% { transform: scale(1) translateY(0); }
  45% { transform: scale(1.07) translateY(-0.714em); }
  100% { transform: scale(1.03) translateY(-0.286em); }
}
@keyframes stage-sway {
  0%, 100% { transform: rotate(0deg); }
  25% { transform: rotate(-2.2deg); }
  50% { transform: rotate(0deg); }
  75% { transform: rotate(2.2deg); }
}
@keyframes stage-pop {
  0% { transform: scale(1); }
  35% { transform: scale(1.08); }
  60% { transform: scale(0.98); }
  100% { transform: scale(1); }
}
.stage-stand.motion-jump, .stage-avatar-img.motion-jump { animation: stage-jump .55s ease-out; }
.stage-stand.motion-shake, .stage-avatar-img.motion-shake { animation: stage-shake .5s linear; }
.stage-stand.motion-bob, .stage-avatar-img.motion-bob { animation: stage-bob .7s ease-in-out; }
.stage-stand.motion-nod, .stage-avatar-img.motion-nod { animation: stage-nod .5s ease-in-out; }
.stage-stand.motion-sink, .stage-avatar-img.motion-sink { animation: stage-sink .6s ease-out forwards; }
.stage-stand.motion-recoil, .stage-avatar-img.motion-recoil { animation: stage-recoil .5s ease-out; }
.stage-stand.motion-leanin, .stage-avatar-img.motion-leanin { animation: stage-leanin .55s ease-out forwards; }
.stage-stand.motion-sway, .stage-avatar-img.motion-sway { animation: stage-sway .8s ease-in-out; }
.stage-stand.motion-pop, .stage-avatar-img.motion-pop { animation: stage-pop .4s ease-out; }
.stage-dialogue {
  position: relative; z-index: 2; margin: 0 auto 1.714em; width: min(65.714em, calc(100% - 2.857em));
  background: rgba(255, 252, 253, 0.96); border: 1px solid var(--line); border-radius: 1.143em;
  padding: 1em 1.429em 1.143em; box-shadow: 0 1em 2.857em rgba(20, 10, 16, 0.35);
  cursor: pointer; min-height: 10.571em; display: flex; flex-direction: column; gap: 0.429em;
}
.stage-namebar { display: flex; align-items: center; gap: 0.571em; flex-wrap: wrap; }
.stage-speaker { font-size: 1.071em; font-weight: 700; color: var(--accent-deep); }
.stage-speaker.narrator { color: var(--muted); }
.stage-expr { font-size: 0.786em; background: var(--accent-soft); color: var(--accent-deep); padding: 1px 0.571em; border-radius: 0.429em; font-weight: 700; }
.stage-sfx { font-size: 0.786em; color: var(--gold); }
.stage-counter { margin-left: auto; font-size: 0.786em; color: var(--muted); }
.stage-text { margin: 0.286em 0 0; font-size: 1.214em; line-height: 1.85; min-height: 4.571em; }
/* 主角內心戲：與對白區隔的 privates 色調、斜體、左側細導線 */
.stage-dialogue.inner-thought {
  background: rgba(28, 22, 34, 0.86); border-color: rgba(232, 200, 214, 0.28);
  border-left: 0.286em solid var(--accent); color: #f4e8ee;
  box-shadow: 0 1em 2.857em rgba(10, 4, 12, 0.5);
}
.stage-dialogue.inner-thought .stage-speaker.inner-thought {
  color: #f0b8cb; letter-spacing: 0.071em;
  font-size: 0.929em; font-style: normal;
}
.stage-dialogue.inner-thought .stage-text.inner-thought {
  font-style: italic; color: #f3e6ec; font-family: "Noto Serif TC", "Songti TC", Georgia, serif;
  text-shadow: 0 1px 0.286em rgba(0, 0, 0, 0.45);
}
.stage-dialogue.inner-thought .stage-counter { color: rgba(244, 232, 238, 0.55); }
.stage-caret { color: var(--accent); margin-left: 0.143em; animation: stage-blink .8s steps(2) infinite; }
@keyframes stage-blink { 50% { opacity: 0; } }
.stage-choice-panel {
  position: relative; z-index: 2; margin: 0 auto 1.714em; width: min(48.571em, calc(100% - 2.857em));
  display: flex; flex-direction: column; gap: 0.714em;
}
.stage-choice-prompt {
  text-align: center; color: #fff; font-weight: 700; letter-spacing: 0.143em; font-size: 0.929em;
  text-shadow: 0 1px 0.429em rgba(0, 0, 0, 0.55);
}
.stage-choice-list { display: flex; flex-direction: column; gap: 0.571em; }
.stage-choice-btn {
  display: flex; align-items: center; justify-content: space-between; gap: 0.857em; text-align: left;
  font: inherit; font-weight: 700; font-size: 1em; padding: 0.857em 1.143em; border-radius: 0.857em; cursor: pointer;
  background: rgba(255, 252, 253, 0.94); color: var(--ink); border: 0.143em solid transparent;
  box-shadow: 0 0.429em 1.286em rgba(20, 10, 16, 0.28); transition: all .12s;
}
.stage-choice-btn:hover:not(.locked) { border-color: var(--accent); }
.stage-choice-btn.selected { border-color: var(--accent); background: #fff; color: var(--accent-deep); transform: translateX(0.286em); }
.stage-choice-btn.locked { opacity: .55; cursor: not-allowed; }
.stage-choice-lock { font-size: 0.786em; font-weight: 600; color: var(--muted); }
.stage-footer {
  position: absolute; bottom: 0.429em; left: 0; right: 0; z-index: 3; text-align: center;
  font-size: 0.786em; color: rgba(255, 255, 255, 0.78); pointer-events: none;
}

/* 導覽列底部：自動記憶狀態與返回標題 */
.nav-spacer { flex: 1; min-height: 0; }
.nav-save-badge {
  text-align: center; font-size: 0.75em; font-weight: 700; color: var(--accent-deep);
  background: rgba(255, 251, 252, 0.86); border: 1px solid rgba(255, 255, 255, 0.7);
  border-radius: 0.571em; padding: 0.286em 0.357em;
  box-shadow: 0 0.143em 0.429em rgba(20, 10, 16, 0.14);
}
.nav-title-btn { color: var(--accent-deep); }

/* 標題頁 */
.title-bg { background-color: #2a1d26; }
.title-bg::after {
  background: linear-gradient(180deg, rgba(22, 12, 20, 0.5) 0%, rgba(22, 12, 20, 0.24) 45%, rgba(22, 12, 20, 0.62) 100%);
}
.title-overlay {
  position: absolute; inset: 0; z-index: 10;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  padding: 2.857em 3.429em; gap: 2.143em;
}
.title-hero { text-align: center; color: #fff; text-shadow: 0 0.143em 0.714em rgba(0, 0, 0, 0.75); }
.title-kicker { font-size: 0.929em; letter-spacing: 0.429em; color: #f7dfe8; font-weight: 700; }
.title-main {
  margin: 0.214em 0 0; font-size: 4em; font-weight: 700; letter-spacing: 0.171em;
  line-height: 1.15; color: #fff;
}
.title-rule {
  width: 12.857em; height: 0.143em; margin: 0.571em auto 0;
  background: linear-gradient(90deg, transparent, #f2b9cc, transparent);
}
.title-tagline {
  display: inline-block; margin: 0.571em 0 0; font-size: 0.929em; font-weight: 600;
  color: #fff; letter-spacing: 0.071em; padding: 0.214em 1.143em; border-radius: 71.357em;
  background: rgba(22, 12, 20, 0.42);
}
.title-panel {
  width: min(37.143em, 100%);
  background-color: rgba(255, 251, 252, 0.94);
  background-image: var(--tex-panel, none);
  background-size: 14.286em 14.286em;
  background-repeat: repeat;
  border: 1px solid rgba(255, 255, 255, 0.8); border-radius: 1.143em;
  padding: 1.143em 1.429em 1.286em;
  box-shadow: 0 1.143em 3.429em rgba(20, 10, 16, 0.38);
  display: flex; flex-direction: column; gap: 0.714em;
}
.title-panel-head {
  display: flex; align-items: center; justify-content: space-between;
  border-bottom: 1px solid var(--line); padding-bottom: 0.571em;
}
.title-panel-head h2 { margin: 0; font-size: 1.143em; color: var(--accent-deep); letter-spacing: 0.071em; }
.title-menu { display: flex; flex-direction: column; gap: 0.571em; }
.title-btn {
  display: flex; align-items: center; gap: 0.857em;
  width: 100%; padding: 0.786em 1.143em; border-radius: 0.786em;
  background-color: #fff; border: 1px solid var(--line); color: var(--ink);
  font: inherit; font-size: 1.071em; font-weight: 700; letter-spacing: 0.071em;
  cursor: pointer; text-align: left; transition: all .15s;
}
.title-btn:hover:not(:disabled) { border-color: var(--accent); background: var(--accent-soft); color: var(--accent-deep); }
.title-btn:disabled { opacity: .48; cursor: not-allowed; }
.title-btn-glyph { font-size: 1.143em; color: var(--accent); width: 1.429em; text-align: center; }
.title-hint { font-size: 0.857em; color: var(--muted); line-height: 1.5; }
.title-slot-list { display: flex; flex-direction: column; gap: 0.571em; }
.title-slot {
  display: flex; align-items: center; gap: 0.857em; width: 100%;
  padding: 0.714em 1em; border-radius: 0.786em; text-align: left;
  background: var(--surface-alt); border: 1px solid var(--line); color: var(--ink);
  font: inherit; cursor: pointer; transition: all .15s;
}
.title-slot.filled { background: #fff; }
.title-slot:hover:not(:disabled) { border-color: var(--accent); background: var(--accent-soft); }
.title-slot:disabled { opacity: .5; cursor: not-allowed; }
.title-slot-num {
  flex: none; font-weight: 700; color: var(--accent-deep); font-size: 0.929em;
  padding: 0.286em 0.643em; border-radius: 0.571em; background: var(--accent-soft);
}
.title-slot-info { min-width: 0; display: flex; flex-direction: column; gap: 0.143em; }
.title-slot-summary { font-size: 0.857em; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.title-slot-time { font-size: 0.75em; color: var(--muted); }
.title-slot-info.empty { font-size: 0.857em; color: var(--muted); }
.title-message {
  background: rgba(201, 86, 86, 0.94); color: #fff; font-size: 0.929em; font-weight: 700;
  padding: 0.571em 1.143em; border-radius: 0.714em;
  box-shadow: 0 0.429em 1.143em rgba(0, 0, 0, 0.3);
}
.title-footer {
  position: absolute; bottom: 1.429em; left: 0; right: 0; text-align: center;
  font-size: 0.786em; color: rgba(255, 255, 255, 0.8); text-shadow: 0 1px 0.429em rgba(0, 0, 0, 0.5);
}
"""
