module Domain.JsonCodec exposing
    ( GameData
    , decodeGameData
    , encodeGameData
    , encodeGameState
    , decodeGameState
    )

import Dict exposing (Dict)
import Domain.Types exposing (..)
import Json.Decode as Decode exposing (Decoder)
import Json.Encode as Encode
import Set exposing (Set)


-- elm/json 1.1.3 未提供的輔助函式


encodeMaybe : (a -> Encode.Value) -> Maybe a -> Encode.Value
encodeMaybe encoder m =
    case m of
        Just v ->
            encoder v

        Nothing ->
            Encode.null


andMap : Decoder a -> Decoder (a -> b) -> Decoder b
andMap dec funcDec =
    Decode.map2 (\f x -> f x) funcDec dec


map9 :
    (a -> b -> c -> d -> e -> f -> g -> h -> i -> r)
    -> Decoder a
    -> Decoder b
    -> Decoder c
    -> Decoder d
    -> Decoder e
    -> Decoder f
    -> Decoder g
    -> Decoder h
    -> Decoder i
    -> Decoder r
map9 f da db dc dd de df dg dh di =
    Decode.succeed f
        |> andMap da
        |> andMap db
        |> andMap dc
        |> andMap dd
        |> andMap de
        |> andMap df
        |> andMap dg
        |> andMap dh
        |> andMap di


map10 :
    (a -> b -> c -> d -> e -> f -> g -> h -> i -> j -> r)
    -> Decoder a
    -> Decoder b
    -> Decoder c
    -> Decoder d
    -> Decoder e
    -> Decoder f
    -> Decoder g
    -> Decoder h
    -> Decoder i
    -> Decoder j
    -> Decoder r
map10 f da db dc dd de df dg dh di dj =
    Decode.succeed f
        |> andMap da
        |> andMap db
        |> andMap dc
        |> andMap dd
        |> andMap de
        |> andMap df
        |> andMap dg
        |> andMap dh
        |> andMap di
        |> andMap dj


-- JSON 資料根：對應原本 Domain.Data 中的全部靜態資料


type alias GameData =
    { clock : GameClock
    , player : Player
    , focus : FocusSystem
    , heroines : List Heroine
    , intels : List Intel
    , locations : List Location
    , events : List GameEvent
    , itemNames : Dict ItemId String
    , currentLocationId : LocationId
    , rngSeed : Int
    }


-- 列舉（無參數 union）


encodeTimeSlot : TimeSlot -> Encode.Value
encodeTimeSlot s =
    case s of
        Morning ->
            Encode.string "Morning"

        Afternoon ->
            Encode.string "Afternoon"

        Evening ->
            Encode.string "Evening"

        Night ->
            Encode.string "Night"


decodeTimeSlot : Decoder TimeSlot
decodeTimeSlot =
    Decode.string
        |> Decode.andThen
            (\s ->
                case s of
                    "Morning" ->
                        Decode.succeed Morning

                    "Afternoon" ->
                        Decode.succeed Afternoon

                    "Evening" ->
                        Decode.succeed Evening

                    "Night" ->
                        Decode.succeed Night

                    _ ->
                        Decode.fail ("Unknown TimeSlot: " ++ s)
            )


encodeWeather : Weather -> Encode.Value
encodeWeather w =
    case w of
        Sunny ->
            Encode.string "Sunny"

        Cloudy ->
            Encode.string "Cloudy"

        Rainy ->
            Encode.string "Rainy"


decodeWeather : Decoder Weather
decodeWeather =
    Decode.string
        |> Decode.andThen
            (\s ->
                case s of
                    "Sunny" ->
                        Decode.succeed Sunny

                    "Cloudy" ->
                        Decode.succeed Cloudy

                    "Rainy" ->
                        Decode.succeed Rainy

                    _ ->
                        Decode.fail ("Unknown Weather: " ++ s)
            )


encodeIntelCategory : IntelCategory -> Encode.Value
encodeIntelCategory c =
    case c of
        ScheduleIntel ->
            Encode.string "ScheduleIntel"

        PreferenceIntel ->
            Encode.string "PreferenceIntel"

        SecretIntel ->
            Encode.string "SecretIntel"

        NameIntel ->
            Encode.string "NameIntel"

        AliasIntel ->
            Encode.string "AliasIntel"


decodeIntelCategory : Decoder IntelCategory
decodeIntelCategory =
    Decode.string
        |> Decode.andThen
            (\s ->
                case s of
                    "ScheduleIntel" ->
                        Decode.succeed ScheduleIntel

                    "PreferenceIntel" ->
                        Decode.succeed PreferenceIntel

                    "SecretIntel" ->
                        Decode.succeed SecretIntel

                    "NameIntel" ->
                        Decode.succeed NameIntel

                    "AliasIntel" ->
                        Decode.succeed AliasIntel

                    _ ->
                        Decode.fail ("Unknown IntelCategory: " ++ s)
            )


encodeShopCategory : ShopCategory -> Encode.Value
encodeShopCategory c =
    case c of
        EventKey ->
            Encode.string "EventKey"

        StaminaSupply ->
            Encode.string "StaminaSupply"

        ApologyGift ->
            Encode.string "ApologyGift"

        EfficiencyGear ->
            Encode.string "EfficiencyGear"

        IntelGuide ->
            Encode.string "IntelGuide"


decodeShopCategory : Decoder ShopCategory
decodeShopCategory =
    Decode.string
        |> Decode.andThen
            (\s ->
                case s of
                    "EventKey" ->
                        Decode.succeed EventKey

                    "StaminaSupply" ->
                        Decode.succeed StaminaSupply

                    "ApologyGift" ->
                        Decode.succeed ApologyGift

                    "EfficiencyGear" ->
                        Decode.succeed EfficiencyGear

                    "IntelGuide" ->
                        Decode.succeed IntelGuide

                    _ ->
                        Decode.fail ("Unknown ShopCategory: " ++ s)
            )


encodeEventStatus : EventStatus -> Encode.Value
encodeEventStatus s =
    case s of
        Locked ->
            Encode.string "Locked"

        Available ->
            Encode.string "Available"

        Completed ->
            Encode.string "Completed"

        Expired ->
            Encode.string "Expired"

        Revoked ->
            Encode.string "Revoked"


decodeEventStatus : Decoder EventStatus
decodeEventStatus =
    Decode.string
        |> Decode.andThen
            (\s ->
                case s of
                    "Locked" ->
                        Decode.succeed Locked

                    "Available" ->
                        Decode.succeed Available

                    "Completed" ->
                        Decode.succeed Completed

                    "Expired" ->
                        Decode.succeed Expired

                    "Revoked" ->
                        Decode.succeed Revoked

                    _ ->
                        Decode.fail ("Unknown EventStatus: " ++ s)
            )


encodeEventType : EventType -> Encode.Value
encodeEventType t =
    case t of
        Passive ->
            Encode.string "Passive"

        Active ->
            Encode.string "Active"


decodeEventType : Decoder EventType
decodeEventType =
    Decode.string
        |> Decode.andThen
            (\s ->
                case s of
                    "Passive" ->
                        Decode.succeed Passive

                    "Active" ->
                        Decode.succeed Active

                    _ ->
                        Decode.fail ("Unknown EventType: " ++ s)
            )


-- 基本 record


encodeStats : PlayerStats -> Encode.Value
encodeStats s =
    Encode.object
        [ ( "intelligence", Encode.int s.intelligence )
        , ( "physique", Encode.int s.physique )
        , ( "charm", Encode.int s.charm )
        ]


decodeStats : Decoder PlayerStats
decodeStats =
    Decode.map3 PlayerStats
        (Decode.field "intelligence" Decode.int)
        (Decode.field "physique" Decode.int)
        (Decode.field "charm" Decode.int)


encodeClock : GameClock -> Encode.Value
encodeClock c =
    Encode.object
        [ ( "day", Encode.int c.day )
        , ( "maxDay", Encode.int c.maxDay )
        , ( "slot", encodeTimeSlot c.slot )
        , ( "isHoliday", Encode.bool c.isHoliday )
        , ( "weather", encodeWeather c.weather )
        , ( "eveningRainChance", Encode.int c.eveningRainChance )
        ]


decodeClock : Decoder GameClock
decodeClock =
    Decode.map6 GameClock
        (Decode.field "day" Decode.int)
        (Decode.field "maxDay" Decode.int)
        (Decode.field "slot" decodeTimeSlot)
        (Decode.field "isHoliday" Decode.bool)
        (Decode.field "weather" decodeWeather)
        (Decode.field "eveningRainChance" Decode.int)


encodePlayer : Player -> Encode.Value
encodePlayer p =
    Encode.object
        [ ( "stamina", Encode.int p.stamina )
        , ( "maxStamina", Encode.int p.maxStamina )
        , ( "money", Encode.int p.money )
        , ( "stats", encodeStats p.stats )
        , ( "inventory", Encode.dict identity Encode.int p.inventory )
        , ( "flags", Encode.list Encode.string (Set.toList p.flags) )
        ]


decodePlayer : Decoder Player
decodePlayer =
    Decode.map6 Player
        (Decode.field "stamina" Decode.int)
        (Decode.field "maxStamina" Decode.int)
        (Decode.field "money" Decode.int)
        (Decode.field "stats" decodeStats)
        (Decode.field "inventory" (Decode.dict Decode.int))
        (Decode.field "flags" (Decode.list Decode.string |> Decode.map Set.fromList))


encodeFocusSlot : FocusSlot -> Encode.Value
encodeFocusSlot f =
    Encode.object
        [ ( "slotIndex", Encode.int f.slotIndex )
        , ( "heroineId", encodeMaybe Encode.string f.heroineId )
        , ( "cooldownRemaining", Encode.int f.cooldownRemaining )
        ]


decodeFocusSlot : Decoder FocusSlot
decodeFocusSlot =
    Decode.map3 FocusSlot
        (Decode.field "slotIndex" Decode.int)
        (Decode.field "heroineId" (Decode.maybe Decode.string))
        (Decode.field "cooldownRemaining" Decode.int)


encodeFocus : FocusSystem -> Encode.Value
encodeFocus f =
    Encode.object
        [ ( "maxSlots", Encode.int f.maxSlots )
        , ( "slots", Encode.list encodeFocusSlot f.slots )
        ]


decodeFocus : Decoder FocusSystem
decodeFocus =
    Decode.map2 FocusSystem
        (Decode.field "maxSlots" Decode.int)
        (Decode.field "slots" (Decode.list decodeFocusSlot))


encodeScheduleRule : ScheduleRule -> Encode.Value
encodeScheduleRule r =
    Encode.object
        [ ( "isHoliday", Encode.bool r.isHoliday )
        , ( "slot", encodeTimeSlot r.slot )
        , ( "allowedWeathers", Encode.list encodeWeather r.allowedWeathers )
        , ( "locationId", Encode.string r.locationId )
        ]


decodeScheduleRule : Decoder ScheduleRule
decodeScheduleRule =
    Decode.map4 ScheduleRule
        (Decode.field "isHoliday" Decode.bool)
        (Decode.field "slot" decodeTimeSlot)
        (Decode.field "allowedWeathers" (Decode.list decodeWeather))
        (Decode.field "locationId" Decode.string)


encodeHeroine : Heroine -> Encode.Value
encodeHeroine h =
    Encode.object
        [ ( "id", Encode.string h.id )
        , ( "name", Encode.string h.name )
        , ( "alias", Encode.string h.alias )
        , ( "nameIntelId", encodeMaybe Encode.string h.nameIntelId )
        , ( "aliasIntelId", encodeMaybe Encode.string h.aliasIntelId )
        , ( "bio", Encode.string h.bio )
        , ( "trust", Encode.int h.trust )
        , ( "unlockedIntelIds", Encode.list Encode.string (Set.toList h.unlockedIntelIds) )
        , ( "schedule", Encode.list encodeScheduleRule h.schedule )
        , ( "icebreakerEventId", Encode.string h.icebreakerEventId )
        , ( "finalRelationshipEventId", Encode.string h.finalRelationshipEventId )
        , ( "negativeFlagIds", Encode.list Encode.string h.negativeFlagIds )
        ]


decodeHeroine : Decoder Heroine
decodeHeroine =
    Decode.succeed Heroine
        |> andMap (Decode.field "id" Decode.string)
        |> andMap (Decode.field "name" Decode.string)
        |> andMap (Decode.maybe (Decode.field "alias" Decode.string) |> Decode.map (Maybe.withDefault ""))
        |> andMap (Decode.maybe (Decode.field "nameIntelId" Decode.string))
        |> andMap (Decode.maybe (Decode.field "aliasIntelId" Decode.string))
        |> andMap (Decode.field "bio" Decode.string)
        |> andMap (Decode.field "trust" Decode.int)
        |> andMap (Decode.field "unlockedIntelIds" (Decode.list Decode.string |> Decode.map Set.fromList))
        |> andMap (Decode.field "schedule" (Decode.list decodeScheduleRule))
        |> andMap (Decode.field "icebreakerEventId" Decode.string)
        |> andMap (Decode.field "finalRelationshipEventId" Decode.string)
        |> andMap (Decode.field "negativeFlagIds" (Decode.list Decode.string))


encodeIntel : Intel -> Encode.Value
encodeIntel i =
    Encode.object
        [ ( "id", Encode.string i.id )
        , ( "heroineId", Encode.string i.heroineId )
        , ( "category", encodeIntelCategory i.category )
        , ( "summary", Encode.string i.summary )
        ]


decodeIntel : Decoder Intel
decodeIntel =
    Decode.map4 Intel
        (Decode.field "id" Decode.string)
        (Decode.field "heroineId" Decode.string)
        (Decode.field "category" decodeIntelCategory)
        (Decode.field "summary" Decode.string)


encodeMapAction : MapAction -> Encode.Value
encodeMapAction a =
    Encode.object
        [ ( "id", Encode.string a.id )
        , ( "label", Encode.string a.label )
        , ( "costTimeSlots", Encode.int a.costTimeSlots )
        , ( "staminaDelta", Encode.int a.staminaDelta )
        , ( "moneyDelta", Encode.int a.moneyDelta )
        , ( "statRewards", encodeStats a.statRewards )
        , ( "grantIntelIds", Encode.list Encode.string a.grantIntelIds )
        ]


decodeMapAction : Decoder MapAction
decodeMapAction =
    Decode.map7 MapAction
        (Decode.field "id" Decode.string)
        (Decode.field "label" Decode.string)
        (Decode.field "costTimeSlots" Decode.int)
        (Decode.field "staminaDelta" Decode.int)
        (Decode.field "moneyDelta" Decode.int)
        (Decode.field "statRewards" decodeStats)
        (Decode.field "grantIntelIds" (Decode.list Decode.string))


encodeShopItem : ShopItem -> Encode.Value
encodeShopItem i =
    Encode.object
        [ ( "itemId", Encode.string i.itemId )
        , ( "name", Encode.string i.name )
        , ( "price", Encode.int i.price )
        , ( "category", encodeShopCategory i.category )
        , ( "staminaRestore", encodeMaybe Encode.int i.staminaRestore )
        , ( "dailyUseLimit", encodeMaybe Encode.int i.dailyUseLimit )
        , ( "description", Encode.string i.description )
        ]


decodeShopItem : Decoder ShopItem
decodeShopItem =
    Decode.map7 ShopItem
        (Decode.field "itemId" Decode.string)
        (Decode.field "name" Decode.string)
        (Decode.field "price" Decode.int)
        (Decode.field "category" decodeShopCategory)
        (Decode.field "staminaRestore" (Decode.maybe Decode.int))
        (Decode.field "dailyUseLimit" (Decode.maybe Decode.int))
        (Decode.field "description" Decode.string)


encodeLocation : Location -> Encode.Value
encodeLocation l =
    Encode.object
        [ ( "id", Encode.string l.id )
        , ( "name", Encode.string l.name )
        , ( "availableActions", Encode.list encodeMapAction l.availableActions )
        , ( "shopItems", Encode.list encodeShopItem l.shopItems )
        ]


decodeLocation : Decoder Location
decodeLocation =
    Decode.map4 Location
        (Decode.field "id" Decode.string)
        (Decode.field "name" Decode.string)
        (Decode.field "availableActions" (Decode.list decodeMapAction))
        (Decode.field "shopItems" (Decode.list decodeShopItem))


encodeTimeWindow : TimeWindow -> Encode.Value
encodeTimeWindow t =
    Encode.object
        [ ( "minDay", encodeMaybe Encode.int t.minDay )
        , ( "maxDay", encodeMaybe Encode.int t.maxDay )
        , ( "allowedSlots", Encode.list encodeTimeSlot t.allowedSlots )
        , ( "allowedWeathers", Encode.list encodeWeather t.allowedWeathers )
        ]


decodeTimeWindow : Decoder TimeWindow
decodeTimeWindow =
    Decode.map4 TimeWindow
        (Decode.field "minDay" (Decode.maybe Decode.int))
        (Decode.field "maxDay" (Decode.maybe Decode.int))
        (Decode.field "allowedSlots" (Decode.list decodeTimeSlot))
        (Decode.field "allowedWeathers" (Decode.list decodeWeather))


encodeActionCountRequirement : ActionCountRequirement -> Encode.Value
encodeActionCountRequirement r =
    Encode.object
        [ ( "locationId", Encode.string r.locationId )
        , ( "actionId", Encode.string r.actionId )
        , ( "minCount", Encode.int r.minCount )
        ]


decodeActionCountRequirement : Decoder ActionCountRequirement
decodeActionCountRequirement =
    Decode.map3 ActionCountRequirement
        (Decode.field "locationId" Decode.string)
        (Decode.field "actionId" Decode.string)
        (Decode.field "minCount" Decode.int)


encodePrerequisites : Prerequisites -> Encode.Value
encodePrerequisites p =
    Encode.object
        [ ( "minTrust", encodeMaybe Encode.int p.minTrust )
        , ( "requiredIntelIds", Encode.list Encode.string p.requiredIntelIds )
        , ( "requiredStats", encodeStats p.requiredStats )
        , ( "requiredItems", Encode.list Encode.string p.requiredItems )
        , ( "requiredFlags", Encode.list Encode.string p.requiredFlags )
        , ( "eventIds", Encode.list Encode.string p.eventIds )
        , ( "requiredActionCounts", Encode.list encodeActionCountRequirement p.requiredActionCounts )
        ]


decodePrerequisites : Decoder Prerequisites
decodePrerequisites =
    Decode.map7 Prerequisites
        (Decode.field "minTrust" (Decode.maybe Decode.int))
        (Decode.field "requiredIntelIds" (Decode.list Decode.string))
        (Decode.field "requiredStats" decodeStats)
        (Decode.field "requiredItems" (Decode.list Decode.string))
        (Decode.field "requiredFlags" (Decode.list Decode.string))
        (Decode.field "eventIds" (Decode.list Decode.string))
        (Decode.maybe (Decode.field "requiredActionCounts" (Decode.list decodeActionCountRequirement))
            |> Decode.map (Maybe.withDefault [])
        )


encodeEventBase : EventBase -> Encode.Value
encodeEventBase b =
    Encode.object
        [ ( "id", Encode.string b.id )
        , ( "heroineId", Encode.string b.heroineId )
        , ( "eventType", encodeEventType b.eventType )
        , ( "title", Encode.string b.title )
        , ( "hintTitle", Encode.string b.hintTitle )
        , ( "status", encodeEventStatus b.status )
        , ( "hideUntilFlagMet", Encode.bool b.hideUntilFlagMet )
        , ( "scriptNodes", Encode.list encodeDialogueNode b.scriptNodes )
        , ( "entryNodeId", Encode.string b.entryNodeId )
        ]


decodeEventBase : Decoder EventBase
decodeEventBase =
    map9 EventBase
        (Decode.field "id" Decode.string)
        (Decode.field "heroineId" Decode.string)
        (Decode.field "eventType" decodeEventType)
        (Decode.field "title" Decode.string)
        (Decode.field "hintTitle" Decode.string)
        (Decode.field "status" decodeEventStatus)
        (Decode.field "hideUntilFlagMet" Decode.bool)
        (Decode.field "scriptNodes" (Decode.list decodeDialogueNode))
        (Decode.field "entryNodeId" Decode.string)


-- 帶 tag 的 union


encodeSpeaker : Speaker -> Encode.Value
encodeSpeaker sp =
    case sp of
        Narrator ->
            Encode.object [ ( "tag", Encode.string "Narrator" ) ]

        PlayerSpeaker ->
            Encode.object [ ( "tag", Encode.string "PlayerSpeaker" ) ]

        InnerThought ->
            Encode.object [ ( "tag", Encode.string "InnerThought" ) ]

        HeroineSpeaker hid ->
            Encode.object
                [ ( "tag", Encode.string "HeroineSpeaker" )
                , ( "id", Encode.string hid )
                ]


decodeSpeaker : Decoder Speaker
decodeSpeaker =
    Decode.field "tag" Decode.string
        |> Decode.andThen
            (\tag ->
                case tag of
                    "Narrator" ->
                        Decode.succeed Narrator

                    "PlayerSpeaker" ->
                        Decode.succeed PlayerSpeaker

                    "InnerThought" ->
                        Decode.succeed InnerThought

                    "HeroineSpeaker" ->
                        Decode.map HeroineSpeaker (Decode.field "id" Decode.string)

                    _ ->
                        Decode.fail ("Unknown Speaker: " ++ tag)
            )


encodeEffects : NodeEffects -> Encode.Value
encodeEffects e =
    Encode.object
        [ ( "trustDelta", Encode.int e.trustDelta )
        , ( "staminaDelta", Encode.int e.staminaDelta )
        , ( "consumeItems", Encode.list Encode.string e.consumeItems )
        , ( "grantIntelIds", Encode.list Encode.string e.grantIntelIds )
        , ( "grantFlags", Encode.list Encode.string e.grantFlags )
        , ( "clearFlags", Encode.list Encode.string e.clearFlags )
        , ( "statRewards", encodeStats e.statRewards )
        ]


decodeEffects : Decoder NodeEffects
decodeEffects =
    Decode.map7 NodeEffects
        (Decode.field "trustDelta" Decode.int)
        (Decode.field "staminaDelta" Decode.int)
        (Decode.field "consumeItems" (Decode.list Decode.string))
        (Decode.field "grantIntelIds" (Decode.list Decode.string))
        (Decode.field "grantFlags" (Decode.list Decode.string))
        (Decode.field "clearFlags" (Decode.list Decode.string))
        (Decode.field "statRewards" decodeStats)


encodeChoiceCondition : ChoiceCondition -> Encode.Value
encodeChoiceCondition c =
    Encode.object
        [ ( "requiredItem", encodeMaybe Encode.string c.requiredItem )
        , ( "minStat", encodeMaybe encodeStats c.minStat )
        ]


decodeChoiceCondition : Decoder ChoiceCondition
decodeChoiceCondition =
    Decode.map2 ChoiceCondition
        (Decode.field "requiredItem" (Decode.maybe Decode.string))
        (Decode.field "minStat" (Decode.maybe decodeStats))


encodeChoiceOption : ChoiceOption -> Encode.Value
encodeChoiceOption o =
    Encode.object
        [ ( "label", Encode.string o.label )
        , ( "condition", encodeMaybe encodeChoiceCondition o.condition )
        , ( "effects", encodeMaybe encodeEffects o.effects )
        , ( "targetNodeId", encodeMaybe Encode.string o.targetNodeId )
        ]


decodeChoiceOption : Decoder ChoiceOption
decodeChoiceOption =
    Decode.map4 ChoiceOption
        (Decode.field "label" Decode.string)
        (Decode.field "condition" (Decode.maybe decodeChoiceCondition))
        (Decode.field "effects" (Decode.maybe decodeEffects))
        (Decode.field "targetNodeId" (Decode.maybe Decode.string))


encodeDialogueNode : DialogueNode -> Encode.Value
encodeDialogueNode node =
    case node of
        LineNode r ->
            Encode.object
                [ ( "tag", Encode.string "LineNode" )
                , ( "id", Encode.string r.id )
                , ( "speaker", encodeSpeaker r.speaker )
                , ( "expression", encodeMaybe Encode.string r.expression )
                , ( "sfx", encodeMaybe Encode.string r.sfx )
                , ( "text", Encode.string r.text )
                , ( "effects", encodeMaybe encodeEffects r.effects )
                , ( "nextNodeId", encodeMaybe Encode.string r.nextNodeId )
                ]

        ChoiceNode r ->
            Encode.object
                [ ( "tag", Encode.string "ChoiceNode" )
                , ( "id", Encode.string r.id )
                , ( "choices", Encode.list encodeChoiceOption r.choices )
                ]

        BranchNode r ->
            Encode.object
                [ ( "tag", Encode.string "BranchNode" )
                , ( "id", Encode.string r.id )
                , ( "requiredFlags", Encode.list Encode.string r.requiredFlags )
                , ( "minTrust", encodeMaybe Encode.int r.minTrust )
                , ( "trueNodeId", Encode.string r.trueNodeId )
                , ( "falseNodeId", Encode.string r.falseNodeId )
                ]


decodeDialogueNode : Decoder DialogueNode
decodeDialogueNode =
    Decode.field "tag" Decode.string
        |> Decode.andThen
            (\tag ->
                case tag of
                    "LineNode" ->
                        Decode.map7
                            (\id speaker expression sfx text effects nextNodeId ->
                                LineNode
                                    { id = id
                                    , speaker = speaker
                                    , expression = expression
                                    , sfx = sfx
                                    , text = text
                                    , effects = effects
                                    , nextNodeId = nextNodeId
                                    }
                            )
                            (Decode.field "id" Decode.string)
                            (Decode.field "speaker" decodeSpeaker)
                            (Decode.field "expression" (Decode.maybe Decode.string))
                            (Decode.field "sfx" (Decode.maybe Decode.string))
                            (Decode.field "text" Decode.string)
                            (Decode.field "effects" (Decode.maybe decodeEffects))
                            (Decode.field "nextNodeId" (Decode.maybe Decode.string))

                    "ChoiceNode" ->
                        Decode.map2
                            (\id choices -> ChoiceNode { id = id, choices = choices })
                            (Decode.field "id" Decode.string)
                            (Decode.field "choices" (Decode.list decodeChoiceOption))

                    "BranchNode" ->
                        Decode.map5
                            (\id requiredFlags minTrust trueNodeId falseNodeId ->
                                BranchNode
                                    { id = id
                                    , requiredFlags = requiredFlags
                                    , minTrust = minTrust
                                    , trueNodeId = trueNodeId
                                    , falseNodeId = falseNodeId
                                    }
                            )
                            (Decode.field "id" Decode.string)
                            (Decode.field "requiredFlags" (Decode.list Decode.string))
                            (Decode.field "minTrust" (Decode.maybe Decode.int))
                            (Decode.field "trueNodeId" Decode.string)
                            (Decode.field "falseNodeId" Decode.string)

                    _ ->
                        Decode.fail ("Unknown DialogueNode: " ++ tag)
            )


encodeGameEvent : GameEvent -> Encode.Value
encodeGameEvent ev =
    case ev of
        PassiveGameEvent p ->
            Encode.object
                [ ( "tag", Encode.string "PassiveGameEvent" )
                , ( "base", encodeEventBase p.base )
                , ( "locationId", Encode.string p.locationId )
                , ( "timeWindow", encodeTimeWindow p.timeWindow )
                , ( "prerequisites", encodePrerequisites p.prerequisites )
                , ( "revokesActiveEventIds", Encode.list Encode.string p.revokesActiveEventIds )
                ]

        ActiveGameEvent a ->
            Encode.object
                [ ( "tag", Encode.string "ActiveGameEvent" )
                , ( "base", encodeEventBase a.base )
                , ( "prerequisites", encodePrerequisites a.prerequisites )
                ]


decodeGameEvent : Decoder GameEvent
decodeGameEvent =
    Decode.field "tag" Decode.string
        |> Decode.andThen
            (\tag ->
                case tag of
                    "PassiveGameEvent" ->
                        Decode.map5
                            (\base locationId timeWindow prerequisites revokesActiveEventIds ->
                                PassiveGameEvent
                                    { base = base
                                    , locationId = locationId
                                    , timeWindow = timeWindow
                                    , prerequisites = prerequisites
                                    , revokesActiveEventIds = revokesActiveEventIds
                                    }
                            )
                            (Decode.field "base" decodeEventBase)
                            (Decode.field "locationId" Decode.string)
                            (Decode.field "timeWindow" decodeTimeWindow)
                            (Decode.field "prerequisites" decodePrerequisites)
                            (Decode.field "revokesActiveEventIds" (Decode.list Decode.string))

                    "ActiveGameEvent" ->
                        Decode.map2
                            (\base prerequisites -> ActiveGameEvent { base = base, prerequisites = prerequisites })
                            (Decode.field "base" decodeEventBase)
                            (Decode.field "prerequisites" decodePrerequisites)

                    _ ->
                        Decode.fail ("Unknown GameEvent: " ++ tag)
            )


-- 頂層 GameData


encodeGameData : GameData -> Encode.Value
encodeGameData d =
    Encode.object
        [ ( "clock", encodeClock d.clock )
        , ( "player", encodePlayer d.player )
        , ( "focus", encodeFocus d.focus )
        , ( "heroines", Encode.list encodeHeroine d.heroines )
        , ( "intels", Encode.list encodeIntel d.intels )
        , ( "locations", Encode.list encodeLocation d.locations )
        , ( "events", Encode.list encodeGameEvent d.events )
        , ( "itemNames", Encode.dict identity Encode.string d.itemNames )
        , ( "currentLocationId", Encode.string d.currentLocationId )
        , ( "rngSeed", Encode.int d.rngSeed )
        ]


decodeGameData : Decoder GameData
decodeGameData =
    map10 GameData
        (Decode.field "clock" decodeClock)
        (Decode.field "player" decodePlayer)
        (Decode.field "focus" decodeFocus)
        (Decode.field "heroines" (Decode.list decodeHeroine))
        (Decode.field "intels" (Decode.list decodeIntel))
        (Decode.field "locations" (Decode.list decodeLocation))
        (Decode.field "events" (Decode.list decodeGameEvent))
        (Decode.field "itemNames" (Decode.dict Decode.string))
        (Decode.field "currentLocationId" Decode.string)
        (Decode.field "rngSeed" Decode.int)


-- 執行期狀態（GameState）：儲存／讀取用，與 GameData 分開


encodeStatKey : StatKey -> Encode.Value
encodeStatKey k =
    case k of
        Intelligence ->
            Encode.string "Intelligence"

        Physique ->
            Encode.string "Physique"

        Charm ->
            Encode.string "Charm"


decodeStatKey : Decoder StatKey
decodeStatKey =
    Decode.string
        |> Decode.andThen
            (\s ->
                case s of
                    "Intelligence" ->
                        Decode.succeed Intelligence

                    "Physique" ->
                        Decode.succeed Physique

                    "Charm" ->
                        Decode.succeed Charm

                    _ ->
                        Decode.fail ("Unknown StatKey: " ++ s)
            )


encodeEndingResult : EndingResult -> Encode.Value
encodeEndingResult r =
    let
        tagged tag fields =
            Encode.object (( "tag", Encode.string tag ) :: fields)
    in
    case r of
        Romance heroineId ->
            tagged "Romance" [ ( "heroineId", Encode.string heroineId ) ]

        FinalChoice ids ->
            tagged "FinalChoice" [ ( "heroineIds", Encode.list Encode.string ids ) ]

        ShurabaSpecial ids ->
            tagged "ShurabaSpecial" [ ( "heroineIds", Encode.list Encode.string ids ) ]

        FriendBittersweet heroineId ->
            tagged "FriendBittersweet" [ ( "heroineId", Encode.string heroineId ) ]

        SoloGrowth statKey ->
            tagged "SoloGrowth" [ ( "statKey", encodeMaybe encodeStatKey statKey ) ]

        SoloPlain ->
            tagged "SoloPlain" []


decodeEndingResult : Decoder EndingResult
decodeEndingResult =
    Decode.field "tag" Decode.string
        |> Decode.andThen
            (\tag ->
                case tag of
                    "Romance" ->
                        Decode.map Romance (Decode.field "heroineId" Decode.string)

                    "FinalChoice" ->
                        Decode.map FinalChoice (Decode.field "heroineIds" (Decode.list Decode.string))

                    "ShurabaSpecial" ->
                        Decode.map ShurabaSpecial (Decode.field "heroineIds" (Decode.list Decode.string))

                    "FriendBittersweet" ->
                        Decode.map FriendBittersweet (Decode.field "heroineId" Decode.string)

                    "SoloGrowth" ->
                        Decode.map SoloGrowth (Decode.field "statKey" (Decode.maybe decodeStatKey))

                    "SoloPlain" ->
                        Decode.succeed SoloPlain

                    _ ->
                        Decode.fail ("Unknown EndingResult: " ++ tag)
            )


encodeSettlement : Settlement -> Encode.Value
encodeSettlement s =
    Encode.object
        [ ( "eventTitle", Encode.string s.eventTitle )
        , ( "trustDelta", Encode.int s.trustDelta )
        , ( "staminaDelta", Encode.int s.staminaDelta )
        , ( "consumedItems", Encode.list Encode.string s.consumedItems )
        , ( "unlockedIntelSummaries", Encode.list Encode.string s.unlockedIntelSummaries )
        , ( "revokedEventTitles", Encode.list Encode.string s.revokedEventTitles )
        ]


decodeSettlement : Decoder Settlement
decodeSettlement =
    Decode.map6 Settlement
        (Decode.field "eventTitle" Decode.string)
        (Decode.field "trustDelta" Decode.int)
        (Decode.field "staminaDelta" Decode.int)
        (Decode.field "consumedItems" (Decode.list Decode.string))
        (Decode.field "unlockedIntelSummaries" (Decode.list Decode.string))
        (Decode.field "revokedEventTitles" (Decode.list Decode.string))


encodeActiveDialogue : ActiveDialogue -> Encode.Value
encodeActiveDialogue a =
    Encode.object
        [ ( "eventId", Encode.string a.eventId )
        , ( "currentNodeId", Encode.string a.currentNodeId )
        , ( "settlementBuffer", encodeSettlement a.settlementBuffer )
        ]


decodeActiveDialogue : Decoder ActiveDialogue
decodeActiveDialogue =
    Decode.map3 ActiveDialogue
        (Decode.field "eventId" Decode.string)
        (Decode.field "currentNodeId" Decode.string)
        (Decode.field "settlementBuffer" decodeSettlement)


encodeGameState : GameState -> Encode.Value
encodeGameState s =
    Encode.object
        [ ( "clock", encodeClock s.clock )
        , ( "player", encodePlayer s.player )
        , ( "focus", encodeFocus s.focus )
        , ( "heroines", Encode.dict identity encodeHeroine s.heroines )
        , ( "locations", Encode.dict identity encodeLocation s.locations )
        , ( "events", Encode.dict identity encodeGameEvent s.events )
        , ( "intels", Encode.dict identity encodeIntel s.intels )
        , ( "activeDialogue", encodeMaybe encodeActiveDialogue s.activeDialogue )
        , ( "lastSettlement", encodeMaybe encodeSettlement s.lastSettlement )
        , ( "endingResult", encodeMaybe encodeEndingResult s.endingResult )
        , ( "dailySupplyUses", Encode.dict identity Encode.int s.dailySupplyUses )
        , ( "currentLocationId", Encode.string s.currentLocationId )
        , ( "rngSeed", Encode.int s.rngSeed )
        , ( "itemNames", Encode.dict identity Encode.string s.itemNames )
        , ( "actionCounts", Encode.dict identity Encode.int s.actionCounts )
        ]


decodeGameState : Decoder GameState
decodeGameState =
    Decode.succeed GameState
        |> andMap (Decode.field "clock" decodeClock)
        |> andMap (Decode.field "player" decodePlayer)
        |> andMap (Decode.field "focus" decodeFocus)
        |> andMap (Decode.field "heroines" (Decode.dict decodeHeroine))
        |> andMap (Decode.field "locations" (Decode.dict decodeLocation))
        |> andMap (Decode.field "events" (Decode.dict decodeGameEvent))
        |> andMap (Decode.field "intels" (Decode.dict decodeIntel))
        |> andMap (Decode.field "activeDialogue" (Decode.maybe decodeActiveDialogue))
        |> andMap (Decode.field "lastSettlement" (Decode.maybe decodeSettlement))
        |> andMap (Decode.field "endingResult" (Decode.maybe decodeEndingResult))
        |> andMap (Decode.field "dailySupplyUses" (Decode.dict Decode.int))
        |> andMap (Decode.field "currentLocationId" Decode.string)
        |> andMap (Decode.field "rngSeed" Decode.int)
        |> andMap (Decode.field "itemNames" (Decode.dict Decode.string))
        |> andMap (Decode.maybe (Decode.field "actionCounts" (Decode.dict Decode.int)) |> Decode.map (Maybe.withDefault Dict.empty))
