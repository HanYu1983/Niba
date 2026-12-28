module Contract.StageAdapter exposing
    ( scriptFromEvent
    , demoScript
    , expressionMotion
    )

{-| 劇本轉換層：把遊戲端的事件劇本（DialogueNode 節點圖 + 當前狀態）臨時轉換成
舞台播放器的輸入格式（Stage.Script.Script）。

這是唯一同時認識「遊戲規則」與「播放器格式」的模組：
- 遊戲的旗標、信任度會被映射成腳本變數（`flag:<FlagId>`、`trust:<HeroineId>`），
  讓 BranchNode 的分歧在播放器內以 `BranchBeat` 求值；
- 選項的可用性（道具／數值門檻）在轉換當下就以引擎規則預先算好；
- 選項的副作用（頒發／清除旗標、信任度增減）會被轉成腳本變數操作，供後續分歧使用；
  真正的遊戲狀態寫回仍由呼叫端在收到 `Outcome` 後交給 Engine 處理。

正式流程接上時，只需要把事件轉成 Script 交給播放器，再以播放器回傳的選擇結果
（`Stage.Player.Result`）驅動 Engine 的選項結算即可。
-}

import Dict exposing (Dict)
import Domain.Engine as Engine
import Domain.ImageManifest as ImageManifest exposing (ImageManifest)
import Domain.Types exposing (..)
import Set
import Stage.Script as Stage exposing (Beat(..), Flow(..))


-- 變數鍵


flagVar : FlagId -> String
flagVar flagId =
    "flag:" ++ flagId


trustVar : HeroineId -> String
trustVar heroineId =
    "trust:" ++ heroineId


{-| 把目前狀態中會被分歧條件讀取的值（旗標、角色信任度）快照成腳本變數。
-}
initialVarsFromState : GameState -> Dict String Int
initialVarsFromState state =
    let
        flagVars =
            state.player.flags
                |> Set.toList
                |> List.map (\flagId -> ( flagVar flagId, 1 ))

        trustVars =
            state.heroines
                |> Dict.toList
                |> List.map (\( heroineId, heroine ) -> ( trustVar heroineId, heroine.trust ))
    in
    Dict.fromList (flagVars ++ trustVars)



-- 事件劇本 → 播放器腳本


scriptFromEvent : ImageManifest -> GameState -> GameEvent -> Stage.Script
scriptFromEvent images state ev =
    let
        base =
            baseOf ev

        heroine =
            Dict.get base.heroineId state.heroines

        -- 一律提供當事女主立繪；是否顯示前景立繪由播放器 UI 的開關決定（預設關閉，
        -- 事件圖已含女主時不會重疊，需要時可手動開啟）。
        cast =
            [ { id = base.heroineId
              , name = Maybe.withDefault base.heroineId (Maybe.map (Engine.displayName state) heroine)
              , standUrl = ImageManifest.standUrl images base.heroineId
              , avatarUrl = ImageManifest.avatarUrl images base.heroineId
              }
            ]

        beats =
            List.map (toBeat state base.heroineId) base.scriptNodes
    in
    { id = base.id
    , title = Engine.resolveText state base.title
    , backdropUrl = backdropFor images state ev
    , cast = cast
    , initialVars = initialVarsFromState state
    , beats = beats
    }


toBeat : GameState -> HeroineId -> DialogueNode -> Beat
toBeat state heroineId node =
    case node of
        LineNode line ->
            LineBeat
                { id = line.id
                , speaker = toStageSpeaker line.speaker
                , expression = line.expression
                , sfx = line.sfx
                , text = Engine.resolveText state line.text
                , motions = motionsFor line.speaker line.expression
                , next = flowOf line.nextNodeId
                }

        ChoiceNode choice ->
            ChoiceBeat
                { id = choice.id
                , prompt = Nothing
                , options =
                    List.indexedMap
                        (\index option ->
                            { index = index
                            , label = Engine.resolveText state option.label
                            , enabled = Engine.canExecuteChoiceCondition state option.condition
                            , lockReason = Engine.choiceLockReason state option.condition
                            , vars = option.effects |> Maybe.map (effectsToVarOps heroineId) |> Maybe.withDefault []
                            , next = flowOf option.targetNodeId
                            }
                        )
                        choice.choices
                }

        BranchNode branch ->
            BranchBeat
                { id = branch.id
                , condition = branchCondition heroineId branch
                , trueNext = flowOf (Just branch.trueNodeId)
                , falseNext = flowOf (Just branch.falseNodeId)
                }


toStageSpeaker : Speaker -> Stage.Speaker
toStageSpeaker speaker =
    case speaker of
        Narrator ->
            Stage.Narrator

        PlayerSpeaker ->
            Stage.Player

        InnerThought ->
            Stage.InnerThought

        HeroineSpeaker id ->
            Stage.Character id


flowOf : Maybe String -> Flow
flowOf maybeNodeId =
    case maybeNodeId of
        Just nodeId ->
            Goto nodeId

        Nothing ->
            FlowEnd


{-| 將 NodeEffects 映射成播放器腳本變數操作（供事件內的分歧節點求值）。
-}
effectsToVarOps : HeroineId -> NodeEffects -> List Stage.VarOp
effectsToVarOps heroineId effects =
    List.map (\flagId -> Stage.SetVar (flagVar flagId)) effects.grantFlags
        ++ List.map (\flagId -> Stage.ClearVar (flagVar flagId)) effects.clearFlags
        ++ (if effects.trustDelta /= 0 then
                [ Stage.AddVar (trustVar heroineId) effects.trustDelta ]

            else
                []
           )


branchCondition : HeroineId -> { r | requiredFlags : List FlagId, minTrust : Maybe Int } -> Stage.Condition
branchCondition heroineId branch =
    let
        flagConditions =
            if List.isEmpty branch.requiredFlags then
                []

            else
                [ Stage.AllVars (List.map flagVar branch.requiredFlags) ]

        trustConditions =
            case branch.minTrust of
                Just minTrust ->
                    [ Stage.VarAtLeast (trustVar heroineId) minTrust ]

                Nothing ->
                    []
    in
    case flagConditions ++ trustConditions of
        [] ->
            Stage.AlwaysTrue

        [ single ] ->
            single

        many ->
            Stage.AllOf many



-- 情緒 → 預設動作


{-| 情緒字串對應的預設圖像動作；未知情緒則不觸發動作。
-}
expressionMotion : String -> Maybe Stage.MotionKind
expressionMotion expression =
    case expression of
        "微笑" ->
            Just Stage.Bob

        "開心" ->
            Just Stage.Jump

        "高興" ->
            Just Stage.Jump

        "生氣" ->
            Just Stage.Jump

        "憤怒" ->
            Just Stage.Jump

        "驚訝" ->
            Just Stage.Recoil

        "吃驚" ->
            Just Stage.Recoil

        "害羞" ->
            Just Stage.Shake

        "緊張" ->
            Just Stage.Shake

        "難過" ->
            Just Stage.Sink

        "失落" ->
            Just Stage.Sink

        "沮喪" ->
            Just Stage.Sink

        "認真" ->
            Just Stage.LeanIn

        "堅定" ->
            Just Stage.LeanIn

        "點頭" ->
            Just Stage.Nod

        "得意" ->
            Just Stage.Sway

        "感動" ->
            Just Stage.Bob

        "溫柔" ->
            Just Stage.Bob

        "釋然" ->
            Just Stage.Bob

        "不好意思" ->
            Just Stage.Shake

        "擔心" ->
            Just Stage.Shake

        "慌張" ->
            Just Stage.Shake

        "俏皮" ->
            Just Stage.Sway

        "無奈" ->
            Just Stage.Sink

        "好奇" ->
            Just Stage.LeanIn

        _ ->
            Nothing


{-| 台詞情緒轉成播放器的動作指令：只有角色說話且情緒有對應 preset 時才觸發。
-}
motionsFor : Speaker -> Maybe String -> List Stage.MotionCue
motionsFor speaker maybeExpression =
    case ( speaker, maybeExpression ) of
        ( HeroineSpeaker id, Just expression ) ->
            case expressionMotion expression of
                Just motion ->
                    [ { actor = id, motion = motion } ]

                Nothing ->
                    []

        _ ->
            []



-- 背景圖


backdropFor : ImageManifest -> GameState -> GameEvent -> Maybe String
backdropFor images state ev =
    case ImageManifest.eventUrl images (eventIdOf ev) of
        Just url ->
            Just url

        Nothing ->
            let
                locationId =
                    case ev of
                        PassiveGameEvent passive ->
                            Just passive.locationId

                        ActiveGameEvent _ ->
                            currentLocationOfHeroine state (heroineIdOf ev)
            in
            Maybe.andThen (ImageManifest.sceneUrl images) locationId


currentLocationOfHeroine : GameState -> HeroineId -> Maybe LocationId
currentLocationOfHeroine state heroineId =
    state.locations
        |> Dict.values
        |> List.filter
            (\location ->
                Engine.heroineAtLocation state location.id
                    |> List.any (\heroine -> heroine.id == heroineId)
            )
        |> List.head
        |> Maybe.map .id



-- 內建示範腳本（測試播放器用：示範所有動作 preset、選項鎖定與分歧）


demoScript : ImageManifest -> Stage.Script
demoScript images =
    let
        heroineId =
            "h_lin"
    in
    { id = "demo_stage"
    , title = "播放器示範腳本"
    , backdropUrl = ImageManifest.sceneUrl images "loc_park"
    , cast =
        [ { id = heroineId
          , name = "林詩涵"
          , standUrl = ImageManifest.standUrl images heroineId
          , avatarUrl = ImageManifest.avatarUrl images heroineId
          }
        ]
    , initialVars = Dict.empty
    , beats =
        [ LineBeat
            { id = "d1"
            , speaker = Stage.Narrator
            , expression = Nothing
            , sfx = Nothing
            , text = "（示範腳本）公園的長椅上，林詩涵正抱著一本書等你。"
            , motions = []
            , next = NextBeat
            }
        , LineBeat
            { id = "d2"
            , speaker = Stage.Character heroineId
            , expression = Just "生氣"
            , sfx = Nothing
            , text = "你遲到了整整十分鐘！"
            , motions = [ { actor = heroineId, motion = Stage.Jump } ]
            , next = NextBeat
            }
        , LineBeat
            { id = "d3"
            , speaker = Stage.Character heroineId
            , expression = Just "害羞"
            , sfx = Nothing
            , text = "不過……看你跑得滿頭大汗，就算了吧。"
            , motions = [ { actor = heroineId, motion = Stage.Shake } ]
            , next = NextBeat
            }
        , LineBeat
            { id = "d4"
            , speaker = Stage.Character heroineId
            , expression = Just "微笑"
            , sfx = Just "soft_chime"
            , text = "今天的天氣真好呢。"
            , motions = [ { actor = heroineId, motion = Stage.Bob } ]
            , next = NextBeat
            }
        , LineBeat
            { id = "d5"
            , speaker = Stage.Character heroineId
            , expression = Just "驚訝"
            , sfx = Nothing
            , text = "欸？你、你剛才說什麼？"
            , motions = [ { actor = heroineId, motion = Stage.Recoil } ]
            , next = NextBeat
            }
        , LineBeat
            { id = "d6"
            , speaker = Stage.Character heroineId
            , expression = Just "難過"
            , sfx = Nothing
            , text = "……原來是這樣啊。"
            , motions = [ { actor = heroineId, motion = Stage.Sink } ]
            , next = NextBeat
            }
        , LineBeat
            { id = "d7"
            , speaker = Stage.Character heroineId
            , expression = Just "認真"
            , sfx = Nothing
            , text = "那，我們走吧。"
            , motions = [ { actor = heroineId, motion = Stage.LeanIn } ]
            , next = NextBeat
            }
        , ChoiceBeat
            { id = "d8"
            , prompt = Just "你的回應是……"
            , options =
                [ { index = 0
                  , label = "牽起她的手"
                  , enabled = True
                  , lockReason = Nothing
                  , vars = [ Stage.SetVar "DEMO_HAND" ]
                  , next = Goto "d9"
                  }
                , { index = 1
                  , label = "假裝沒聽見"
                  , enabled = True
                  , lockReason = Nothing
                  , vars = []
                  , next = Goto "d9"
                  }
                , { index = 2
                  , label = "（需要：勇氣徽章）"
                  , enabled = False
                  , lockReason = Just "需要道具：勇氣徽章"
                  , vars = []
                  , next = Goto "d9"
                  }
                ]
            }
        , BranchBeat
            { id = "d9"
            , condition = Stage.HasVar "DEMO_HAND"
            , trueNext = Goto "d10"
            , falseNext = Goto "d11"
            }
        , LineBeat
            { id = "d10"
            , speaker = Stage.Character heroineId
            , expression = Just "害羞"
            , sfx = Nothing
            , text = "……你的手，好暖。"
            , motions = [ { actor = heroineId, motion = Stage.Sway } ]
            , next = FlowEnd
            }
        , LineBeat
            { id = "d11"
            , speaker = Stage.Character heroineId
            , expression = Just "生氣"
            , sfx = Nothing
            , text = "哼，那就各自走吧。"
            , motions = [ { actor = heroineId, motion = Stage.Pop } ]
            , next = FlowEnd
            }
        ]
    }
