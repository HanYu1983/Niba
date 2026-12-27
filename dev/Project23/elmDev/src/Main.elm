module Main exposing (..)

import Browser
import Browser.Events
import Browser.Navigation as Nav
import Contract.StageAdapter as StageAdapter
import Contract.ViewModel as VM
import Dict
import Domain.Data as Data
import Domain.Engine as Engine
import Domain.ImageManifest as ImageManifest exposing (ImageManifest)
import Domain.Types exposing (ActionId, ActionResult(..), EventId, HeroineId, ItemId, LocationId, NextScreen(..), PlayerStats)
import Html exposing (..)
import Html.Attributes exposing (..)
import Html.Events exposing (onClick, onInput)
import Json.Decode as Decode exposing (Value)
import Set
import Stage.Player as Stage
import Stage.Script as StageScript
import Time
import Url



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
    | StageTestTab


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
    , tab : Tab
    , mode : Mode
    , pendingRevoke : Maybe RevokePrompt
    , toast : Maybe String
    , loadError : Maybe String
    , testEventId : String
    , stage : Maybe StageSession
    , stageResult : Maybe Stage.Result
    , stageError : Maybe String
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
            , tab = MapTab
            , mode = NormalMode
            , pendingRevoke = Nothing
            , toast = Nothing
            , loadError = Nothing
            , testEventId = "ev_lin_chat1"
            , stage = Nothing
            , stageResult = Nothing
            , stageError = Nothing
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
              , state = Engine.newGame gameData
              , toast = Just "三週開始：先到商店街買把折疊傘，留意早晨的降雨機率。"
              }
            , Cmd.none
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


applyResult : Model -> ( Domain.Types.GameState, ActionResult ) -> ( Model, Cmd Msg )
applyResult model ( newState, result ) =
    case result of
        ActionSuccess { nextScreen, toastMessage } ->
            ( { model
              | state = newState
              , mode = modeFor nextScreen model.mode
              , toast = toastMessage
              , pendingRevoke = Nothing
              }
            , Cmd.none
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
            , Cmd.none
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


update : Msg -> Model -> ( Model, Cmd Msg )
update msg model =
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
            ( { model | tab = tab, mode = NormalMode, toast = Nothing }, Cmd.none )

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
                    , Cmd.none
                    )

                ActionFailure { message } ->
                    ( { model | toast = Just message }, Cmd.none )

        BackToMap ->
            ( { model | mode = NormalMode, tab = MapTab, toast = Nothing }, Cmd.none )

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
                    if reason == Domain.Types.RequireRevokeConfirm then
                        ( { model
                          | state = newState
                          , pendingRevoke = Just { prompt | message = message }
                          , toast = Nothing
                          }
                        , Cmd.none
                        )

                    else
                        ( { model | state = newState, toast = Just message, pendingRevoke = Nothing }
                        , Cmd.none
                        )

                ActionSuccess _ ->
                    let
                        ( nextModel, cmd ) =
                            applyResult { model | pendingRevoke = Nothing } ( newState, result )
                    in
                    ( openEventStage nextModel eventId, cmd )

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
                            , Cmd.none
                            )

                        ActionSuccess _ ->
                            let
                                ( nextModel, cmd ) =
                                    applyResult { model | pendingRevoke = Nothing } ( newState, result )
                            in
                            ( openEventStage nextModel prompt.eventId, cmd )

        CancelRevoke ->
            ( { model | pendingRevoke = Nothing, toast = Just "已取消，可先處理尚未完成的主動事件。" }
            , Cmd.none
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
                    , Cmd.none
                    )

        ClearToast ->
            ( { model | toast = Nothing }, Cmd.none )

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
                    , Cmd.none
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
            , Cmd.none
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
                                    ( { model | stage = Nothing }, Cmd.none )

                                EventPlayback _ ->
                                    -- 正式事件播放中退出：由於尚未寫回引擎，直接放棄事件即可
                                    ( { model
                                        | stage = Nothing
                                        , mode = NormalMode
                                        , state = clearActiveDialogue model.state
                                        , toast = Just "已放棄事件。"
                                      }
                                    , Cmd.none
                                    )

                        _ ->
                            let
                                ( nextPlayback, outcomes ) =
                                    Stage.update subMsg session.script session.playback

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
                                    , Cmd.none
                                    )

                                Just result ->
                                    case session.purpose of
                                        TestPlayback ->
                                            ( { model
                                                | stage = Nothing
                                                , stageResult = Just result
                                              }
                                            , Cmd.none
                                            )

                                        EventPlayback _ ->
                                            finishEventPlayback model result



-- SUBSCRIPTIONS


subscriptions : Model -> Sub Msg
subscriptions model =
    case model.stage of
        Nothing ->
            Sub.none

        Just session ->
            Sub.batch
                [ Browser.Events.onKeyDown stageKeyDown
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
                , div [ class "app" ]
                    [ div [ class "panel" ]
                        [ h2 [] [ text "資料載入失敗" ]
                        , p [] [ text "無法讀取 assets/game-data.json 或解碼內容：" ]
                        , pre [] [ text err ]
                        ]
                    ]
                ]
            }

        Nothing ->
            viewGame model


viewGame : Model -> Browser.Document Msg
viewGame model =
    let
        hud =
            VM.getHudState model.state
    in
    { title = "三週物語｜戀愛文字時間管理"
    , body =
        [ node "style" [] [ text styles ]
        , div [ class "app" ]
            [ viewHud hud
            , viewNav model
            , div [ class "content" ] [ viewBody model ]
            , viewToast model.toast
            , viewRevokePrompt model.pendingRevoke
            , viewSettlement (VM.getLastEventSettlement model.state) model.mode
            , viewEnding (VM.getEndingResult model.state) model.mode
            , viewStage model
            ]
        ]
    }


viewHud : VM.HudViewModel -> Html Msg
viewHud hud =
    div [ class "hud" ]
        [ div [ class "hud-top" ]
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
            ]
        , div [ class "hud-resources" ]
            [ div [ class "stamina-block" ]
                [ div [ class "resource-label" ]
                    [ text ("體力 " ++ String.fromInt hud.stamina ++ " / " ++ String.fromInt hud.maxStamina) ]
                , div [ class "stamina-track" ]
                    [ div
                        [ class "stamina-fill"
                        , style "width" (String.fromInt (hud.stamina * 100 // hud.maxStamina) ++ "%")
                        ]
                        []
                    ]
                , div [ class "stamina-hint" ] [ text "跨日睡眠固定 +65，不回滿" ]
                ]
            , div [ class "resource-chip" ]
                [ span [ class "chip-label" ] [ text "金錢" ]
                , span [ class "chip-value money" ] [ text ("¥" ++ String.fromInt hud.money) ]
                ]
            , div [ class "resource-chip" ]
                [ span [ class "chip-label" ] [ text "知性" ]
                , span [ class "chip-value" ] [ text (String.fromInt hud.stats.intelligence) ]
                ]
            , div [ class "resource-chip" ]
                [ span [ class "chip-label" ] [ text "體格" ]
                , span [ class "chip-value" ] [ text (String.fromInt hud.stats.physique) ]
                ]
            , div [ class "resource-chip" ]
                [ span [ class "chip-label" ] [ text "魅力" ]
                , span [ class "chip-value" ] [ text (String.fromInt hud.stats.charm) ]
                ]
            ]
        ]


viewNav : Model -> Html Msg
viewNav model =
    div [ class "nav" ]
        [ navButton MapTab "地圖" model.tab
        , navButton FocusTab "傾心清單" model.tab
        , navButton ProfileTab "角色檔案" model.tab
        , navButton InventoryTab "背包" model.tab
        , navButton StageTestTab "劇本測試" model.tab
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
                    viewInventory (VM.getInventory model.state)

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
        , div [ class "location-grid" ] (List.map (viewLocationCard images) locations)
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
        avatarStyle =
            case ImageManifest.avatarUrl images badge.heroineId of
                Just url ->
                    [ style "background-image" ("url('" ++ url ++ "')") ]

                Nothing ->
                    []
    in
    div [ class "heroine-badge", title badge.name ]
        [ div (class "heroine-avatar" :: avatarStyle) []
        , span [ class "heroine-badge-name" ] [ text badge.name ]
        ]


viewLocationDetail : ImageManifest -> VM.LocationDetailVM -> Html Msg
viewLocationDetail images detail =
    let
        heroBgStyle =
            case ImageManifest.sceneUrl images detail.locationId of
                Just url ->
                    [ style "background-image" ("url('" ++ url ++ "')") ]

                Nothing ->
                    []
    in
    div [ class "panel" ]
        [ div [ class "panel-header" ]
            [ div [ class "header-left" ]
                [ button [ class "btn btn-ghost btn-sm", onClick BackToMap ] [ text "← 返回地圖" ]
                , h2 [] [ text detail.locationName ]
                ]
            ]
        , div (class "detail-hero" :: heroBgStyle)
            [ div [ class "detail-hero-stands" ]
                (List.map (viewDetailStand images) detail.presentHeroines)
            ]
        , div [ class "detail-grid" ]
            [ div [ class "detail-col" ]
                [ h3 [ class "section-title" ] [ text "常駐行動（消耗 1 格時間）" ]
                , div [ class "stack" ] (List.map (viewAction detail.locationId) detail.actions)
                , if List.isEmpty detail.shopItems then
                    text ""

                  else
                    div []
                        [ h3 [ class "section-title" ] [ text "商店（不消耗時間格）" ]
                        , div [ class "stack" ] (List.map viewShopItem detail.shopItems)
                        ]
                ]
            , div [ class "detail-col" ]
                [ h3 [ class "section-title" ] [ text "在場角色與可觸發事件" ]
                , if List.isEmpty detail.presentHeroines then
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


viewShopItem : VM.ShopItemVM -> Html Msg
viewShopItem item =
    div [ class "card row-card" ]
        [ div [ class "row-info" ]
            [ div [ class "row-title" ]
                [ text item.name
                , span [ class "price-tag" ] [ text ("¥" ++ String.fromInt item.price) ]
                ]
            , div [ class "row-desc" ] [ text item.description ]
            , case item.dailyUseLimit of
                Just limit ->
                    div [ class "row-meta" ] [ text ("今日已用 " ++ String.fromInt item.dailyUsed ++ " / " ++ String.fromInt limit) ]

                Nothing ->
                    text ""
            , case item.disableReason of
                Just reason ->
                    div [ class "row-warn" ] [ text reason ]

                Nothing ->
                    text ""
            ]
        , button
            [ class "btn btn-outline btn-sm"
            , disabled (not item.canBuy)
            , onClick (BuyItem item.itemId 1)
            ]
            [ text "購買" ]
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
            , span [ class "subtitle" ] [ text "切換瞬間生效並重置 6 格冷卻；每次消耗 1 格時間的行動使冷卻 -1" ]
            ]
        , div [ class "focus-slots" ]
            (List.map (\slot -> viewFocusSlot slot profiles) overview.slots)
        , div [ class "focus-details" ]
            (List.map (\id -> viewHeroineFocus (VM.getHeroineFocusList state id)) focusedIds)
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
            , span [ class "subtitle" ] [ text "所有角色的已取得情報與關係階段皆可隨時檢視" ]
            ]
        , div [ class "profile-grid" ] (List.map (viewProfile images) profiles)
        ]


viewProfile : ImageManifest -> VM.HeroineProfileVM -> Html Msg
viewProfile images profile =
    let
        standStyle =
            case ImageManifest.standUrl images profile.heroineId of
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
            ([ div (class "profile-stand" :: standStyle) []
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


viewInventory : List VM.InventoryItemVM -> Html Msg
viewInventory items =
    div [ class "panel" ]
        [ div [ class "panel-header" ]
            [ h2 [] [ text "背包" ]
            , span [ class "subtitle" ] [ text "關鍵道具與補給品；使用補給品不消耗時間格" ]
            ]
        , if List.isEmpty items then
            div [ class "card empty-note" ] [ text "背包空空如也，到有商店的地點添購吧。" ]

          else
            div [ class "stack" ] (List.map viewInventoryItem items)
        ]


viewInventoryItem : VM.InventoryItemVM -> Html Msg
viewInventoryItem item =
    div [ class "card row-card" ]
        [ div [ class "row-info" ]
            [ div [ class "row-title" ]
                [ text item.name
                , span [ class "qty-tag" ] [ text ("×" ++ String.fromInt item.quantity) ]
                ]
            , div [ class "row-desc" ] [ text item.description ]
            , case item.disableReason of
                Just reason ->
                    div [ class "row-warn" ] [ text reason ]

                Nothing ->
                    text ""
            ]
        , if item.isSupply then
            button
                [ class "btn btn-outline btn-sm"
                , disabled (not item.canUse)
                , onClick (UseSupplyItem item.itemId)
                ]
                [ text "使用" ]

          else
            span [ class "badge badge-muted" ] [ text "道具" ]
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
                        [ button [ class "btn btn-primary", onClick RestartGame ] [ text "重新開始三週" ]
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
        , div [ class "test-play-row" ]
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
  --bg: #faf6f3;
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
  --shadow: 0 6px 22px rgba(120, 70, 90, 0.08);
}
* { box-sizing: border-box; }
body {
  margin: 0;
  background: var(--bg);
  color: var(--ink);
  font-family: "Microsoft JhengHei", "PingFang TC", "Noto Sans TC", system-ui, sans-serif;
  font-size: 14px;
  line-height: 1.6;
}
.app { max-width: 1120px; margin: 0 auto; padding: 18px 20px 60px; }
.hud {
  background: linear-gradient(135deg, #fff 0%, #fdf3f6 100%);
  border: 1px solid var(--line);
  border-radius: 16px;
  padding: 16px 20px;
  box-shadow: var(--shadow);
}
.hud-top { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; }
.hud-brand { display: flex; align-items: center; gap: 8px; }
.brand-mark { font-size: 22px; color: var(--accent); }
.brand-title { font-size: 20px; font-weight: 700; letter-spacing: 2px; }
.hud-time { display: flex; gap: 8px; flex-wrap: wrap; }
.pill {
  padding: 4px 11px; border-radius: 999px; font-size: 12px; font-weight: 600;
  background: var(--accent-soft); color: var(--accent-deep); border: 1px solid var(--line);
}
.pill-day { background: var(--ink); color: #fff; border-color: var(--ink); }
.pill-holiday { background: #fff2d9; color: #a9701c; }
.pill-weekday { background: #eef3f7; color: #5b7388; }
.hud-resources {
  display: flex; align-items: center; gap: 14px; flex-wrap: wrap;
  margin-top: 14px; padding-top: 12px; border-top: 1px dashed var(--line);
}
.stamina-block { flex: 1 1 220px; min-width: 200px; }
.resource-label { font-size: 12px; font-weight: 700; color: var(--muted); }
.stamina-track {
  height: 9px; border-radius: 99px; background: #f0e3e8; overflow: hidden; margin: 4px 0 2px;
}
.stamina-fill { height: 100%; background: linear-gradient(90deg, #e58aa4, var(--accent)); border-radius: 99px; transition: width .3s; }
.stamina-hint { font-size: 11px; color: var(--muted); }
.resource-chip {
  display: flex; flex-direction: column; align-items: center; min-width: 64px;
  padding: 4px 12px; border-radius: 10px; background: var(--surface); border: 1px solid var(--line);
}
.chip-label { font-size: 11px; color: var(--muted); }
.chip-value { font-size: 17px; font-weight: 700; }
.chip-value.money { color: var(--gold); }
.nav { display: flex; gap: 8px; margin: 16px 0; flex-wrap: wrap; }
.nav-btn {
  border: 1px solid var(--line); background: var(--surface); color: var(--muted);
  padding: 8px 18px; border-radius: 10px; cursor: pointer; font: inherit; font-weight: 600;
  transition: all .15s;
}
.nav-btn:hover { border-color: var(--accent); color: var(--accent-deep); }
.nav-btn.active { background: var(--accent); color: #fff; border-color: var(--accent); box-shadow: var(--shadow); }
.panel {
  background: var(--surface); border: 1px solid var(--line); border-radius: 16px;
  padding: 20px; box-shadow: var(--shadow);
}
.panel-header { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
.panel-header h2 { margin: 0; font-size: 18px; }
.header-left { display: flex; align-items: center; gap: 12px; }
.subtitle { font-size: 12px; color: var(--muted); }
.section-title { font-size: 14px; margin: 4px 0 10px; color: var(--accent-deep); }
.location-grid, .profile-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 12px; }
.card {
  background: var(--surface); border: 1px solid var(--line); border-radius: 12px;
  padding: 14px; display: flex; flex-direction: column; gap: 8px;
}
.location-card { background: linear-gradient(180deg, #fff 0%, #fff9fb 100%); padding: 0; overflow: hidden; gap: 0; }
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
  justify-content: space-between; gap: 8px; padding: 10px 12px;
}
.location-cover-title { margin: 0; font-size: 16px; color: #fff; text-shadow: 0 1px 5px rgba(0, 0, 0, 0.55); }
.location-body { padding: 12px; display: flex; flex-direction: column; gap: 10px; }
.heroine-badges { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; min-height: 42px; }
.heroine-badges-empty { min-height: 42px; }
.heroine-badge { display: flex; align-items: center; gap: 6px; }
.heroine-avatar {
  width: 38px; height: 38px; border-radius: 50%; flex: none;
  background-size: cover; background-position: center top; background-color: var(--accent-soft);
  border: 2px solid #fff; box-shadow: 0 2px 8px rgba(120, 70, 90, 0.22);
}
.heroine-badge-name { font-size: 12px; font-weight: 700; color: var(--accent-deep); }
.card-title-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.card-title-row h3 { margin: 0; font-size: 15px; }
.card-meta { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px; min-height: 24px; }
.heroine-tags { display: flex; gap: 5px; flex-wrap: wrap; }
.heroine-tag { font-size: 11px; padding: 2px 8px; border-radius: 8px; background: var(--accent-soft); color: var(--accent-deep); font-weight: 600; }
.muted { color: var(--muted); font-size: 12px; }
.muted-center { text-align: center; color: var(--muted); padding: 40px; }
.badge { font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 999px; white-space: nowrap; }
.badge-event { background: #ffe9d6; color: #b96c20; }
.badge-shop, .badge-ready { background: #e5f6ec; color: var(--ok); }
.badge-trust { background: var(--accent-soft); color: var(--accent-deep); }
.badge-passive { background: #fff0d9; color: #b9771f; }
.badge-active { background: #e8f0fb; color: #4a75b0; }
.badge-cool { background: #f0e9ed; color: var(--muted); }
.badge-muted { background: #f2ecf0; color: var(--muted); }
.badge-danger { background: #fde8e8; color: var(--danger); }
.btn {
  border: none; border-radius: 9px; padding: 9px 16px; font: inherit; font-weight: 700;
  cursor: pointer; transition: all .15s; align-self: flex-start;
}
.btn:disabled { opacity: .45; cursor: not-allowed; }
.btn-primary { background: var(--accent); color: #fff; }
.btn-primary:hover:not(:disabled) { background: var(--accent-deep); }
.btn-romance { background: linear-gradient(90deg, #e17a9b, #c95880); color: #fff; }
.btn-romance:hover:not(:disabled) { filter: brightness(.94); }
.btn-outline { background: #fff; color: var(--accent-deep); border: 1px solid var(--accent); }
.btn-outline:hover:not(:disabled) { background: var(--accent-soft); }
.btn-ghost { background: transparent; color: var(--muted); }
.btn-ghost:hover { color: var(--ink); }
.btn-danger { background: var(--danger); color: #fff; }
.btn-sm { padding: 6px 12px; font-size: 12px; }
.btn-xs { padding: 4px 9px; font-size: 11px; }
.detail-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
.detail-hero {
  position: relative; height: 250px; border-radius: 14px; overflow: hidden; margin-bottom: 18px;
  background-color: #f3e6ea; background-size: cover; background-position: center;
  border: 1px solid var(--line);
}
.detail-hero::after {
  content: ""; position: absolute; inset: 0; pointer-events: none;
  background: linear-gradient(180deg, rgba(40, 24, 32, 0) 55%, rgba(40, 24, 32, 0.4) 100%);
}
.detail-hero-stands {
  position: absolute; inset: 0; z-index: 1; display: flex; align-items: flex-end;
  justify-content: flex-end; gap: 10px; padding-right: 30px; pointer-events: none;
}
.detail-hero-stand {
  height: 100%; width: auto; max-width: 38%; object-fit: contain;
  transform-origin: center bottom; filter: drop-shadow(0 8px 20px rgba(40, 20, 30, 0.35));
}
.detail-col { min-width: 0; }
.stack, .stack-sm { display: flex; flex-direction: column; gap: 10px; }
.row-card { flex-direction: row; align-items: center; justify-content: space-between; gap: 12px; }
.row-info { flex: 1; min-width: 0; }
.row-title { font-weight: 700; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.row-desc { font-size: 12px; color: var(--muted); }
.row-meta { font-size: 11px; color: var(--gold); }
.row-warn { font-size: 11px; color: var(--danger); }
.price-tag { font-size: 12px; color: var(--gold); font-weight: 700; }
.qty-tag { font-size: 12px; color: var(--accent-deep); }
.empty-note { color: var(--muted); }
.event-row { border-top: 1px dashed var(--line); padding-top: 8px; display: flex; flex-direction: column; gap: 6px; align-items: flex-start; }
.event-row:first-child { border-top: none; padding-top: 0; }
.event-row-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.revoke-warn { font-size: 11px; color: var(--danger); background: #fdeeee; padding: 4px 8px; border-radius: 6px; }
.focus-slots { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 12px; margin-bottom: 20px; }
.slot-index { font-size: 11px; color: var(--muted); font-weight: 700; }
.slot-heroine { font-size: 15px; color: var(--accent-deep); }
.switch-row { display: flex; gap: 6px; flex-wrap: wrap; }
.focus-details { display: flex; flex-direction: column; gap: 14px; }
.potential-event { border: 1px solid var(--line); border-radius: 10px; padding: 10px 12px; background: #fffdfd; }
.potential-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.time-hint { font-size: 11px; color: var(--gold); margin-top: 4px; }
.condition-list { list-style: none; margin: 6px 0 0; padding: 0; font-size: 12px; }
.condition-list li { padding: 1px 0; }
.condition-list li.met { color: var(--ok); }
.condition-list li.unmet { color: var(--muted); }
.status-tag { font-size: 11px; font-weight: 700; margin-left: auto; }
.status-locked { color: var(--muted); }
.status-available { color: var(--ok); }
.status-completed { color: var(--accent); }
.status-expired, .status-revoked { color: var(--danger); }
.profile-grid { grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); }
.profile-card { padding: 0; overflow: hidden; gap: 0; }
.profile-visual {
  position: relative;
  height: 230px; display: flex; align-items: flex-end; justify-content: center; overflow: hidden;
  background: linear-gradient(160deg, #fdf1f5 0%, #f8e6ec 60%, #f3e3ea 100%);
  border-bottom: 1px solid var(--line);
}
.profile-visual.has-bg::after {
  content: ""; position: absolute; inset: 0; pointer-events: none;
  background: linear-gradient(to bottom, rgba(255, 255, 255, 0) 55%, rgba(255, 247, 250, 0.55) 100%);
}
.profile-stand {
  position: relative; z-index: 1;
  width: 100%; height: 100%;
  background-size: contain; background-repeat: no-repeat; background-position: center bottom;
}
.profile-location-tag {
  position: absolute; top: 10px; left: 10px; z-index: 2;
  font-size: 11px; font-weight: 700; color: var(--accent-deep);
  background: rgba(255, 255, 255, 0.88); padding: 3px 10px; border-radius: 999px;
  box-shadow: 0 2px 6px rgba(120, 70, 90, 0.18);
}
.profile-body { padding: 14px; display: flex; flex-direction: column; gap: 8px; }
.profile-head { display: flex; align-items: center; gap: 10px; }
.profile-avatar {
  width: 52px; height: 52px; border-radius: 50%; flex: none;
  background-size: cover; background-position: center top; background-color: var(--accent-soft);
  border: 2px solid #fff; box-shadow: 0 2px 8px rgba(120, 70, 90, 0.22);
}
.profile-title { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.profile-title h3 { margin: 0; font-size: 16px; }
.bio { margin: 0; font-size: 13px; color: var(--ink); }
.stage-tags { display: flex; gap: 6px; flex-wrap: wrap; }
.intel-title { margin: 6px 0 0; font-size: 12px; color: var(--accent-deep); }
.intel-list { margin: 4px 0 0; padding-left: 18px; font-size: 12px; }
.intel-list li { margin-bottom: 4px; }
.intel-cat { color: var(--accent-deep); font-weight: 700; }
.toast {
  position: fixed; right: 20px; bottom: 20px; max-width: 420px; z-index: 60;
  background: var(--ink); color: #fff; padding: 10px 14px; border-radius: 10px;
  box-shadow: 0 10px 30px rgba(0,0,0,.18); display: flex; align-items: center; gap: 12px;
  font-size: 13px;
}
.toast-close { background: none; border: none; color: #e6c8d2; cursor: pointer; font-size: 14px; }
.overlay {
  position: fixed; inset: 0; z-index: 80;
  background: rgba(45, 30, 40, .45); display: flex; align-items: center; justify-content: center;
  padding: 20px;
}
.modal {
  background: var(--surface); border-radius: 16px; padding: 24px; width: 100%; max-width: 560px;
  box-shadow: 0 20px 60px rgba(60, 30, 45, .25); border: 1px solid var(--line);
}
.modal-sm { max-width: 420px; }
.modal h3 { margin: 0 0 10px; }
.modal p { margin: 0 0 14px; }
.modal-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 18px; }
.dialogue-header { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid var(--line); padding-bottom: 10px; }
.dialogue-event { font-size: 12px; color: var(--muted); font-weight: 700; }
.speaker-row { display: flex; align-items: center; gap: 8px; margin-top: 14px; flex-wrap: wrap; }
.speaker-name { font-size: 16px; font-weight: 700; color: var(--accent-deep); }
.expr-tag { font-size: 11px; background: var(--accent-soft); color: var(--accent-deep); padding: 1px 8px; border-radius: 6px; }
.sfx-tag { font-size: 11px; color: var(--gold); }
.dialogue-text { font-size: 16px; line-height: 1.9; margin: 12px 0 6px; min-height: 70px; }
.choice-list { display: flex; flex-direction: column; gap: 8px; margin-top: 14px; }
.choice-btn {
  text-align: left; background: #fff; border: 1px solid var(--line); border-radius: 10px;
  padding: 11px 14px; font: inherit; cursor: pointer; display: flex; justify-content: space-between;
  align-items: center; gap: 10px; transition: all .15s;
}
.choice-btn:hover:not(:disabled) { border-color: var(--accent); background: var(--accent-soft); }
.choice-btn.locked { opacity: .5; cursor: not-allowed; }
.lock-reason { font-size: 11px; color: var(--muted); }
.settlement-title { font-size: 16px; font-weight: 700; color: var(--accent-deep); margin-bottom: 10px; }
.settlement-grid { display: flex; gap: 12px; margin-bottom: 12px; }
.settlement-stat { flex: 1; background: var(--surface-alt); border-radius: 10px; padding: 8px 12px; display: flex; justify-content: space-between; }
.settlement-label { font-size: 12px; color: var(--muted); }
.delta-plus { color: var(--ok); font-weight: 700; }
.delta-minus { color: var(--danger); font-weight: 700; }
.settlement-line, .settlement-warn { font-size: 12px; margin-bottom: 8px; }
.settlement-warn { color: var(--danger); background: #fdeeee; padding: 6px 10px; border-radius: 8px; }
.settlement-block { font-size: 12px; margin-bottom: 8px; }
.settlement-block ul { margin: 4px 0 0; padding-left: 18px; }
.ending-modal { max-width: 580px; text-align: center; }
.ending-kicker { font-size: 12px; color: var(--muted); letter-spacing: 3px; }
.ending-title { font-size: 24px; color: var(--accent-deep); margin: 8px 0; }
.ending-desc { font-size: 14px; color: var(--ink); }
.ending-profile { text-align: left; flex-direction: row; align-items: center; flex-wrap: wrap; }
.ending-profile .muted { flex-basis: 100%; }
.ending-modal .modal-actions { justify-content: center; }
@media (max-width: 760px) {
  .detail-grid { grid-template-columns: 1fr; }
  .hud-resources { gap: 8px; }
}

/* ---- 劇本測試頁 ---- */
.test-play-row { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; margin-bottom: 12px; }
.test-input {
  flex: 1 1 260px; min-width: 200px; padding: 10px 14px; border: 1px solid var(--line);
  border-radius: 10px; font: inherit; background: #fffdfd; color: var(--ink);
}
.test-input:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px rgba(217, 107, 138, 0.15); }
.test-error { font-size: 12px; color: var(--danger); background: #fdeeee; padding: 8px 12px; border-radius: 8px; margin-bottom: 12px; }
.test-section-title { font-size: 12px; font-weight: 700; color: var(--accent-deep); margin: 14px 0 8px; }
.test-event-chips { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
.test-event-chip {
  display: flex; flex-direction: column; align-items: flex-start; gap: 1px; text-align: left;
  background: #fffdfd; border: 1px solid var(--line); border-radius: 10px; padding: 7px 12px;
  cursor: pointer; font: inherit; transition: all .12s;
}
.test-event-chip:hover { border-color: var(--accent); background: var(--accent-soft); }
.test-chip-id { font-size: 11px; font-weight: 700; color: var(--accent-deep); font-family: Consolas, monospace; }
.test-chip-title { font-size: 12px; color: var(--muted); }
.test-result { background: var(--surface-alt); border: 1px solid var(--line); border-radius: 12px; padding: 14px 16px; margin-bottom: 12px; }
.test-result-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 4px; }
.test-result-head h3 { margin: 0; font-size: 15px; }
.test-result-list { margin: 8px 0 0; padding-left: 20px; font-size: 13px; }
.test-result-list li { margin-bottom: 4px; }
.test-result-beat { font-family: Consolas, monospace; font-size: 12px; color: var(--accent-deep); font-weight: 700; }
.test-help { font-size: 11px; color: var(--muted); margin-top: 12px; border-top: 1px dashed var(--line); padding-top: 10px; }

/* ---- 舞台播放器 ---- */
.stage-overlay {
  position: fixed; inset: 0; z-index: 90; overflow: hidden;
  display: flex; flex-direction: column; justify-content: flex-end;
  background: #1e141b;
}
.stage-scene {
  position: absolute; inset: 0; background-color: #2a1d26;
  background-size: cover; background-position: center;
  background-image: linear-gradient(160deg, #3a2a34 0%, #5a3d4b 55%, #2e222b 100%);
}
.stage-scene::after {
  content: ""; position: absolute; inset: 0; pointer-events: none;
  background: linear-gradient(180deg, rgba(20, 12, 18, 0.18) 0%, rgba(20, 12, 18, 0.04) 45%, rgba(20, 12, 18, 0.72) 100%);
}
.stage-topbar {
  position: absolute; top: 0; left: 0; right: 0; z-index: 3;
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  padding: 12px 18px;
}
.stage-title { color: #fff; font-weight: 700; font-size: 13px; letter-spacing: 1px; text-shadow: 0 1px 6px rgba(0, 0, 0, 0.55); }
.stage-close {
  background: rgba(255, 255, 255, 0.16); color: #fff; border: 1px solid rgba(255, 255, 255, 0.35);
  border-radius: 8px; padding: 5px 12px; font: inherit; font-size: 12px; cursor: pointer;
}
.stage-close:hover { background: rgba(255, 255, 255, 0.28); }
.stage-actor {
  position: absolute; inset: 0; z-index: 1; pointer-events: none;
  display: flex; align-items: flex-end; justify-content: center; padding-bottom: 172px;
}
.stage-actor-inner { height: min(72vh, 600px); display: flex; align-items: flex-end; justify-content: center; }
.stage-stand {
  height: 100%; width: auto; max-width: 92vw; object-fit: contain;
  transform-origin: center bottom; filter: drop-shadow(0 10px 26px rgba(0, 0, 0, 0.4));
}
.stage-stand-fallback {
  width: 220px; height: 320px; border-radius: 16px; background: rgba(255, 255, 255, 0.12);
  color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 700;
}
@keyframes stage-jump {
  0% { transform: translateY(0); }
  25% { transform: translateY(-36px); }
  45% { transform: translateY(0); }
  60% { transform: translateY(-16px); }
  78% { transform: translateY(0); }
  100% { transform: translateY(0); }
}
@keyframes stage-shake {
  0%, 100% { transform: translateX(0) rotate(0); }
  15% { transform: translateX(-10px) rotate(-1.5deg); }
  30% { transform: translateX(9px) rotate(1.5deg); }
  45% { transform: translateX(-8px) rotate(-1deg); }
  60% { transform: translateX(7px) rotate(1deg); }
  75% { transform: translateX(-4px); }
  90% { transform: translateX(3px); }
}
@keyframes stage-bob {
  0%, 100% { transform: translateY(0); }
  30% { transform: translateY(-10px); }
  50% { transform: translateY(0); }
  70% { transform: translateY(-6px); }
  85% { transform: translateY(0); }
}
@keyframes stage-nod {
  0%, 100% { transform: translateY(0) scaleY(1); }
  35% { transform: translateY(8px) scaleY(0.97); }
  65% { transform: translateY(0) scaleY(1); }
}
@keyframes stage-sink {
  0% { transform: translateY(0) scale(1); }
  40% { transform: translateY(22px) scale(0.97); }
  100% { transform: translateY(16px) scale(0.97); }
}
@keyframes stage-recoil {
  0% { transform: translateX(0) scale(1) rotate(0); }
  30% { transform: translateX(26px) scale(0.96) rotate(1.5deg); }
  60% { transform: translateX(14px) scale(0.98) rotate(0.6deg); }
  100% { transform: translateX(0) scale(1) rotate(0); }
}
@keyframes stage-leanin {
  0% { transform: scale(1) translateY(0); }
  45% { transform: scale(1.07) translateY(-10px); }
  100% { transform: scale(1.03) translateY(-4px); }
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
.stage-stand.motion-jump { animation: stage-jump .55s ease-out; }
.stage-stand.motion-shake { animation: stage-shake .5s linear; }
.stage-stand.motion-bob { animation: stage-bob .7s ease-in-out; }
.stage-stand.motion-nod { animation: stage-nod .5s ease-in-out; }
.stage-stand.motion-sink { animation: stage-sink .6s ease-out forwards; }
.stage-stand.motion-recoil { animation: stage-recoil .5s ease-out; }
.stage-stand.motion-leanin { animation: stage-leanin .55s ease-out forwards; }
.stage-stand.motion-sway { animation: stage-sway .8s ease-in-out; }
.stage-stand.motion-pop { animation: stage-pop .4s ease-out; }
.stage-dialogue {
  position: relative; z-index: 2; margin: 0 auto 24px; width: min(920px, calc(100% - 40px));
  background: rgba(255, 252, 253, 0.96); border: 1px solid var(--line); border-radius: 16px;
  padding: 14px 20px 16px; box-shadow: 0 14px 40px rgba(20, 10, 16, 0.35);
  cursor: pointer; min-height: 148px; display: flex; flex-direction: column; gap: 6px;
}
.stage-namebar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.stage-speaker { font-size: 15px; font-weight: 700; color: var(--accent-deep); }
.stage-speaker.narrator { color: var(--muted); }
.stage-expr { font-size: 11px; background: var(--accent-soft); color: var(--accent-deep); padding: 1px 8px; border-radius: 6px; font-weight: 700; }
.stage-sfx { font-size: 11px; color: var(--gold); }
.stage-counter { margin-left: auto; font-size: 11px; color: var(--muted); }
.stage-text { margin: 4px 0 0; font-size: 17px; line-height: 1.85; min-height: 64px; }
.stage-caret { color: var(--accent); margin-left: 2px; animation: stage-blink .8s steps(2) infinite; }
@keyframes stage-blink { 50% { opacity: 0; } }
.stage-choice-panel {
  position: relative; z-index: 2; margin: 0 auto 24px; width: min(680px, calc(100% - 40px));
  display: flex; flex-direction: column; gap: 10px;
}
.stage-choice-prompt {
  text-align: center; color: #fff; font-weight: 700; letter-spacing: 2px; font-size: 13px;
  text-shadow: 0 1px 6px rgba(0, 0, 0, 0.55);
}
.stage-choice-list { display: flex; flex-direction: column; gap: 8px; }
.stage-choice-btn {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; text-align: left;
  font: inherit; font-weight: 700; font-size: 14px; padding: 12px 16px; border-radius: 12px; cursor: pointer;
  background: rgba(255, 252, 253, 0.94); color: var(--ink); border: 2px solid transparent;
  box-shadow: 0 6px 18px rgba(20, 10, 16, 0.28); transition: all .12s;
}
.stage-choice-btn:hover:not(.locked) { border-color: var(--accent); }
.stage-choice-btn.selected { border-color: var(--accent); background: #fff; color: var(--accent-deep); transform: translateX(4px); }
.stage-choice-btn.locked { opacity: .55; cursor: not-allowed; }
.stage-choice-lock { font-size: 11px; font-weight: 600; color: var(--muted); }
.stage-footer {
  position: absolute; bottom: 6px; left: 0; right: 0; z-index: 3; text-align: center;
  font-size: 11px; color: rgba(255, 255, 255, 0.78); pointer-events: none;
}
"""
