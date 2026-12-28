module Contract.ViewModel exposing
    ( HudViewModel
    , LocationSummaryVM
    , PresentHeroineBadgeVM
    , ActionVM
    , RevokeWarningVM
    , TriggerableEventVM
    , PresentHeroineVM
    , ShopItemVM
    , LocationDetailVM
    , FocusSlotVM
    , FocusOverviewVM
    , ConditionVM
    , PotentialEventVM
    , HeroineFocusDetailVM
    , IntelVM
    , LocationRefVM
    , HeroineProfileVM
    , InventoryItemVM
    , DialogueNodeType(..)
    , ChoiceVM
    , DialogueViewModel
    , EventSettlementVM
    , EndingResultVM(..)
    , getHudState
    , getMapLocations
    , getLocationDetail
    , getFocusOverview
    , getHeroineFocusList
    , getHeroineProfiles
    , getInventory
    , getShopItems
    , getCurrentDialogueState
    , getLastEventSettlement
    , getEndingResult
    , eventStatusLabel
    , eventTypeLabel
    , intelCategoryLabel
    , shopCategoryLabel
    )

import Dict exposing (Dict)
import Domain.Engine as Engine
import Domain.Types exposing (..)
import Set exposing (Set)


-- 4.1 IModelGetterV1 ViewModels


type alias HudViewModel =
    { day : Int
    , maxDay : Int
    , slot : TimeSlot
    , slotText : String
    , isHoliday : Bool
    , weather : Weather
    , weatherText : String
    , eveningRainChance : Int
    , stamina : Int
    , maxStamina : Int
    , money : Int
    , stats : PlayerStats
    }


type alias PresentHeroineBadgeVM =
    { heroineId : HeroineId
    , name : String
    , unlocked : Bool
    }


type alias LocationSummaryVM =
    { locationId : LocationId
    , name : String
    , presentHeroines : List PresentHeroineBadgeVM
    , triggerableEventCount : Int
    , hasShop : Bool
    }


type alias ActionVM =
    { actionId : ActionId
    , label : String
    , costTimeSlots : Int
    , staminaDelta : Int
    , moneyDelta : Int
    , statRewards : PlayerStats
    , canExecute : Bool
    , disableReason : Maybe String
    }


type alias RevokeWarningVM =
    { eventId : EventId
    , title : String
    }


type alias TriggerableEventVM =
    { eventId : EventId
    , eventType : EventType
    , title : String
    , revokeWarnings : List RevokeWarningVM
    }


type alias PresentHeroineVM =
    { heroineId : HeroineId
    , name : String
    , trust : Int
    , triggerableEvents : List TriggerableEventVM
    }


type alias ShopItemVM =
    { itemId : ItemId
    , name : String
    , price : Int
    , category : ShopCategory
    , categoryText : String
    , description : String
    , dailyUseLimit : Maybe Int
    , dailyUsed : Int
    , canBuy : Bool
    , disableReason : Maybe String
    }


type alias LocationDetailVM =
    { locationId : LocationId
    , locationName : String
    , actions : List ActionVM
    , presentHeroines : List PresentHeroineVM
    , shopItems : List ShopItemVM
    }


type alias FocusSlotVM =
    { slotIndex : Int
    , heroineId : Maybe HeroineId
    , heroineName : Maybe String
    , cooldownRemaining : Int
    , canSwitch : Bool
    }


type alias FocusOverviewVM =
    { maxSlots : Int
    , slots : List FocusSlotVM
    }


type alias ConditionVM =
    { description : String
    , isMet : Bool
    }


type alias PotentialEventVM =
    { eventId : EventId
    , eventType : EventType
    , displayTitle : String
    , status : EventStatus
    , timeWindowHint : Maybe String
    , conditions : List ConditionVM
    }


type alias HeroineFocusDetailVM =
    { heroineId : HeroineId
    , heroineName : String
    , trust : Int
    , potentialEvents : List PotentialEventVM
    }


type alias IntelVM =
    { id : IntelId
    , categoryText : String
    , summary : String
    }


type alias LocationRefVM =
    { locationId : LocationId
    , name : String
    }


type alias HeroineProfileVM =
    { heroineId : HeroineId
    , name : String
    , bio : String
    , trust : Int
    , unlockedIntel : List IntelVM
    , icebreakerDone : Bool
    , finalDone : Bool
    , unresolvedNegativeFlag : Bool
    , currentLocation : Maybe LocationRefVM
    }


type alias InventoryItemVM =
    { itemId : ItemId
    , name : String
    , quantity : Int
    , description : String
    , isSupply : Bool
    , canUse : Bool
    , disableReason : Maybe String
    }


type DialogueNodeType
    = LineNodeVM
    | ChoiceNodeVM


type alias ChoiceVM =
    { choiceIndex : Int
    , label : String
    , isSelectable : Bool
    , lockReason : Maybe String
    }


type alias DialogueViewModel =
    { eventId : EventId
    , eventTitle : String
    , nodeType : DialogueNodeType
    , speakerName : Maybe String
    , expression : Maybe String
    , sfx : Maybe String
    , text : Maybe String
    , choices : List ChoiceVM
    }


type alias EventSettlementVM =
    { eventTitle : String
    , trustDelta : Int
    , staminaDelta : Int
    , consumedItems : List String
    , unlockedIntelSummaries : List String
    , revokedEventTitles : List String
    }


type EndingResultVM
    = RomanceVM HeroineProfileVM
    | FinalChoiceVM (List HeroineProfileVM)
    | ShurabaSpecialVM (List HeroineProfileVM)
    | FriendBittersweetVM HeroineProfileVM
    | SoloGrowthVM (Maybe String)
    | SoloPlainVM


-- 標籤


eventStatusLabel : EventStatus -> String
eventStatusLabel status =
    case status of
        Locked ->
            "未解鎖"

        Available ->
            "可觸發"

        Completed ->
            "已完成"

        Expired ->
            "已錯過"

        Revoked ->
            "已撤銷"


eventTypeLabel : EventType -> String
eventTypeLabel eventType =
    case eventType of
        Passive ->
            "被動・限時"

        Active ->
            "主動・階段"


intelCategoryLabel : IntelCategory -> String
intelCategoryLabel category =
    case category of
        ScheduleIntel ->
            "作息線索"

        PreferenceIntel ->
            "送禮喜好"

        SecretIntel ->
            "心防與地雷"

        NameIntel ->
            "真名"

        AliasIntel ->
            "印象稱呼"


shopCategoryLabel : ShopCategory -> String
shopCategoryLabel category =
    case category of
        EventKey ->
            "事件關鍵"

        StaminaSupply ->
            "體力補給"

        ApologyGift ->
            "補償道歉"

        EfficiencyGear ->
            "增幅裝備"

        IntelGuide ->
            "情報刊物"


-- 內部共用


itemName : GameState -> ItemId -> String
itemName state itemId =
    Maybe.withDefault itemId (Dict.get itemId state.itemNames)


itemQuantity : GameState -> ItemId -> Int
itemQuantity state itemId =
    Maybe.withDefault 0 (Dict.get itemId state.player.inventory)


describeStat : String -> Int -> String
describeStat label value =
    label ++ " >= " ++ String.fromInt value


statsDescriptions : PlayerStats -> List String
statsDescriptions stats =
    let
        parts =
            [ ( "知性", stats.intelligence )
            , ( "體格", stats.physique )
            , ( "魅力", stats.charm )
            ]
    in
    List.filterMap
        (\( label, value ) ->
            if value > 0 then
                Just (describeStat label value)

            else
                Nothing
        )
        parts


slotText : TimeSlot -> String
slotText slot =
    Engine.slotLabel slot


weatherText : Weather -> String
weatherText weather =
    Engine.weatherLabel weather


timeWindowHint : GameEvent -> Maybe String
timeWindowHint ev =
    case ev of
        ActiveGameEvent _ ->
            Nothing

        PassiveGameEvent p ->
            let
                dayPart =
                    case ( p.timeWindow.minDay, p.timeWindow.maxDay ) of
                        ( Nothing, Nothing ) ->
                            Nothing

                        ( Just minDay, Nothing ) ->
                            Just ("第 " ++ String.fromInt minDay ++ " 天起")

                        ( Nothing, Just maxDay ) ->
                            Just ("第 " ++ String.fromInt maxDay ++ " 天前")

                        ( Just minDay, Just maxDay ) ->
                            Just ("第 " ++ String.fromInt minDay ++ "~" ++ String.fromInt maxDay ++ " 天")

                slotPart =
                    if List.isEmpty p.timeWindow.allowedSlots then
                        Nothing

                    else
                        Just (p.timeWindow.allowedSlots |> List.map Engine.slotLabel |> String.join "／")

                weatherPart =
                    if List.isEmpty p.timeWindow.allowedWeathers then
                        Nothing

                    else
                        Just (p.timeWindow.allowedWeathers |> List.map Engine.weatherLabel |> String.join "／")

                parts =
                    List.filterMap identity [ dayPart, weatherPart, slotPart ]
            in
            if List.isEmpty parts then
                Nothing

            else
                Just (String.join "・" parts)


isWindowActiveNow : GameState -> TimeWindow -> Bool
isWindowActiveNow state tw =
    let
        dayOkMin =
            case tw.minDay of
                Nothing ->
                    True

                Just d ->
                    state.clock.day >= d

        dayOkMax =
            case tw.maxDay of
                Nothing ->
                    True

                Just d ->
                    state.clock.day <= d

        slotOk =
            List.isEmpty tw.allowedSlots || List.member state.clock.slot tw.allowedSlots

        weatherOk =
            List.isEmpty tw.allowedWeathers || List.member state.clock.weather tw.allowedWeathers
    in
    dayOkMin && dayOkMax && slotOk && weatherOk


conditionsForEvent : GameState -> GameEvent -> List ConditionVM
conditionsForEvent state ev =
    let
        pre =
            prereqsOf ev

        heroine =
            Dict.get (heroineIdOf ev) state.heroines

        trustCond =
            case ( heroine, pre.minTrust ) of
                ( Just h, Just minTrust ) ->
                    [ { description = "信任度 >= " ++ String.fromInt minTrust
                      , isMet = h.trust >= minTrust
                      }
                    ]

                _ ->
                    []

        statConds =
            [ ( "知性", pre.requiredStats.intelligence, state.player.stats.intelligence )
            , ( "體格", pre.requiredStats.physique, state.player.stats.physique )
            , ( "魅力", pre.requiredStats.charm, state.player.stats.charm )
            ]
                |> List.filterMap
                    (\( label, required, current ) ->
                        if required > 0 then
                            Just
                                { description = describeStat label required
                                , isMet = current >= required
                                }

                        else
                            Nothing
                    )

        intelConds =
            pre.requiredIntelIds
                |> List.map
                    (\id ->
                        let
                            intel =
                                Dict.get id state.intels

                            summary =
                                Maybe.withDefault id (Maybe.map .summary intel)

                            owned =
                                case heroine of
                                    Nothing ->
                                        False

                                    Just h ->
                                        Set.member id h.unlockedIntelIds
                        in
                        { description = "情報：" ++ summary
                        , isMet = owned
                        }
                    )

        itemConds =
            pre.requiredItems
                |> List.map
                    (\id ->
                        { description = "持有道具：" ++ itemName state id
                        , isMet = itemQuantity state id > 0
                        }
                    )

        flagConds =
            pre.requiredFlags
                |> List.map
                    (\flag ->
                        { description = "劇情旗標：" ++ flag
                        , isMet = Set.member flag state.player.flags
                        }
                    )

        eventConds =
            pre.eventIds
                |> List.map
                    (\id ->
                        let
                            target =
                                Dict.get id state.events

                            title =
                                Maybe.withDefault id (Maybe.map (baseOf >> .title >> Engine.resolveText state) target)

                            done =
                                Maybe.withDefault False (Maybe.map (\e -> statusOf e == Completed) target)
                        in
                        { description = "完成事件：" ++ title
                        , isMet = done
                        }
                    )

        actionCountConds =
            pre.requiredActionCounts
                |> List.map
                    (\r ->
                        let
                            locName =
                                Maybe.withDefault r.locationId
                                    (Maybe.map .name (Dict.get r.locationId state.locations))

                            actionName =
                                state.locations
                                    |> Dict.get r.locationId
                                    |> Maybe.map .availableActions
                                    |> Maybe.withDefault []
                                    |> List.filter (\a -> a.id == r.actionId)
                                    |> List.head
                                    |> Maybe.map .label
                                    |> Maybe.withDefault r.actionId

                            current =
                                Dict.get (actionCountKey r.locationId r.actionId) state.actionCounts
                                    |> Maybe.withDefault 0
                        in
                        { description =
                            "常駐行動：" ++ locName ++ "・" ++ actionName
                                ++ " 執行 > " ++ String.fromInt (r.minCount - 1)
                                ++ " 次（目前 " ++ String.fromInt current ++ "）"
                        , isMet = current >= r.minCount
                        }
                    )

        windowConds =
            case ev of
                PassiveGameEvent p ->
                    case timeWindowHint ev of
                        Nothing ->
                            []

                        Just hint ->
                            [ { description = "時間窗口：" ++ hint
                              , isMet = isWindowActiveNow state p.timeWindow
                              }
                            ]

                ActiveGameEvent _ ->
                    []
    in
    trustCond ++ statConds ++ intelConds ++ itemConds ++ flagConds ++ eventConds ++ actionCountConds ++ windowConds


-- IModelGetterV1 實作


getHudState : GameState -> HudViewModel
getHudState state =
    let
        clock =
            state.clock

        player =
            state.player
    in
    { day = clock.day
    , maxDay = clock.maxDay
    , slot = clock.slot
    , slotText = Engine.slotLabel clock.slot
    , isHoliday = clock.isHoliday
    , weather = clock.weather
    , weatherText = Engine.weatherLabel clock.weather
    , eveningRainChance = clock.eveningRainChance
    , stamina = player.stamina
    , maxStamina = player.maxStamina
    , money = player.money
    , stats = player.stats
    }


getMapLocations : GameState -> List LocationSummaryVM
getMapLocations state =
    state.locations
        |> Dict.values
        |> List.map
            (\location ->
                let
                    presentHeroines =
                        Engine.heroineAtLocation state location.id

                    count =
                        state.events
                            |> Dict.values
                            |> List.filter
                                (\ev ->
                                    Engine.isTriggerableAt state location.id ev
                                        && List.member (heroineIdOf ev) (List.map .id presentHeroines)
                                )
                            |> List.length
                in
                { locationId = location.id
                , name = location.name
                , presentHeroines =
                    List.map
                        (\h ->
                            { heroineId = h.id
                            , name = Engine.displayName state h
                            , unlocked = Engine.isHeroineUnlocked state h.id
                            }
                        )
                        presentHeroines
                , triggerableEventCount = count
                , hasShop = not (List.isEmpty location.shopItems)
                }
            )


actionVM : GameState -> MapAction -> ActionVM
actionVM state action =
    let
        enoughStamina =
            state.player.stamina >= max 0 (-action.staminaDelta)

        reason =
            if enoughStamina then
                Nothing

            else
                Just ("體力不足，需要 " ++ String.fromInt (-action.staminaDelta) ++ " 點")
    in
    { actionId = action.id
    , label = action.label
    , costTimeSlots = action.costTimeSlots
    , staminaDelta = action.staminaDelta
    , moneyDelta = action.moneyDelta
    , statRewards = action.statRewards
    , canExecute = enoughStamina
    , disableReason = reason
    }


shopItemVM : GameState -> ShopItem -> ShopItemVM
shopItemVM state item =
    let
        used =
            Maybe.withDefault 0 (Dict.get item.itemId state.dailySupplyUses)

        limitOk =
            case item.dailyUseLimit of
                Nothing ->
                    True

                Just limit ->
                    used < limit

        canBuy =
            state.player.money >= item.price
    in
    { itemId = item.itemId
    , name = item.name
    , price = item.price
    , category = item.category
    , categoryText = shopCategoryLabel item.category
    , description = item.description
    , dailyUseLimit = item.dailyUseLimit
    , dailyUsed = used
    , canBuy = canBuy
    , disableReason =
        if canBuy then
            Nothing

        else
            Just "金錢不足"
    }


getShopItems : GameState -> LocationId -> List ShopItemVM
getShopItems state locationId =
    case Dict.get locationId state.locations of
        Nothing ->
            []

        Just location ->
            List.map (shopItemVM state) location.shopItems


presentHeroineVM : GameState -> LocationId -> Heroine -> PresentHeroineVM
presentHeroineVM state locationId heroine =
    let
        triggerable =
            state.events
                |> Dict.values
                |> List.filter
                    (\ev ->
                        heroineIdOf ev == heroine.id
                            && Engine.isTriggerableAt state locationId ev
                    )
                |> List.map
                    (\ev ->
                        { eventId = eventIdOf ev
                        , eventType = eventTypeOf ev
                        , title = Engine.resolveText state (baseOf ev).title
                        , revokeWarnings =
                            Engine.pendingRevokes state ev
                                |> List.map (\t -> { eventId = eventIdOf t, title = Engine.resolveText state (baseOf t).title })
                        }
                    )
    in
    { heroineId = heroine.id
    , name = Engine.displayName state heroine
    , trust = heroine.trust
    , triggerableEvents = triggerable
    }


getLocationDetail : GameState -> LocationId -> LocationDetailVM
getLocationDetail state locationId =
    let
        location =
            Dict.get locationId state.locations

        name =
            Maybe.withDefault locationId (Maybe.map .name location)

        actions =
            Maybe.withDefault [] (Maybe.map .availableActions location)
                |> List.map (actionVM state)

        heroines =
            Engine.heroineAtLocation state locationId
                |> List.map (presentHeroineVM state locationId)
    in
    { locationId = locationId
    , locationName = name
    , actions = actions
    , presentHeroines = heroines
    , shopItems = getShopItems state locationId
    }


getFocusOverview : GameState -> FocusOverviewVM
getFocusOverview state =
    { maxSlots = state.focus.maxSlots
    , slots =
        List.map
            (\slot ->
                let
                    -- 未解鎖角色不顯示於傾心清單
                    visibleId =
                        slot.heroineId
                            |> Maybe.andThen
                                (\id ->
                                    if Engine.isHeroineUnlocked state id then
                                        Just id
                                    else
                                        Nothing
                                )
                in
                { slotIndex = slot.slotIndex
                , heroineId = visibleId
                , heroineName =
                    Maybe.andThen
                        (\id -> Maybe.map (Engine.displayName state) (Dict.get id state.heroines))
                        visibleId
                , cooldownRemaining = slot.cooldownRemaining
                , canSwitch = slot.cooldownRemaining == 0
                }
            )
            state.focus.slots
    }


getHeroineFocusList : GameState -> HeroineId -> HeroineFocusDetailVM
getHeroineFocusList state heroineId =
    let
        heroine =
            Dict.get heroineId state.heroines

        name =
            Maybe.withDefault heroineId (Maybe.map (Engine.displayName state) heroine)

        trust =
            Maybe.withDefault 0 (Maybe.map .trust heroine)

        hasNeg =
            Engine.hasNegativeFlag state heroineId

        potential =
            state.events
                |> Dict.values
                |> List.filter (heroineIdOf >> (==) heroineId)
                |> List.filter
                    (\ev ->
                        let
                            base =
                                baseOf ev
                        in
                        not (base.hideUntilFlagMet && not hasNeg)
                    )
                |> List.map
                    (\ev ->
                        let
                            base =
                                baseOf ev
                        in
                        { eventId = base.id
                        , eventType = base.eventType
                        , displayTitle =
                            Engine.resolveText state
                                (if base.status == Locked then
                                    base.hintTitle

                                 else
                                    base.title
                                )
                        , status = base.status
                        , timeWindowHint = timeWindowHint ev
                        , conditions = conditionsForEvent state ev
                        }
                    )
    in
    { heroineId = heroineId
    , heroineName = name
    , trust = trust
    , potentialEvents = potential
    }


toHeroineProfileVM : GameState -> Heroine -> HeroineProfileVM
toHeroineProfileVM state heroine =
    let
        statusIs id targetStatus =
            case Dict.get id state.events of
                Nothing ->
                    False

                Just ev ->
                    statusOf ev == targetStatus

        unlocked =
            heroine.unlockedIntelIds
                |> Set.toList
                |> List.filterMap
                    (\id ->
                        Dict.get id state.intels
                            |> Maybe.map
                                (\intel ->
                                    { id = intel.id
                                    , categoryText = intelCategoryLabel intel.category
                                    , summary = intel.summary
                                    }
                                )
                    )
    in
    { heroineId = heroine.id
    , name = Engine.displayName state heroine
    , bio = heroine.bio
    , trust = heroine.trust
    , unlockedIntel = unlocked
    , icebreakerDone = statusIs heroine.icebreakerEventId Completed
    , finalDone = statusIs heroine.finalRelationshipEventId Completed
    , unresolvedNegativeFlag = Engine.hasNegativeFlag state heroine.id
    , currentLocation = currentLocationOf state heroine.id
    }


{-| 角色當下所在的地點（依排程判定）；不在任何地點時為 Nothing。
-}
currentLocationOf : GameState -> HeroineId -> Maybe LocationRefVM
currentLocationOf state heroineId =
    state.locations
        |> Dict.values
        |> List.filter
            (\location ->
                Engine.heroineAtLocation state location.id
                    |> List.any (\h -> h.id == heroineId)
            )
        |> List.head
        |> Maybe.map (\location -> { locationId = location.id, name = location.name })


getHeroineProfiles : GameState -> List HeroineProfileVM
getHeroineProfiles state =
    state.heroines
        |> Dict.values
        |> List.filter (\h -> Engine.isHeroineUnlocked state h.id)
        |> List.map (toHeroineProfileVM state)


getInventory : GameState -> List InventoryItemVM
getInventory state =
    state.player.inventory
        |> Dict.toList
        |> List.filterMap
            (\( itemId, quantity ) ->
                if quantity <= 0 then
                    Nothing

                else
                    let
                        mItem =
                            state.locations
                                |> Dict.values
                                |> List.concatMap (\l -> l.shopItems)
                                |> List.filter (\i -> i.itemId == itemId)
                                |> List.head

                        name =
                            Maybe.withDefault itemId (Dict.get itemId state.itemNames)

                        description =
                            Maybe.withDefault "" (Maybe.map .description mItem)

                        isSupply =
                            Maybe.withDefault False (Maybe.map (\i -> i.staminaRestore /= Nothing) mItem)

                        used =
                            Maybe.withDefault 0 (Dict.get itemId state.dailySupplyUses)
                    in
                    case ( mItem, Maybe.andThen .staminaRestore mItem ) of
                        ( Just item, Just restore ) ->
                            let
                                limitOk =
                                    case item.dailyUseLimit of
                                        Nothing ->
                                            True

                                        Just limit ->
                                            used < limit

                                canUse =
                                    limitOk && state.player.stamina < state.player.maxStamina

                                reason =
                                    if not limitOk then
                                        Just "今日已達上限"

                                    else if state.player.stamina >= state.player.maxStamina then
                                        Just "體力已滿"

                                    else
                                        Nothing
                            in
                            Just
                                { itemId = itemId
                                , name = name
                                , quantity = quantity
                                , description = description ++ "（使用回復 " ++ String.fromInt restore ++ " 體力）"
                                , isSupply = isSupply
                                , canUse = canUse
                                , disableReason = reason
                                }

                        _ ->
                            Just
                                { itemId = itemId
                                , name = name
                                , quantity = quantity
                                , description = description
                                , isSupply = isSupply
                                , canUse = False
                                , disableReason = Nothing
                                }
            )


getCurrentDialogueState : GameState -> Maybe DialogueViewModel
getCurrentDialogueState state =
    case state.activeDialogue of
        Nothing ->
            Nothing

        Just session ->
            case Dict.get session.eventId state.events of
                Nothing ->
                    Nothing

                Just ev ->
                    let
                        base =
                            baseOf ev
                    in
                    case Engine.findNode ev session.currentNodeId of
                        Just (LineNode lineNode) ->
                            let
                                speakerName =
                                    case lineNode.speaker of
                                        Narrator ->
                                            "旁白"

                                        PlayerSpeaker ->
                                            "你"

                                        InnerThought ->
                                            "我・心聲"

                                        HeroineSpeaker id ->
                                            Maybe.withDefault id
                                                (Maybe.map (Engine.displayName state) (Dict.get id state.heroines))
                            in
                            Just
                                { eventId = base.id
                                , eventTitle = Engine.resolveText state base.title
                                , nodeType = LineNodeVM
                                , speakerName = Just speakerName
                                , expression = lineNode.expression
                                , sfx = lineNode.sfx
                                , text = Just (Engine.resolveText state lineNode.text)
                                , choices = []
                                }

                        Just (ChoiceNode choiceNode) ->
                            Just
                                { eventId = base.id
                                , eventTitle = Engine.resolveText state base.title
                                , nodeType = ChoiceNodeVM
                                , speakerName = Nothing
                                , expression = Nothing
                                , sfx = Nothing
                                , text = Nothing
                                , choices =
                                    List.indexedMap
                                        (\index option ->
                                            { choiceIndex = index
                                            , label = Engine.resolveText state option.label
                                            , isSelectable = Engine.canExecuteChoiceCondition state option.condition
                                            , lockReason = Engine.choiceLockReason state option.condition
                                            }
                                        )
                                        choiceNode.choices
                                }

                        _ ->
                            Nothing


getLastEventSettlement : GameState -> Maybe EventSettlementVM
getLastEventSettlement state =
    Maybe.map
        (\s ->
            { eventTitle = s.eventTitle
            , trustDelta = s.trustDelta
            , staminaDelta = s.staminaDelta
            , consumedItems = List.map (itemName state) s.consumedItems
            , unlockedIntelSummaries = s.unlockedIntelSummaries
            , revokedEventTitles = s.revokedEventTitles
            }
        )
        state.lastSettlement


getEndingResult : GameState -> Maybe EndingResultVM
getEndingResult state =
    let
        profileById id =
            Dict.get id state.heroines
                |> Maybe.map (toHeroineProfileVM state)
    in
    Maybe.map
        (\ending ->
            case ending of
                Romance id ->
                    case profileById id of
                        Just profile ->
                            RomanceVM profile

                        Nothing ->
                            SoloPlainVM

                FinalChoice ids ->
                    FinalChoiceVM (List.filterMap profileById ids)

                ShurabaSpecial ids ->
                    ShurabaSpecialVM (List.filterMap profileById ids)

                FriendBittersweet id ->
                    case profileById id of
                        Just profile ->
                            FriendBittersweetVM profile

                        Nothing ->
                            SoloPlainVM

                SoloGrowth mStat ->
                    SoloGrowthVM (Maybe.map Engine.statLabel mStat)

                SoloPlain ->
                    SoloPlainVM
        )
        state.endingResult
