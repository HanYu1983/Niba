module Domain.Types exposing
    ( TimeSlot(..)
    , Weather(..)
    , GameClock
    , ItemId
    , FlagId
    , HeroineId
    , IntelId
    , LocationId
    , EventId
    , ActionId
    , PlayerStats
    , Player
    , FocusSlot
    , FocusSystem
    , ScheduleRule
    , Heroine
    , IntelCategory(..)
    , Intel
    , MapAction
    , ShopCategory(..)
    , ShopItem
    , Location
    , EventStatus(..)
    , EventType(..)
    , TimeWindow
    , Prerequisites
    , ActionCountRequirement
    , EventBase
    , PassiveEvent
    , ActiveEvent
    , GameEvent(..)
    , NodeEffects
    , ChoiceCondition
    , ChoiceOption
    , Speaker(..)
    , DialogueNode(..)
    , ActiveDialogue
    , Settlement
    , StatKey(..)
    , EndingResult(..)
    , ActionFailureReason(..)
    , NextScreen(..)
    , ActionResult(..)
    , GameState
    , emptyStats
    , emptyEffects
    , emptyPrerequisites
    , emptySettlement
    , actionCountKey
    , baseOf
    , eventIdOf
    , heroineIdOf
    , eventTypeOf
    , statusOf
    , prereqsOf
    , withStatus
    )

import Dict exposing (Dict)
import Set exposing (Set)


-- 2.1 時間、天候與跨日結算（GameClock）


type TimeSlot
    = Morning
    | Afternoon
    | Evening
    | Night


type Weather
    = Sunny
    | Cloudy
    | Rainy


type alias GameClock =
    { day : Int
    , maxDay : Int
    , slot : TimeSlot
    , isHoliday : Bool
    , weather : Weather
    , eveningRainChance : Int
    }


-- 2.2 主角資源、吸引力數值與背包（Player）

type alias ItemId =
    String


type alias FlagId =
    String


type alias HeroineId =
    String


type alias IntelId =
    String


type alias LocationId =
    String


type alias EventId =
    String


type alias ActionId =
    String


type alias PlayerStats =
    { intelligence : Int
    , physique : Int
    , charm : Int
    }


emptyStats : PlayerStats
emptyStats =
    { intelligence = 0, physique = 0, charm = 0 }


type alias Player =
    { stamina : Int
    , maxStamina : Int
    , money : Int
    , stats : PlayerStats
    , inventory : Dict ItemId Int
    , flags : Set FlagId
    }


-- 2.3 傾心系統與切換冷卻（FocusSystem）


type alias FocusSlot =
    { slotIndex : Int
    , heroineId : Maybe HeroineId
    , cooldownRemaining : Int
    }


type alias FocusSystem =
    { maxSlots : Int
    , slots : List FocusSlot
    }


-- 2.4 攻略對象、作息表與情報拼圖（Heroine & Intel）


type alias ScheduleRule =
    { isHoliday : Bool
    , slot : TimeSlot
    , allowedWeathers : List Weather
    , locationId : LocationId
    }


type alias Heroine =
    { id : HeroineId
    , name : String
    , alias : String
    , nameIntelId : Maybe IntelId
    , aliasIntelId : Maybe IntelId
    , bio : String
    , trust : Int
    , unlockedIntelIds : Set IntelId
    , schedule : List ScheduleRule
    , icebreakerEventId : EventId
    , finalRelationshipEventId : EventId
    , negativeFlagIds : List FlagId
    }


type IntelCategory
    = ScheduleIntel
    | PreferenceIntel
    | SecretIntel
    | NameIntel
    | AliasIntel


type alias Intel =
    { id : IntelId
    , heroineId : HeroineId
    , category : IntelCategory
    , summary : String
    }


-- 2.5 地圖地點、常駐行動與商店經濟（Location & MapAction）


type alias MapAction =
    { id : ActionId
    , label : String
    , costTimeSlots : Int
    , staminaDelta : Int
    , moneyDelta : Int
    , statRewards : PlayerStats
    , grantIntelIds : List IntelId
    }


type ShopCategory
    = EventKey
    | StaminaSupply
    | ApologyGift
    | EfficiencyGear
    | IntelGuide


type alias ShopItem =
    { itemId : ItemId
    , name : String
    , price : Int
    , category : ShopCategory
    , staminaRestore : Maybe Int
    , dailyUseLimit : Maybe Int
    , description : String
    }


type alias Location =
    { id : LocationId
    , name : String
    , availableActions : List MapAction
    , shopItems : List ShopItem
    }


-- 3.1 動靜雙軌事件模型（PassiveEvent vs. ActiveEvent）


type EventStatus
    = Locked
    | Available
    | Completed
    | Expired
    | Revoked


type EventType
    = Passive
    | Active


type alias TimeWindow =
    { minDay : Maybe Int
    , maxDay : Maybe Int
    , allowedSlots : List TimeSlot
    , allowedWeathers : List Weather
    }


{-| 常駐行動執行次數的前置條件：指定地點的行動至少執行 minCount 次。
-}
type alias ActionCountRequirement =
    { locationId : LocationId
    , actionId : ActionId
    , minCount : Int
    }


type alias Prerequisites =
    { minTrust : Maybe Int
    , requiredIntelIds : List IntelId
    , requiredStats : PlayerStats
    , requiredItems : List ItemId
    , requiredFlags : List FlagId
    , eventIds : List EventId
    , requiredActionCounts : List ActionCountRequirement
    }


emptyPrerequisites : Prerequisites
emptyPrerequisites =
    { minTrust = Nothing
    , requiredIntelIds = []
    , requiredStats = emptyStats
    , requiredItems = []
    , requiredFlags = []
    , eventIds = []
    , requiredActionCounts = []
    }


type alias EventBase =
    { id : EventId
    , heroineId : HeroineId
    , eventType : EventType
    , title : String
    , hintTitle : String
    , status : EventStatus
    , hideUntilFlagMet : Bool
    , scriptNodes : List DialogueNode
    , entryNodeId : String
    }


type alias PassiveEvent =
    { base : EventBase
    , locationId : LocationId
    , timeWindow : TimeWindow
    , prerequisites : Prerequisites
    , revokesActiveEventIds : List EventId
    }


type alias ActiveEvent =
    { base : EventBase
    , prerequisites : Prerequisites
    }


type GameEvent
    = PassiveGameEvent PassiveEvent
    | ActiveGameEvent ActiveEvent


baseOf : GameEvent -> EventBase
baseOf ev =
    case ev of
        PassiveGameEvent p ->
            p.base

        ActiveGameEvent a ->
            a.base


eventIdOf : GameEvent -> EventId
eventIdOf ev =
    (baseOf ev).id


heroineIdOf : GameEvent -> HeroineId
heroineIdOf ev =
    (baseOf ev).heroineId


eventTypeOf : GameEvent -> EventType
eventTypeOf ev =
    (baseOf ev).eventType


statusOf : GameEvent -> EventStatus
statusOf ev =
    (baseOf ev).status


prereqsOf : GameEvent -> Prerequisites
prereqsOf ev =
    case ev of
        PassiveGameEvent p ->
            p.prerequisites

        ActiveGameEvent a ->
            a.prerequisites


withStatus : EventStatus -> GameEvent -> GameEvent
withStatus status ev =
    let
        updateBase base =
            { base | status = status }
    in
    case ev of
        PassiveGameEvent p ->
            PassiveGameEvent { p | base = updateBase p.base }

        ActiveGameEvent a ->
            ActiveGameEvent { a | base = updateBase a.base }


-- 3.2 扁平化對話節點圖與三層副作用（DialogueNode）


type alias NodeEffects =
    { trustDelta : Int
    , staminaDelta : Int
    , consumeItems : List ItemId
    , grantIntelIds : List IntelId
    , grantFlags : List FlagId
    , clearFlags : List FlagId
    , statRewards : PlayerStats
    }


emptyEffects : NodeEffects
emptyEffects =
    { trustDelta = 0
    , staminaDelta = 0
    , consumeItems = []
    , grantIntelIds = []
    , grantFlags = []
    , clearFlags = []
    , statRewards = emptyStats
    }


type alias ChoiceCondition =
    { requiredItem : Maybe ItemId
    , minStat : Maybe PlayerStats
    }


type alias ChoiceOption =
    { label : String
    , condition : Maybe ChoiceCondition
    , effects : Maybe NodeEffects
    , targetNodeId : Maybe String
    }


type Speaker
    = Narrator
    | PlayerSpeaker
    | InnerThought
    | HeroineSpeaker HeroineId


type DialogueNode
    = LineNode
        { id : String
        , speaker : Speaker
        , expression : Maybe String
        , sfx : Maybe String
        , text : String
        , effects : Maybe NodeEffects
        , nextNodeId : Maybe String
        }
    | ChoiceNode
        { id : String
        , choices : List ChoiceOption
        }
    | BranchNode
        { id : String
        , requiredFlags : List FlagId
        , minTrust : Maybe Int
        , trueNodeId : String
        , falseNodeId : String
        }


-- 執行期狀態（Single Source of Truth）


type alias ActiveDialogue =
    { eventId : EventId
    , currentNodeId : String
    , settlementBuffer : Settlement
    }


type alias Settlement =
    { eventTitle : String
    , trustDelta : Int
    , staminaDelta : Int
    , consumedItems : List ItemId
    , unlockedIntelSummaries : List String
    , revokedEventTitles : List String
    }


emptySettlement : String -> Settlement
emptySettlement title =
    { eventTitle = title
    , trustDelta = 0
    , staminaDelta = 0
    , consumedItems = []
    , unlockedIntelSummaries = []
    , revokedEventTitles = []
    }


type StatKey
    = Intelligence
    | Physique
    | Charm


type EndingResult
    = Romance HeroineId
    | FinalChoice (List HeroineId)
    | ShurabaSpecial (List HeroineId)
    | FriendBittersweet HeroineId
    | SoloGrowth (Maybe StatKey)
    | SoloPlain


-- 4.2 操作回執（IControllerV1）


type ActionFailureReason
    = InsufficientStamina
    | InsufficientMoney
    | DailyLimitReached
    | CooldownActive
    | ConditionNotMet
    | RequireRevokeConfirm
    | InvalidAction


type NextScreen
    = StayMap
    | EnterDialogue
    | ShowSettlement
    | ShowEnding


type ActionResult
    = ActionSuccess { nextScreen : NextScreen, toastMessage : Maybe String }
    | ActionFailure { reason : ActionFailureReason, message : String }


type alias GameState =
    { clock : GameClock
    , player : Player
    , focus : FocusSystem
    , heroines : Dict HeroineId Heroine
    , locations : Dict LocationId Location
    , events : Dict EventId GameEvent
    , intels : Dict IntelId Intel
    , activeDialogue : Maybe ActiveDialogue
    , lastSettlement : Maybe Settlement
    , endingResult : Maybe EndingResult
    , dailySupplyUses : Dict ItemId Int
    , currentLocationId : LocationId
    , rngSeed : Int
    , itemNames : Dict ItemId String
    , actionCounts : Dict String Int
    }


{-| 常駐行動執行次數的鍵：地點 + 行動。
-}
actionCountKey : LocationId -> ActionId -> String
actionCountKey locationId actionId =
    locationId ++ "|" ++ actionId
