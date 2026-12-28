module Domain.Engine exposing
    ( newGame
    , enterLocation
    , switchFocus
    , executeMapAction
    , buyItem
    , useSupplyItem
    , startEvent
    , advanceDialogue
    , selectChoice
    , replayEventWithChoices
    , acknowledgeSettlement
    , reEvaluateEventUnlocks
    , advanceTimeSlot
    , evaluateEnding
    , heroineAtLocation
    , isTriggerableAt
    , pendingRevokes
    , canExecuteChoiceCondition
    , choiceLockReason
    , hasNegativeFlag
    , isHeroineUnlocked
    , displayName
    , resolveText
    , findNode
    , nodeIdOf
    , slotLabel
    , weatherLabel
    , statLabel
    , checkIsHoliday
    )

import Dict exposing (Dict)
import Domain.Data as Data
import Domain.Types exposing (..)
import Set exposing (Set)


-- 隨機數（純函式 LCG，避免額外套件）


nextSeed : Int -> Int
nextSeed seed =
    modBy 2147483647 (seed * 48271)


rollDailyWeatherAndRainChance : GameClock -> Int -> ( GameClock, Int )
rollDailyWeatherAndRainChance clock seed =
    let
        s1 =
            nextSeed seed

        s2 =
            nextSeed s1

        weather =
            if modBy 7 clock.day == 3 then
                Rainy

            else
                case modBy 3 (s1 // 97) of
                    0 ->
                        Sunny

                    1 ->
                        Cloudy

                    _ ->
                        Rainy

        rainBase =
            s2 // 1000

        eveningRainChance =
            if weather == Rainy then
                70 + modBy 26 rainBase

            else
                10 + modBy 55 rainBase
    in
    ( { clock | weather = weather, eveningRainChance = eveningRainChance }, s2 )


checkIsHoliday : Int -> Bool
checkIsHoliday day =
    modBy 7 (day - 1) >= 5


clamp : Int -> Int -> Int -> Int
clamp low high value =
    max low (min high value)


-- 初始化


newGame : Data.GameData -> GameState
newGame gameData =
    let
        base =
            Data.initialStateFromData gameData

        ( clock, seed ) =
            rollDailyWeatherAndRainChance base.clock base.rngSeed
    in
    reEvaluateEventUnlocks { base | clock = clock, rngSeed = seed }


-- 標籤


slotLabel : TimeSlot -> String
slotLabel slot =
    case slot of
        Morning ->
            "早晨"

        Afternoon ->
            "午後"

        Evening ->
            "傍晚"

        Night ->
            "夜晚"


weatherLabel : Weather -> String
weatherLabel weather =
    case weather of
        Sunny ->
            "晴天"

        Cloudy ->
            "多雲"

        Rainy ->
            "雨天"


statLabel : StatKey -> String
statLabel stat =
    case stat of
        Intelligence ->
            "知性"

        Physique ->
            "體格"

        Charm ->
            "魅力"


-- 3.1 輔助：節點、旗標、條件


nodeIdOf : DialogueNode -> String
nodeIdOf node =
    case node of
        LineNode r ->
            r.id

        ChoiceNode r ->
            r.id

        BranchNode r ->
            r.id


findNode : GameEvent -> String -> Maybe DialogueNode
findNode ev nodeId =
    (baseOf ev).scriptNodes
        |> List.filter (\n -> nodeIdOf n == nodeId)
        |> List.head


hasNegativeFlag : GameState -> HeroineId -> Bool
hasNegativeFlag state heroineId =
    case Dict.get heroineId state.heroines of
        Nothing ->
            False

        Just heroine ->
            List.any (\flag -> Set.member flag state.player.flags) heroine.negativeFlagIds


{-| 角色是否已解鎖：該角色的第一個事件（破冰事件）完成才解鎖。
解鎖前不出現在傾心清單與角色檔案中。
-}
isHeroineUnlocked : GameState -> HeroineId -> Bool
isHeroineUnlocked state heroineId =
    case Dict.get heroineId state.heroines of
        Nothing ->
            False

        Just heroine ->
            case Dict.get heroine.icebreakerEventId state.events of
                Just ev ->
                    statusOf ev == Completed

                Nothing ->
                    False


{-| 角色顯示名稱：依已解鎖的情報決定顯示真名、印象外號或「???」。
- 若無 nameIntelId（或已取得）→ 真名；
- 否則若已取得 aliasIntelId → 印象外號；
- 否則 → "???"。
-}
displayName : GameState -> Heroine -> String
displayName state heroine =
    let
        hasIntel id =
            Set.member id heroine.unlockedIntelIds
    in
    case heroine.nameIntelId of
        Nothing ->
            heroine.name

        Just nameIntelId ->
            if hasIntel nameIntelId then
                heroine.name

            else
                case heroine.aliasIntelId of
                    Just aliasIntelId ->
                        if hasIntel aliasIntelId then
                            heroine.alias

                        else
                            "???"

                    Nothing ->
                        "???"


{-| 將劇本文本中的名字佔位符 `{heroineId}` 替換為「當下」顯示名稱。
- 劇本資料不寫死真名，只寫 `{h_lin}` 之類的佔位符；
- 顯示／轉換時依當時的情報狀態套用 displayName（真名／印象外號／"???"）。
- 未對應到任何角色的 `{...}` 保持原樣，不破壞其它內容。
-}
resolveText : GameState -> String -> String
resolveText state text =
    state.heroines
        |> Dict.toList
        |> List.foldl
            (\( heroineId, heroine ) acc ->
                String.replace ("{" ++ heroineId ++ "}") (displayName state heroine) acc
            )
            text


itemCount : GameState -> ItemId -> Int
itemCount state itemId =
    Maybe.withDefault 0 (Dict.get itemId state.player.inventory)


addItem : ItemId -> Int -> Dict ItemId Int -> Dict ItemId Int
addItem itemId delta inv =
    let
        next =
            max 0 (itemCountHelper itemId inv + delta)
    in
    if next == 0 then
        Dict.remove itemId inv

    else
        Dict.insert itemId next inv


itemCountHelper : ItemId -> Dict ItemId Int -> Int
itemCountHelper itemId inv =
    Maybe.withDefault 0 (Dict.get itemId inv)


consumeItem : ItemId -> Dict ItemId Int -> Dict ItemId Int
consumeItem itemId inv =
    addItem itemId -1 inv


meetsStats : PlayerStats -> PlayerStats -> Bool
meetsStats current required =
    current.intelligence >= required.intelligence
        && current.physique >= required.physique
        && current.charm >= required.charm


canExecuteChoiceCondition : GameState -> Maybe ChoiceCondition -> Bool
canExecuteChoiceCondition state condition =
    case condition of
        Nothing ->
            True

        Just c ->
            let
                itemOk =
                    case c.requiredItem of
                        Nothing ->
                            True

                        Just itemId ->
                            itemCount state itemId > 0

                statOk =
                    case c.minStat of
                        Nothing ->
                            True

                        Just required ->
                            meetsStats state.player.stats required
            in
            itemOk && statOk


choiceLockReason : GameState -> Maybe ChoiceCondition -> Maybe String
choiceLockReason state condition =
    case condition of
        Nothing ->
            Nothing

        Just c ->
            let
                itemReason =
                    case c.requiredItem of
                        Just itemId ->
                            if itemCount state itemId > 0 then
                                Nothing

                            else
                                Just ("需要：" ++ itemNameOf state itemId)

                        Nothing ->
                            Nothing

                statReason =
                    case c.minStat of
                        Just required ->
                            if meetsStats state.player.stats required then
                                Nothing

                            else
                                Just "數值不足"

                        Nothing ->
                            Nothing
            in
            case itemReason of
                Just reason ->
                    Just reason

                Nothing ->
                    statReason


itemNameOf : GameState -> ItemId -> String
itemNameOf state itemId =
    Maybe.withDefault itemId (Dict.get itemId state.itemNames)


-- 5.1 傾心切換與時間推進 Tick


enterLocation : LocationId -> GameState -> ( GameState, ActionResult )
enterLocation locationId state =
    if Dict.member locationId state.locations then
        ( { state | currentLocationId = locationId }
        , ActionSuccess { nextScreen = StayMap, toastMessage = Nothing }
        )

    else
        ( state, ActionFailure { reason = InvalidAction, message = "無效的地點" } )


switchFocus : GameState -> Int -> HeroineId -> ( GameState, ActionResult )
switchFocus state slotIndex targetHeroineId =
    let
        slot =
            state.focus.slots
                |> List.filter (\s -> s.slotIndex == slotIndex)
                |> List.head
    in
    if slotIndex < 0 || slotIndex >= state.focus.maxSlots || slot == Nothing then
        ( state, ActionFailure { reason = ConditionNotMet, message = "無效的傾心欄位" } )

    else if not (Dict.member targetHeroineId state.heroines) then
        ( state, ActionFailure { reason = ConditionNotMet, message = "無效的傾心對象" } )

    else if not (isHeroineUnlocked state targetHeroineId) then
        ( state, ActionFailure { reason = ConditionNotMet, message = "該角色尚未解鎖（需完成其第一個事件）" } )

    else if (Maybe.withDefault Nothing (Maybe.map .heroineId slot)) == Just targetHeroineId then
        ( state, ActionFailure { reason = ConditionNotMet, message = "該欄位已傾心此對象" } )

    else if (Maybe.withDefault 1 (Maybe.map .cooldownRemaining slot)) > 0 then
        ( state
        , ActionFailure
            { reason = CooldownActive
            , message =
                "距離下次可切換尚餘 "
                    ++ String.fromInt (Maybe.withDefault 0 (Maybe.map .cooldownRemaining slot))
                    ++ " 格時間"
            }
        )

    else
        let
            updatedSlots =
                List.map
                    (\s ->
                        if s.slotIndex == slotIndex then
                            { s | heroineId = Just targetHeroineId, cooldownRemaining = 6 }

                        else
                            s
                    )
                    state.focus.slots

            heroineName =
                case Dict.get targetHeroineId state.heroines of
                    Just h ->
                        displayName state h

                    Nothing ->
                        targetHeroineId

            focus =
                state.focus
        in
        ( { state | focus = { focus | slots = updatedSlots } }
        , ActionSuccess
            { nextScreen = StayMap
            , toastMessage = Just ("已切換傾心至「" ++ heroineName ++ "」，冷卻 6 格")
            }
        )


advanceTimeSlot : GameState -> ( GameState, NextScreen )
advanceTimeSlot state =
    let
        clock =
            state.clock
    in
    if clock.day == clock.maxDay && clock.slot == Night then
        ( { state | endingResult = Just (evaluateEnding state) }, ShowEnding )

    else
        let
            prevSlot =
                clock.slot

            nextSlot =
                case prevSlot of
                    Morning ->
                        Afternoon

                    Afternoon ->
                        Evening

                    Evening ->
                        Night

                    Night ->
                        Morning

            crossedDay =
                prevSlot == Night

            ( newClock, newSeed ) =
                if crossedDay then
                    let
                        nextDay =
                            clock.day + 1

                        baseClock =
                            { clock
                            | day = nextDay
                            , slot = Morning
                            , isHoliday = checkIsHoliday nextDay
                            }
                    in
                    rollDailyWeatherAndRainChance baseClock state.rngSeed

                else
                    ( { clock | slot = nextSlot }, state.rngSeed )

            player =
                if crossedDay then
                    let
                        p =
                            state.player
                    in
                    { p | stamina = clamp 0 p.maxStamina (p.stamina + 65) }

                else
                    state.player

            dailySupplyUses =
                if crossedDay then
                    Dict.empty

                else
                    state.dailySupplyUses

            slots =
                List.map
                    (\s -> { s | cooldownRemaining = max 0 (s.cooldownRemaining - 1) })
                    state.focus.slots

            focus =
                state.focus

            s1 =
                { state
                | clock = newClock
                , player = player
                , dailySupplyUses = dailySupplyUses
                , rngSeed = newSeed
                , focus = { focus | slots = slots }
                }

            s2 =
                expirePassiveEvents s1

            s3 =
                unlockFocusSlots s2
        in
        ( reEvaluateEventUnlocks s3, StayMap )


expirePassiveEvents : GameState -> GameState
expirePassiveEvents state =
    { state
    | events =
        Dict.map
            (\_ ev ->
                case ev of
                    PassiveGameEvent p ->
                        let
                            isOpen =
                                p.base.status == Locked || p.base.status == Available

                            expired =
                                case p.timeWindow.maxDay of
                                    Just maxDay ->
                                        state.clock.day > maxDay

                                    Nothing ->
                                        False
                        in
                        if isOpen && expired then
                            withStatus Expired ev

                        else
                            ev

                    ActiveGameEvent _ ->
                        ev
            )
            state.events
    }


totalStats : PlayerStats -> Int
totalStats stats =
    stats.intelligence + stats.physique + stats.charm


unlockFocusSlots : GameState -> GameState
unlockFocusSlots state =
    let
        focus =
            state.focus

        score =
            totalStats state.player.stats

        needSecond =
            focus.maxSlots < 2 && (state.clock.day >= 9 || score >= 20)

        withSecond =
            if needSecond then
                { focus
                | maxSlots = 2
                , slots = focus.slots ++ [ { slotIndex = 1, heroineId = Nothing, cooldownRemaining = 0 } ]
                }

            else
                focus

        needThird =
            withSecond.maxSlots < 3 && (state.clock.day >= 15 || score >= 35)

        withThird =
            if needThird then
                { withSecond
                | maxSlots = 3
                , slots = withSecond.slots ++ [ { slotIndex = 2, heroineId = Nothing, cooldownRemaining = 0 } ]
                }

            else
                withSecond
    in
    { state | focus = withThird }


-- 6. 重新評估 LOCKED 事件的前置條件


evaluatePrerequisites : GameState -> GameEvent -> Bool
evaluatePrerequisites state ev =
    let
        base =
            baseOf ev

        pre =
            prereqsOf ev

        heroine =
            Dict.get base.heroineId state.heroines

        hiddenOk =
            if base.hideUntilFlagMet then
                List.any (\f -> Set.member f state.player.flags) pre.requiredFlags

            else
                True

        finalEventOk =
            case heroine of
                Nothing ->
                    True

                Just h ->
                    if base.id == h.finalRelationshipEventId then
                        not (hasNegativeFlag state h.id)

                    else
                        True

        trustOk =
            case ( heroine, pre.minTrust ) of
                ( Just h, Just minTrust ) ->
                    h.trust >= minTrust

                _ ->
                    True

        intelOk =
            case heroine of
                Nothing ->
                    List.isEmpty pre.requiredIntelIds

                Just h ->
                    List.all (\id -> Set.member id h.unlockedIntelIds) pre.requiredIntelIds

        statsOk =
            meetsStats state.player.stats pre.requiredStats

        itemsOk =
            List.all (\id -> itemCount state id > 0) pre.requiredItems

        flagsOk =
            List.all (\f -> Set.member f state.player.flags) pre.requiredFlags

        eventsOk =
            List.all
                (\id ->
                    case Dict.get id state.events of
                        Just target ->
                            statusOf target == Completed

                        Nothing ->
                            False
                )
                pre.eventIds

        actionCountsOk =
            List.all
                (\req ->
                    (Dict.get (actionCountKey req.locationId req.actionId) state.actionCounts
                        |> Maybe.withDefault 0
                    )
                        >= req.minCount
                )
                pre.requiredActionCounts

        windowOk =
            case ev of
                PassiveGameEvent p ->
                    let
                        minDayOk =
                            case p.timeWindow.minDay of
                                Nothing ->
                                    True

                                Just d ->
                                    state.clock.day >= d

                        maxDayOk =
                            case p.timeWindow.maxDay of
                                Nothing ->
                                    True

                                Just d ->
                                    state.clock.day <= d
                    in
                    minDayOk && maxDayOk

                ActiveGameEvent _ ->
                    True
    in
    hiddenOk
        && finalEventOk
        && trustOk
        && intelOk
        && statsOk
        && itemsOk
        && flagsOk
        && eventsOk
        && actionCountsOk
        && windowOk


reEvaluateEventUnlocks : GameState -> GameState
reEvaluateEventUnlocks state =
    { state
    | events =
        Dict.map
            (\_ ev ->
                if statusOf ev == Locked && evaluatePrerequisites state ev then
                    withStatus Available ev

                else
                    ev
            )
            state.events
    }


-- 常駐行動與商店經濟


applyStatRewards : PlayerStats -> PlayerStats -> Bool -> PlayerStats
applyStatRewards current reward boosted =
    let
        factor =
            if boosted then
                2

            else
                1
    in
    { intelligence = current.intelligence + reward.intelligence * factor
    , physique = current.physique + reward.physique * factor
    , charm = current.charm + reward.charm * factor
    }


grantFirstNewIntel : GameState -> List IntelId -> ( GameState, Maybe String )
grantFirstNewIntel state candidates =
    case candidates of
        [] ->
            ( state, Nothing )

        first :: rest ->
            case Dict.get first state.intels of
                Nothing ->
                    grantFirstNewIntel state rest

                Just intel ->
                    case Dict.get intel.heroineId state.heroines of
                        Nothing ->
                            grantFirstNewIntel state rest

                        Just heroine ->
                            if Set.member first heroine.unlockedIntelIds then
                                grantFirstNewIntel state rest

                            else
                                let
                                    updatedHeroines =
                                        Dict.insert
                                            intel.heroineId
                                            { heroine | unlockedIntelIds = Set.insert first heroine.unlockedIntelIds }
                                            state.heroines
                                in
                                ( { state | heroines = updatedHeroines }, Just intel.summary )


executeMapAction : GameState -> LocationId -> ActionId -> ( GameState, ActionResult )
executeMapAction state locationId actionId =
    case Dict.get locationId state.locations of
        Nothing ->
            ( state, ActionFailure { reason = InvalidAction, message = "無效的地點" } )

        Just location ->
            case List.filter (\a -> a.id == actionId) location.availableActions |> List.head of
                Nothing ->
                    ( state, ActionFailure { reason = InvalidAction, message = "無效的行動" } )

                Just action ->
                    let
                        player =
                            state.player
                    in
                    if action.staminaDelta < 0 && player.stamina < -action.staminaDelta then
                        ( state
                        , ActionFailure
                            { reason = InsufficientStamina
                            , message = "體力不足，需要 " ++ String.fromInt (-action.staminaDelta) ++ " 點體力"
                            }
                        )

                    else
                        let
                            boosted =
                                Set.member "FLAG_GEAR_BOOST" player.flags

                            updatedPlayer =
                                { player
                                | stamina = clamp 0 player.maxStamina (player.stamina + action.staminaDelta)
                                , money = max 0 (player.money + action.moneyDelta)
                                , stats = applyStatRewards player.stats action.statRewards boosted
                                }

                            ( withIntel, intelSummary ) =
                                grantFirstNewIntel { state | player = updatedPlayer } action.grantIntelIds

                            toast =
                                case intelSummary of
                                    Just summary ->
                                        "取得情報：" ++ summary

                                    Nothing ->
                                        action.label ++ "完成"

                            countKey =
                                actionCountKey locationId actionId

                            withCount =
                                { withIntel
                                | actionCounts =
                                    Dict.insert countKey
                                        ((Dict.get countKey withIntel.actionCounts |> Maybe.withDefault 0) + 1)
                                        withIntel.actionCounts
                                }

                            ( s1, nextScreen ) =
                                if action.costTimeSlots == 1 then
                                    advanceTimeSlot withCount

                                else
                                    ( withCount, StayMap )
                        in
                        ( s1
                        , ActionSuccess
                            { nextScreen = nextScreen
                            , toastMessage = Just toast
                            }
                        )


findShopItem : GameState -> ItemId -> Maybe ShopItem
findShopItem state itemId =
    state.locations
        |> Dict.values
        |> List.concatMap (\l -> l.shopItems)
        |> List.filter (\item -> item.itemId == itemId)
        |> List.head


buyItem : GameState -> ItemId -> Int -> ( GameState, ActionResult )
buyItem state itemId quantity =
    if quantity <= 0 then
        ( state, ActionFailure { reason = InvalidAction, message = "購買數量必須大於 0" } )

    else
        case Dict.get state.currentLocationId state.locations of
            Nothing ->
                ( state, ActionFailure { reason = InvalidAction, message = "無效的地點" } )

            Just location ->
                case List.filter (\i -> i.itemId == itemId) location.shopItems |> List.head of
                    Nothing ->
                        ( state, ActionFailure { reason = ConditionNotMet, message = "此地點沒有販售該物品" } )

                    Just item ->
                        let
                            cost =
                                item.price * quantity
                        in
                        if state.player.money < cost then
                            ( state
                            , ActionFailure
                                { reason = InsufficientMoney
                                , message = "金錢不足，需要 ¥" ++ String.fromInt cost
                                }
                            )

                        else
                            let
                                player =
                                    state.player

                                updatedPlayer =
                                    { player
                                    | money = player.money - cost
                                    , inventory = addItem itemId quantity player.inventory
                                    }

                                flags =
                                    if item.category == EfficiencyGear then
                                        Set.insert "FLAG_GEAR_BOOST" player.flags

                                    else
                                        player.flags

                                updatedPlayer2 =
                                    { updatedPlayer | flags = flags }
                            in
                            ( { state | player = updatedPlayer2 }
                            , ActionSuccess
                                { nextScreen = StayMap
                                , toastMessage = Just ("已購買 " ++ item.name ++ " ×" ++ String.fromInt quantity)
                                }
                            )


useSupplyItem : GameState -> ItemId -> ( GameState, ActionResult )
useSupplyItem state itemId =
    case findShopItem state itemId of
        Nothing ->
            ( state, ActionFailure { reason = InvalidAction, message = "無效的補給品" } )

        Just item ->
            case item.staminaRestore of
                Nothing ->
                    ( state, ActionFailure { reason = ConditionNotMet, message = "此物品無法使用" } )

                Just restore ->
                    let
                        player =
                            state.player

                        used =
                            Maybe.withDefault 0 (Dict.get itemId state.dailySupplyUses)

                        limitOk =
                            case item.dailyUseLimit of
                                Nothing ->
                                    True

                                Just limit ->
                                    used < limit
                    in
                    if itemCount state itemId <= 0 then
                        ( state, ActionFailure { reason = ConditionNotMet, message = "背包中沒有此物品" } )

                    else if not limitOk then
                        ( state
                        , ActionFailure
                            { reason = DailyLimitReached
                            , message = "今日飲用次數已達上限"
                            }
                        )

                    else if player.stamina >= player.maxStamina then
                        ( state, ActionFailure { reason = ConditionNotMet, message = "體力已滿" } )

                    else
                        let
                            updatedPlayer =
                                { player
                                | stamina = clamp 0 player.maxStamina (player.stamina + restore)
                                , inventory = consumeItem itemId player.inventory
                                }

                            updatedUses =
                                Dict.insert itemId (used + 1) state.dailySupplyUses
                        in
                        ( { state | player = updatedPlayer, dailySupplyUses = updatedUses }
                        , ActionSuccess
                            { nextScreen = StayMap
                            , toastMessage = Just ("使用 " ++ item.name ++ "，回復 " ++ String.fromInt restore ++ " 體力")
                            }
                        )


-- 3.2 副作用與對話推進


applyEffects : GameState -> HeroineId -> NodeEffects -> GameState
applyEffects state heroineId effects =
    let
        player =
            state.player

        updatedPlayer =
            { player
            | stamina = clamp 0 player.maxStamina (player.stamina + effects.staminaDelta)
            , inventory =
                List.foldl consumeItem player.inventory effects.consumeItems
            , flags =
                effects.grantFlags
                    |> List.foldl Set.insert player.flags
                    |> (\s -> List.foldl Set.remove s effects.clearFlags)
            }

        updatedHeroines =
            Dict.update
                heroineId
                (\maybeHeroine ->
                    Maybe.map
                        (\h ->
                            { h
                            | trust = max 0 (h.trust + effects.trustDelta)
                            , unlockedIntelIds =
                                List.foldl Set.insert h.unlockedIntelIds effects.grantIntelIds
                            }
                        )
                        maybeHeroine
                )
                state.heroines

        updatedStats =
            { intelligence = player.stats.intelligence + effects.statRewards.intelligence
            , physique = player.stats.physique + effects.statRewards.physique
            , charm = player.stats.charm + effects.statRewards.charm
            }
    in
    { state
    | player = { updatedPlayer | stats = updatedStats }
    , heroines = updatedHeroines
    }


applyEffectsAndRecordBuffer : GameState -> GameEvent -> NodeEffects -> ( GameState, Settlement )
applyEffectsAndRecordBuffer state ev effects =
    case state.activeDialogue of
        Nothing ->
            ( applyEffects state (heroineIdOf ev) effects
            , emptySettlement (baseOf ev).title
            )

        Just session ->
            let
                updatedState =
                    applyEffects state (heroineIdOf ev) effects

                buffer =
                    session.settlementBuffer

                newIntelSummaries =
                    List.filterMap
                        (\id ->
                            case Dict.get id updatedState.intels of
                                Just intel ->
                                    Just intel.summary

                                Nothing ->
                                    Nothing
                        )
                        effects.grantIntelIds

                updatedBuffer =
                    { buffer
                    | trustDelta = buffer.trustDelta + effects.trustDelta
                    , staminaDelta = buffer.staminaDelta + effects.staminaDelta
                    , consumedItems = buffer.consumedItems ++ effects.consumeItems
                    , unlockedIntelSummaries = buffer.unlockedIntelSummaries ++ newIntelSummaries
                    }
            in
            ( { updatedState
              | activeDialogue = Just { session | settlementBuffer = updatedBuffer }
              }
            , updatedBuffer
            )


resolveNextNonBranchNode : GameState -> GameEvent -> Maybe String -> Maybe String
resolveNextNonBranchNode state ev rawNext =
    let
        trust =
            case Dict.get (heroineIdOf ev) state.heroines of
                Nothing ->
                    0

                Just h ->
                    h.trust

        step id depth =
            if depth > 30 then
                Nothing

            else
                case findNode ev id of
                    Just (BranchNode b) ->
                        let
                            flagsOk =
                                List.all (\f -> Set.member f state.player.flags) b.requiredFlags

                            trustOk =
                                case b.minTrust of
                                    Nothing ->
                                        True

                                    Just minTrust ->
                                        trust >= minTrust
                        in
                        step
                            (if flagsOk && trustOk then
                                b.trueNodeId

                             else
                                b.falseNodeId
                            )
                            (depth + 1)

                    Just _ ->
                        Just id

                    Nothing ->
                        Nothing
    in
    case rawNext of
        Nothing ->
            Nothing

        Just id ->
            step id 0


pendingRevokes : GameState -> GameEvent -> List GameEvent
pendingRevokes state ev =
    case ev of
        PassiveGameEvent p ->
            List.filterMap
                (\id ->
                    case Dict.get id state.events of
                        Just target ->
                            if statusOf target == Locked || statusOf target == Available then
                                Just target

                            else
                                Nothing

                        Nothing ->
                            Nothing
                )
                p.revokesActiveEventIds

        ActiveGameEvent _ ->
            []


-- 5.2 事件啟動、撤銷防呆與對話推進


startEvent : GameState -> EventId -> Bool -> ( GameState, ActionResult )
startEvent state eventId confirmRevokeWarning =
    case Dict.get eventId state.events of
        Nothing ->
            ( state, ActionFailure { reason = ConditionNotMet, message = "事件不存在" } )

        Just ev ->
            if statusOf ev /= Available then
                ( state, ActionFailure { reason = ConditionNotMet, message = "事件尚未解鎖或已失效" } )

            else if not (evaluatePrerequisites state ev) then
                ( state, ActionFailure { reason = ConditionNotMet, message = "事件前置條件尚未達成" } )

            else
                let
                    windowCheck =
                        case ev of
                            PassiveGameEvent p ->
                                let
                                    tw =
                                        p.timeWindow

                                    slotOk =
                                        List.member state.clock.slot tw.allowedSlots

                                    weatherOk =
                                        List.isEmpty tw.allowedWeathers
                                            || List.member state.clock.weather tw.allowedWeathers

                                    locationOk =
                                        p.locationId == state.currentLocationId
                                in
                                slotOk && weatherOk && locationOk

                            ActiveGameEvent _ ->
                                True

                    warnings =
                        pendingRevokes state ev
                in
                if not windowCheck then
                    ( state
                    , ActionFailure
                        { reason = ConditionNotMet
                        , message = "時間、天候或地點不符，無法觸發此事件"
                        }
                    )

                else if not confirmRevokeWarning && not (List.isEmpty warnings) then
                    let
                        titles =
                            warnings
                                |> List.map (baseOf >> .title)
                                |> String.join "、"
                    in
                    ( state
                    , ActionFailure
                        { reason = RequireRevokeConfirm
                        , message = "完成此事件後，將無法再觸發：【" ++ titles ++ "】，確定要繼續嗎？"
                        }
                    )

                else
                    case resolveNextNonBranchNode state ev (Just (baseOf ev).entryNodeId) of
                        Nothing ->
                            ( state, ActionFailure { reason = InvalidAction, message = "事件對話節點異常" } )

                        Just startNodeId ->
                            let
                                session =
                                    { eventId = eventId
                                    , currentNodeId = startNodeId
                                    , settlementBuffer = emptySettlement (baseOf ev).title
                                    }

                                startedState =
                                    { state | activeDialogue = Just session }
                            in
                            -- 走到入口節點時套用該句效果（與 moveToNodeOrFinish 一致：效果只在「進入節點」時套用一次）
                            case findNode ev startNodeId of
                                Just (LineNode lineNode) ->
                                    case lineNode.effects of
                                        Nothing ->
                                            ( startedState
                                            , ActionSuccess { nextScreen = EnterDialogue, toastMessage = Nothing }
                                            )

                                        Just effects ->
                                            ( Tuple.first (applyEffectsAndRecordBuffer startedState ev effects)
                                            , ActionSuccess { nextScreen = EnterDialogue, toastMessage = Nothing }
                                            )

                                _ ->
                                    ( startedState
                                    , ActionSuccess { nextScreen = EnterDialogue, toastMessage = Nothing }
                                    )


advanceDialogue : GameState -> ( GameState, ActionResult )
advanceDialogue state =
    case state.activeDialogue of
        Nothing ->
            ( state, ActionFailure { reason = InvalidAction, message = "目前沒有進行中的對話" } )

        Just session ->
            case Dict.get session.eventId state.events of
                Nothing ->
                    ( state, ActionFailure { reason = InvalidAction, message = "事件不存在" } )

                Just ev ->
                    case findNode ev session.currentNodeId of
                        Just (LineNode lineNode) ->
                            -- 目前這句的效果已在「進入節點」時套用過，這裡只負責推進到下一句
                            moveToNodeOrFinish state ev lineNode.nextNodeId

                        _ ->
                            ( state, ActionFailure { reason = InvalidAction, message = "目前並非台詞節點" } )


selectChoice : GameState -> Int -> ( GameState, ActionResult )
selectChoice state choiceIndex =
    case state.activeDialogue of
        Nothing ->
            ( state, ActionFailure { reason = InvalidAction, message = "目前沒有進行中的對話" } )

        Just session ->
            case Dict.get session.eventId state.events of
                Nothing ->
                    ( state, ActionFailure { reason = InvalidAction, message = "事件不存在" } )

                Just ev ->
                    case findNode ev session.currentNodeId of
                        Just (ChoiceNode choiceNode) ->
                            case List.drop choiceIndex choiceNode.choices |> List.head of
                                Nothing ->
                                    ( state, ActionFailure { reason = InvalidAction, message = "無效的選項" } )

                                Just option ->
                                    if not (canExecuteChoiceCondition state option.condition) then
                                        ( state
                                        , ActionFailure
                                            { reason = ConditionNotMet
                                            , message =
                                                Maybe.withDefault "條件未達成" (choiceLockReason state option.condition)
                                            }
                                        )

                                    else
                                        let
                                            stateAfterEffects =
                                                case option.effects of
                                                    Nothing ->
                                                        state

                                                    Just effects ->
                                                        Tuple.first (applyEffectsAndRecordBuffer state ev effects)
                                        in
                                        moveToNodeOrFinish stateAfterEffects ev option.targetNodeId

                        _ ->
                            ( state, ActionFailure { reason = InvalidAction, message = "目前並非選項節點" } )


moveToNodeOrFinish : GameState -> GameEvent -> Maybe String -> ( GameState, ActionResult )
moveToNodeOrFinish state ev rawNext =
    case resolveNextNonBranchNode state ev rawNext of
        Just nodeId ->
            case state.activeDialogue of
                Nothing ->
                    ( state, ActionFailure { reason = InvalidAction, message = "對話狀態遺失" } )

                Just session ->
                    let
                        session1 =
                            { session | currentNodeId = nodeId }

                        state1 =
                            { state | activeDialogue = Just session1 }
                    in
                    case findNode ev nodeId of
                        Just (LineNode lineNode) ->
                            case lineNode.effects of
                                Nothing ->
                                    ( state1
                                    , ActionSuccess { nextScreen = EnterDialogue, toastMessage = Nothing }
                                    )

                                Just effects ->
                                    let
                                        ( state2, _ ) =
                                            applyEffectsAndRecordBuffer state1 ev effects
                                    in
                                    ( state2
                                    , ActionSuccess { nextScreen = EnterDialogue, toastMessage = Nothing }
                                    )

                        _ ->
                            ( state1
                            , ActionSuccess { nextScreen = EnterDialogue, toastMessage = Nothing }
                            )

        Nothing ->
            finishEvent state ev


finishEvent : GameState -> GameEvent -> ( GameState, ActionResult )
finishEvent state ev =
    case state.activeDialogue of
        Nothing ->
            ( state, ActionFailure { reason = InvalidAction, message = "對話狀態遺失" } )

        Just session ->
            let
                updatedEvents =
                    Dict.insert (eventIdOf ev) (withStatus Completed ev) state.events

                ( finalEvents, revokedTitles ) =
                    case ev of
                        PassiveGameEvent p ->
                            let
                                step activeId ( eventsDict, titles ) =
                                    case Dict.get activeId eventsDict of
                                        Just target ->
                                            if statusOf target == Locked || statusOf target == Available then
                                                ( Dict.insert activeId (withStatus Revoked target) eventsDict
                                                , titles ++ [ (baseOf target).title ]
                                                )

                                            else
                                                ( eventsDict, titles )

                                        Nothing ->
                                            ( eventsDict, titles )
                            in
                            List.foldl step ( updatedEvents, [] ) p.revokesActiveEventIds

                        ActiveGameEvent _ ->
                            ( updatedEvents, [] )

                buffer =
                    session.settlementBuffer

                finalBuffer =
                    { buffer | revokedEventTitles = revokedTitles }

                s1 =
                    { state
                    | events = finalEvents
                    , lastSettlement = Just finalBuffer
                    , activeDialogue = Nothing
                    }

                ( s2, postTickScreen ) =
                    advanceTimeSlot s1
            in
            ( s2
            , ActionSuccess
                { nextScreen =
                    if postTickScreen == ShowEnding then
                        ShowEnding

                    else
                        ShowSettlement
                , toastMessage = Nothing
                }
            )


acknowledgeSettlement : GameState -> ( GameState, ActionResult )
acknowledgeSettlement state =
    ( { state | lastSettlement = Nothing }
    , ActionSuccess { nextScreen = StayMap, toastMessage = Nothing }
    )


{-| 以舞台播放器回傳的選擇序列重放事件流程。

呼叫前需先以 `startEvent` 開啟事件（`state.activeDialogue` 已指向入口節點）。
`choices` 為 `( ChoiceNode id, 選項索引 )` 的依序清單：
- 逐句呼叫 `advanceDialogue` 推進到對應的選項節點（途中套用所有台詞效果）；
- 呼叫 `selectChoice` 套用選項效果並解析分歧；
- 全部選完後推進剩餘台詞直到事件結束（結算、推進時間格）。

回傳值與 `advanceDialogue` / `selectChoice` 相同：成功時 `nextScreen` 為
`ShowSettlement` 或 `ShowEnding`。
-}
replayEventWithChoices : GameState -> List ( String, Int ) -> ( GameState, ActionResult )
replayEventWithChoices state choices =
    case state.activeDialogue of
        Nothing ->
            ( state, ActionFailure { reason = InvalidAction, message = "目前沒有進行中的對話" } )

        Just _ ->
            replayChoices state choices 0


replayChoices : GameState -> List ( String, Int ) -> Int -> ( GameState, ActionResult )
replayChoices state choices depth =
    if depth > 64 then
        ( state, ActionFailure { reason = InvalidAction, message = "事件劇本流程異常" } )

    else
        case choices of
            [] ->
                drainDialogue state 0

            ( nodeId, optionIndex ) :: rest ->
                let
                    ( reachedState, reached ) =
                        advanceUntilNode state nodeId 0
                in
                if not reached then
                    ( reachedState
                    , ActionFailure
                        { reason = InvalidAction
                        , message = "找不到對應的選項節點：" ++ nodeId
                        }
                    )

                else
                    case selectChoice reachedState optionIndex of
                        ( nextState, ActionSuccess { nextScreen } ) ->
                            case nextState.activeDialogue of
                                Nothing ->
                                    -- 選項直接結束事件（已結算、已推進時間格）
                                    ( nextState
                                    , ActionSuccess { nextScreen = nextScreen, toastMessage = Nothing }
                                    )

                                Just _ ->
                                    replayChoices nextState rest (depth + 1)

                        failure ->
                            failure


{-| 逐句推進對話，直到 `currentNodeId` 等於目標選項節點。
回傳 `(新狀態, 是否到達)`。
-}
advanceUntilNode : GameState -> String -> Int -> ( GameState, Bool )
advanceUntilNode state targetNodeId depth =
    if depth > 300 then
        ( state, False )

    else
        case state.activeDialogue of
            Nothing ->
                ( state, False )

            Just session ->
                if session.currentNodeId == targetNodeId then
                    ( state, True )

                else
                    case Dict.get session.eventId state.events of
                        Nothing ->
                            ( state, False )

                        Just ev ->
                            case findNode ev session.currentNodeId of
                                Just (LineNode _) ->
                                    let
                                        ( nextState, result ) =
                                            advanceDialogue state
                                    in
                                    case result of
                                        ActionSuccess { nextScreen } ->
                                            if nextScreen == EnterDialogue then
                                                advanceUntilNode nextState targetNodeId (depth + 1)

                                            else
                                                ( nextState, False )

                                        ActionFailure _ ->
                                            ( nextState, False )

                                _ ->
                                    ( state, False )


{-| 沒有剩餘選擇時，逐句推進對話直到事件結束。 
-}
drainDialogue : GameState -> Int -> ( GameState, ActionResult )
drainDialogue state depth =
    if depth > 300 then
        ( state, ActionFailure { reason = InvalidAction, message = "事件劇本流程異常" } )

    else
        case state.activeDialogue of
            Nothing ->
                ( state
                , ActionSuccess
                    { nextScreen =
                        if state.endingResult /= Nothing then
                            ShowEnding

                        else
                            ShowSettlement
                    , toastMessage = Nothing
                    }
                )

            Just _ ->
                let
                    ( nextState, result ) =
                        advanceDialogue state
                in
                case result of
                    ActionSuccess { nextScreen } ->
                        if nextScreen == EnterDialogue then
                            drainDialogue nextState (depth + 1)

                        else
                            ( nextState, result )

                    ActionFailure _ ->
                        ( nextState, result )


-- 在場角色與可觸發事件


heroineAtLocation : GameState -> LocationId -> List Heroine
heroineAtLocation state locationId =
    let
        clock =
            state.clock

        matches rule =
            rule.locationId == locationId
                && rule.isHoliday == clock.isHoliday
                && rule.slot == clock.slot
                && (List.isEmpty rule.allowedWeathers
                    || List.member clock.weather rule.allowedWeathers)
    in
    state.heroines
        |> Dict.values
        |> List.filter (\h -> List.any matches h.schedule)


isTriggerableAt : GameState -> LocationId -> GameEvent -> Bool
isTriggerableAt state locationId ev =
    if statusOf ev /= Available then
        False

    else
        case ev of
            PassiveGameEvent p ->
                let
                    tw =
                        p.timeWindow

                    minDayOk =
                        case tw.minDay of
                            Nothing ->
                                True

                            Just d ->
                                state.clock.day >= d

                    maxDayOk =
                        case tw.maxDay of
                            Nothing ->
                                True

                            Just d ->
                                state.clock.day <= d
                in
                p.locationId == locationId
                    && List.member state.clock.slot tw.allowedSlots
                    && (List.isEmpty tw.allowedWeathers
                        || List.member state.clock.weather tw.allowedWeathers)
                    && minDayOk
                    && maxDayOk

            ActiveGameEvent _ ->
                True


-- 5.3 第 21 天結局判定


hasExclusiveCommitmentConflict : GameState -> List Heroine -> Bool
hasExclusiveCommitmentConflict state candidates =
    let
        exclusiveFlags =
            List.filterMap
                (\h ->
                    let
                        flag =
                            "FLAG_EXCLUSIVE_" ++ h.id
                    in
                    if Set.member flag state.player.flags then
                        Just flag

                    else
                        Nothing
                )
                candidates
    in
    List.length exclusiveFlags >= 2


evaluateSoloEnding : Player -> EndingResult
evaluateSoloEnding player =
    let
        stats =
            player.stats

        pairs =
            [ ( Intelligence, stats.intelligence )
            , ( Physique, stats.physique )
            , ( Charm, stats.charm )
            ]

        best =
            List.foldl
                (\( key, value ) ( bestKey, bestValue ) ->
                    if value > bestValue then
                        ( Just key, value )

                    else
                        ( bestKey, bestValue )
                )
                ( Nothing, 0 )
                pairs
    in
    if Tuple.second best >= 30 || player.money >= 10000 then
        SoloGrowth (Tuple.first best)

    else
        SoloPlain


evaluateEnding : GameState -> EndingResult
evaluateEnding state =
    let
        isCompleted id =
            case Dict.get id state.events of
                Nothing ->
                    False

                Just ev ->
                    statusOf ev == Completed

        classify heroine =
            if
                isCompleted heroine.finalRelationshipEventId
                    && heroine.trust >= 80
                    && not (hasNegativeFlag state heroine.id)
            then
                ( Just heroine, Nothing )

            else if
                isCompleted heroine.icebreakerEventId
                    && heroine.trust >= 45
            then
                ( Nothing, Just heroine )

            else
                ( Nothing, Nothing )

        results =
            List.map classify (Dict.values state.heroines)

        romanceCandidates =
            List.filterMap Tuple.first results

        friendCandidates =
            List.filterMap Tuple.second results
                |> List.sortBy (\h -> -h.trust)
    in
    if List.length romanceCandidates >= 2 then
        if hasExclusiveCommitmentConflict state romanceCandidates then
            ShurabaSpecial (List.map .id romanceCandidates)

        else
            FinalChoice (List.map .id romanceCandidates)

    else
        case romanceCandidates of
            [ single ] ->
                Romance single.id

            _ ->
                case friendCandidates of
                    first :: _ ->
                        FriendBittersweet first.id

                    [] ->
                        evaluateSoloEnding state.player

