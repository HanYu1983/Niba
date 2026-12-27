module Domain.Data exposing
    ( heroines
    , intels
    , locations
    , events
    , itemNames
    , initialState
    )

import Dict
import Domain.Types exposing (..)
import Set


-- Node / Effect / Prerequisite builders


ln : String -> Speaker -> String -> Maybe String -> DialogueNode
ln id speaker text nextId =
    LineNode
        { id = id
        , speaker = speaker
        , expression = Nothing
        , sfx = Nothing
        , text = text
        , effects = Nothing
        , nextNodeId = nextId
        }


lnE : String -> Speaker -> String -> NodeEffects -> Maybe String -> DialogueNode
lnE id speaker text effects nextId =
    LineNode
        { id = id
        , speaker = speaker
        , expression = Nothing
        , sfx = Nothing
        , text = text
        , effects = Just effects
        , nextNodeId = nextId
        }


lnS : String -> Speaker -> String -> String -> String -> Maybe String -> DialogueNode
lnS id speaker expression sfx text nextId =
    LineNode
        { id = id
        , speaker = speaker
        , expression = Just expression
        , sfx = Just sfx
        , text = text
        , effects = Nothing
        , nextNodeId = nextId
        }


ch : String -> List ChoiceOption -> DialogueNode
ch id choices =
    ChoiceNode { id = id, choices = choices }


opt : String -> Maybe ChoiceCondition -> Maybe NodeEffects -> Maybe String -> ChoiceOption
opt label condition effects targetNodeId =
    { label = label, condition = condition, effects = effects, targetNodeId = targetNodeId }


itemCond : ItemId -> Maybe ChoiceCondition
itemCond itemId =
    Just { requiredItem = Just itemId, minStat = Nothing }


statCond : PlayerStats -> Maybe ChoiceCondition
statCond stats =
    Just { requiredItem = Nothing, minStat = Just stats }


br : String -> List FlagId -> Maybe Int -> String -> String -> DialogueNode
br id requiredFlags minTrust trueNodeId falseNodeId =
    BranchNode
        { id = id
        , requiredFlags = requiredFlags
        , minTrust = minTrust
        , trueNodeId = trueNodeId
        , falseNodeId = falseNodeId
        }


firstNodeId : List DialogueNode -> String
firstNodeId nodes =
    case nodes of
        first :: _ ->
            case first of
                LineNode r ->
                    r.id

                ChoiceNode r ->
                    r.id

                BranchNode r ->
                    r.id

        [] ->
            ""


activeEv :
    String
    -> String
    -> String
    -> String
    -> Bool
    -> Prerequisites
    -> List DialogueNode
    -> GameEvent
activeEv id heroineId title hintTitle hideUntilFlagMet prerequisites nodes =
    ActiveGameEvent
        { base =
            { id = id
            , heroineId = heroineId
            , eventType = Active
            , title = title
            , hintTitle = hintTitle
            , status = Locked
            , hideUntilFlagMet = hideUntilFlagMet
            , scriptNodes = nodes
            , entryNodeId = firstNodeId nodes
            }
        , prerequisites = prerequisites
        }


passiveEv :
    String
    -> String
    -> String
    -> String
    -> Bool
    -> LocationId
    -> TimeWindow
    -> Prerequisites
    -> List EventId
    -> List DialogueNode
    -> GameEvent
passiveEv id heroineId title hintTitle hideUntilFlagMet locationId timeWindow prerequisites revokesActiveEventIds nodes =
    PassiveGameEvent
        { base =
            { id = id
            , heroineId = heroineId
            , eventType = Passive
            , title = title
            , hintTitle = hintTitle
            , status = Locked
            , hideUntilFlagMet = hideUntilFlagMet
            , scriptNodes = nodes
            , entryNodeId = firstNodeId nodes
            }
        , locationId = locationId
        , timeWindow = timeWindow
        , prerequisites = prerequisites
        , revokesActiveEventIds = revokesActiveEventIds
        }


act : String -> String -> Int -> Int -> MapAction
act id label staminaDelta moneyDelta =
    actWith id label staminaDelta moneyDelta emptyStats []


actWith : String -> String -> Int -> Int -> PlayerStats -> List IntelId -> MapAction
actWith id label staminaDelta moneyDelta statRewards grantIntelIds =
    { id = id
    , label = label
    , costTimeSlots = 1
    , staminaDelta = staminaDelta
    , moneyDelta = moneyDelta
    , statRewards = statRewards
    , grantIntelIds = grantIntelIds
    }


shop : ItemId -> String -> Int -> ShopCategory -> Maybe Int -> Maybe Int -> String -> ShopItem
shop itemId name price category staminaRestore dailyUseLimit description =
    { itemId = itemId
    , name = name
    , price = price
    , category = category
    , staminaRestore = staminaRestore
    , dailyUseLimit = dailyUseLimit
    , description = description
    }


sched : Bool -> TimeSlot -> List Weather -> LocationId -> ScheduleRule
sched isHoliday slot allowedWeathers locationId =
    { isHoliday = isHoliday
    , slot = slot
    , allowedWeathers = allowedWeathers
    , locationId = locationId
    }


-- 2.4 攻略對象與情報


heroines : List Heroine
heroines =
    [ { id = "h_lin"
      , name = "林詩涵"
      , bio = "總是窩在圖書館靠窗位置的文靜學妹，對古典文學有著近乎固執的熱情。"
      , trust = 0
      , unlockedIntelIds = Set.empty
      , icebreakerEventId = "ev_lin_icebreak"
      , finalRelationshipEventId = "ev_lin_final"
      , negativeFlagIds = [ "FLAG_HURT_LIN" ]
      , schedule =
            [ sched False Morning [] "loc_library"
            , sched False Afternoon [] "loc_library"
            , sched False Evening [ Rainy ] "loc_library"
            , sched True Morning [] "loc_library"
            , sched True Afternoon [ Sunny, Cloudy ] "loc_cafe"
            , sched True Evening [] "loc_park"
            ]
      }
    , { id = "h_yuxi"
      , name = "江宥希"
      , bio = "田徑社的陽光學姐，跑步時像永遠不會累，卻藏著對傷勢的不安。"
      , trust = 0
      , unlockedIntelIds = Set.empty
      , icebreakerEventId = "ev_yuxi_icebreak"
      , finalRelationshipEventId = "ev_yuxi_final"
      , negativeFlagIds = [ "FLAG_HURT_YUHSI" ]
      , schedule =
            [ sched False Morning [] "loc_park"
            , sched False Afternoon [] "loc_gym"
            , sched False Evening [] "loc_gym"
            , sched True Morning [ Sunny, Cloudy ] "loc_park"
            , sched True Afternoon [] "loc_gym"
            , sched True Evening [] "loc_mall"
            ]
      }
    , { id = "h_su"
      , name = "蘇語桐"
      , bio = "在街角咖啡廳工讀的時尚系女孩，記得每一位客人的口味，卻不太談自己的事。"
      , trust = 0
      , unlockedIntelIds = Set.empty
      , icebreakerEventId = "ev_su_icebreak"
      , finalRelationshipEventId = "ev_su_final"
      , negativeFlagIds = [ "FLAG_HURT_SU" ]
      , schedule =
            [ sched False Morning [] "loc_cafe"
            , sched False Afternoon [] "loc_cafe"
            , sched False Evening [] "loc_cafe"
            , sched True Morning [] "loc_cafe"
            , sched True Afternoon [ Rainy ] "loc_cafe"
            , sched True Evening [] "loc_cafe"
            , sched True Night [] "loc_cafe"
            ]
      }
    ]


intels : List Intel
intels =
    [ { id = "intel_lin_sched", heroineId = "h_lin", category = ScheduleIntel, summary = "平日白天幾乎都在圖書館二樓靠窗座位。" }
    , { id = "intel_lin_pref", heroineId = "h_lin", category = PreferenceIntel, summary = "喜歡有人真誠聊書，不喜歡被敷衍『讀書最重要』。" }
    , { id = "intel_lin_secret", heroineId = "h_lin", category = SecretIntel, summary = "其實害怕自己只會讀書、不懂與人相處。" }
    , { id = "intel_yuxi_sched", heroineId = "h_yuxi", category = ScheduleIntel, summary = "放學後會在健身房做復健訓練。" }
    , { id = "intel_yuxi_pref", heroineId = "h_yuxi", category = PreferenceIntel, summary = "重視有人陪她慢慢跑，不愛被拿成績比較。" }
    , { id = "intel_yuxi_secret", heroineId = "h_yuxi", category = SecretIntel, summary = "舊傷一直沒好，擔心拖累社團。" }
    , { id = "intel_su_sched", heroineId = "h_su", category = ScheduleIntel, summary = "咖啡廳幾乎全天都在，打烊後偶爾留在店裡。" }
    , { id = "intel_su_pref", heroineId = "h_su", category = PreferenceIntel, summary = "偏愛手沖黑咖啡，會記得幫忙收拾的人。" }
    , { id = "intel_su_secret", heroineId = "h_su", category = SecretIntel, summary = "想攢錢出國學設計，一直不敢提起。" }
    ]


-- 2.5 地圖地點、常駐行動與商店


locations : List Location
locations =
    [ { id = "loc_library"
      , name = "圖書館"
      , availableActions =
            [ actWith "act_read" "博覽群書" -30 0 { emptyStats | intelligence = 3 } []
            , actWith "act_ask_lin" "向管理員打聽" -15 0 emptyStats [ "intel_lin_sched", "intel_lin_pref", "intel_lin_secret" ]
            , act "act_rest_library" "靠窗小憩" 25 0
            ]
      , shopItems = []
      }
    , { id = "loc_gym"
      , name = "健身房"
      , availableActions =
            [ actWith "act_train" "重量訓練" -30 0 { emptyStats | physique = 3 } []
            , actWith "act_ask_yuxi" "打聽田徑社消息" -15 0 emptyStats [ "intel_yuxi_sched", "intel_yuxi_pref", "intel_yuxi_secret" ]
            , act "act_rest_gym" "拉伸休息" 25 0
            ]
      , shopItems =
            [ shop "item_tape" "運動肌貼" 180 EventKey Nothing Nothing "江宥希復健時用得上，也是探班關鍵道具。"
            , shop "item_drink" "提神飲料" 200 StaminaSupply (Just 25) (Just 2) "不改消耗時間格，立即回復 25 體力（每日限 2 次）。"
            ]
      }
    , { id = "loc_cafe"
      , name = "咖啡廳"
      , availableActions =
            [ act "act_barista" "吧檯工讀" -40 800
            , actWith "act_observe" "觀察穿搭" -30 0 { emptyStats | charm = 3 } []
            , actWith "act_ask_su" "向常客打聽" -15 0 emptyStats [ "intel_su_sched", "intel_su_pref", "intel_su_secret" ]
            ]
      , shopItems =
            [ shop "item_coffee" "手沖黑咖啡" 200 StaminaSupply (Just 30) (Just 2) "0 時間格，回復 30 體力（每日限 2 次）。"
            , shop "item_apology" "道歉點心禮盒" 800 ApologyGift Nothing Nothing "補償事件必備，可消除一則負面心結旗標。"
            ]
      }
    , { id = "loc_mall"
      , name = "商店街"
      , availableActions =
            [ act "act_parttime" "促銷打工" -40 800
            , actWith "act_groom" "打理儀容" -30 0 { emptyStats | charm = 3 } []
            ]
      , shopItems =
            [ shop "item_umbrella" "折疊傘" 150 EventKey Nothing Nothing "雨天傍晚事件關鍵道具。"
            , shop "item_apology" "道歉點心禮盒" 800 ApologyGift Nothing Nothing "補償事件必備，可消除一則負面心結旗標。"
            , shop "item_gear" "高效能學習組" 1800 EfficiencyGear Nothing Nothing "持有後，所有鍛鍊與自習的數值加成加倍。"
            , shop "item_intel_guide" "情報月刊" 300 IntelGuide Nothing Nothing "0 時間格，直接解鎖一則尚未取得的情報。"
            ]
      }
    , { id = "loc_park"
      , name = "公園"
      , availableActions =
            [ actWith "act_jog" "晨跑鍛鍊" -30 0 { emptyStats | physique = 3 } []
            , act "act_rest_park" "草地上休息" 25 0
            ]
      , shopItems = []
      }
    , { id = "loc_home"
      , name = "家裡"
      , availableActions =
            [ act "act_rest_home" "提早休息" 25 0
            , actWith "act_notes" "整理讀書筆記" -15 0 { emptyStats | intelligence = 2 } []
            ]
      , shopItems = []
      }
    ]


itemNames : Dict.Dict ItemId String
itemNames =
    Dict.fromList
        [ ( "item_umbrella", "折疊傘" )
        , ( "item_coffee", "手沖黑咖啡" )
        , ( "item_drink", "提神飲料" )
        , ( "item_tape", "運動肌貼" )
        , ( "item_apology", "道歉點心禮盒" )
        , ( "item_gear", "高效能學習組" )
        , ( "item_intel_guide", "情報月刊" )
        ]


-- 3.1 事件引擎與對話節點圖


events : List GameEvent
events =
    -- 林詩涵 ------------------------------------------------------------------
    [ activeEv "ev_lin_chat1" "h_lin" "客套的書桌閒聊" "她似乎願意聊上兩句" False
        emptyPrerequisites
        [ ln "l1_1" Narrator "林詩涵抬頭看了你一眼，指尖仍停在書頁上。" (Just "l1_2")
        , ch "l1_2"
            [ opt "聊起她手上的古典小說" Nothing
                (Just { emptyEffects | trustDelta = 5, grantIntelIds = [ "intel_lin_pref" ] })
                (Just "l1_3")
            , opt "安靜地幫她扶住快倒的書堆" Nothing
                (Just { emptyEffects | trustDelta = 3, staminaDelta = -5 })
                (Just "l1_3")
            ]
        , lnE "l1_3" (HeroineSpeaker "h_lin") "……謝謝你，難得有人不打擾我。"
            { emptyEffects | trustDelta = 2, statRewards = { emptyStats | charm = 1 } }
            Nothing
        ]
    , activeEv "ev_lin_chat2" "h_lin" "共讀的午後" "似乎有更自然的話題" False
        { emptyPrerequisites | minTrust = Just 20, requiredIntelIds = [ "intel_lin_pref" ] }
        [ lnS "l2_1" (HeroineSpeaker "h_lin") "微笑" "soft_chime" "今天……要不要坐過來一點？這段描寫我讀了兩次還是覺得好。" (Just "l2_2")
        , ch "l2_2"
            [ opt "分享自己最近讀到的段落" Nothing
                (Just { emptyEffects | trustDelta = 8, statRewards = { emptyStats | intelligence = 1 } })
                (Just "l2_3")
            , opt "反問她最推薦哪一本" Nothing
                (Just { emptyEffects | trustDelta = 6, grantIntelIds = [ "intel_lin_secret" ] })
                (Just "l2_3")
            ]
        , lnE "l2_3" Narrator "窗外的光慢慢挪過桌面，兩人之間的沉默不再尷尬。"
            { emptyEffects | trustDelta = 4 }
            Nothing
        ]
    , passiveEv "ev_lin_icebreak" "h_lin" "雨聲裡的借書證" "圖書館深處似乎有個契機" False "loc_library"
        { minDay = Just 2, maxDay = Just 12, allowedSlots = [ Morning, Afternoon ], allowedWeathers = [] }
        { emptyPrerequisites | minTrust = Just 5 }
        [ "ev_lin_chat1" ]
        [ ln "li_1" Narrator "一陣風掠過，她桌上的借書證與書頁一起散落到走道。" (Just "li_2")
        , ch "li_2"
            [ opt "彎腰替她一張張撿起" Nothing
                (Just { emptyEffects | trustDelta = 12, grantFlags = [ "FLAG_LIN_ICEBROKEN" ] })
                (Just "li_3")
            , opt "出聲提醒她東西掉了" Nothing
                (Just { emptyEffects | trustDelta = 6 })
                (Just "li_3")
            ]
        , br "li_3" [ "FLAG_LIN_ICEBROKEN" ] Nothing "li_4" "li_5"
        , lnE "li_4" (HeroineSpeaker "h_lin") "你……不以為我麻煩嗎？那，這本也借你吧。"
            { emptyEffects | trustDelta = 5, grantIntelIds = [ "intel_lin_secret" ] }
            Nothing
        , lnE "li_5" (HeroineSpeaker "h_lin") "啊，謝謝你提醒。我自己來就好。"
            { emptyEffects | trustDelta = 2 }
            Nothing
        ]
    , passiveEv "ev_lin_umbrella" "h_lin" "傘下的約定" "雨天傍晚・圖書館" False "loc_library"
        { minDay = Just 1, maxDay = Just 10, allowedSlots = [ Afternoon, Evening ], allowedWeathers = [ Rainy ] }
        { emptyPrerequisites | eventIds = [ "ev_lin_icebreak" ] }
        [ "ev_lin_chat2" ]
        [ ln "lu_1" Narrator "傍晚的雨忽然落下，林詩涵站在門簷下，望著越下越大的雨。" (Just "lu_2")
        , ch "lu_2"
            [ opt "遞出折疊傘：『先用我的吧』" (itemCond "item_umbrella")
                (Just { emptyEffects | trustDelta = 15, consumeItems = [ "item_umbrella" ], grantFlags = [ "FLAG_UMBRELLA_BORROWER" ] })
                (Just "lu_3")
            , opt "邀她一起淋雨跑回去" Nothing
                (Just { emptyEffects | trustDelta = 6, staminaDelta = -5 })
                (Just "lu_3")
            ]
        , br "lu_3" [ "FLAG_UMBRELLA_BORROWER" ] Nothing "lu_4" "lu_5"
        , lnE "lu_4" (HeroineSpeaker "h_lin") "改天換我撐傘送你……這句話，我會記住。"
            { emptyEffects | trustDelta = 5 }
            Nothing
        , lnE "lu_5" (HeroineSpeaker "h_lin") "哈哈，你倒是比還勇敢。"
            { emptyEffects | trustDelta = 2 }
            Nothing
        ]
    , activeEv "ev_lin_hurt" "h_lin" "沒說完的話" "某個話題需要謹慎" False
        { emptyPrerequisites | minTrust = Just 30 }
        [ ln "lh_1" (HeroineSpeaker "h_lin") "我……有時候會想，是不是只會讀書，其實什麼都不會。" (Just "lh_2")
        , ch "lh_2"
            [ opt "『讀書最重要，別想太多。』" Nothing
                (Just { emptyEffects | trustDelta = -10, grantFlags = [ "FLAG_HURT_LIN" ] })
                (Just "lh_3")
            , opt "放下書，認真聽她把話說完" Nothing
                (Just { emptyEffects | trustDelta = 8, grantIntelIds = [ "intel_lin_secret" ] })
                (Just "lh_3")
            ]
        , ln "lh_3" Narrator "她的眼神微微一沉，空氣安靜了下來。" Nothing
        ]
    , activeEv "ev_lin_apology" "h_lin" "補償・真誠的歉意" "尚未說完" True
        { emptyPrerequisites | requiredFlags = [ "FLAG_HURT_LIN" ], requiredItems = [ "item_apology" ] }
        [ ln "la_1" PlayerSpeaker "那天是我太急躁了，對不起。我其實很想聽你說完。" (Just "la_2")
        , ch "la_2"
            [ opt "遞上道歉點心禮盒" (itemCond "item_apology")
                (Just { emptyEffects | trustDelta = 10, consumeItems = [ "item_apology" ], clearFlags = [ "FLAG_HURT_LIN" ] })
                (Just "la_3")
            ]
        , lnE "la_3" (HeroineSpeaker "h_lin") "……我收下了。下一次，換我慢慢說給你聽。"
            { emptyEffects | trustDelta = 5 }
            Nothing
        ]
    , activeEv "ev_lin_final" "h_lin" "書籤的去向" "關係似乎來到臨界點" False
        { emptyPrerequisites | minTrust = Just 45, requiredIntelIds = [ "intel_lin_secret" ], eventIds = [ "ev_lin_icebreak" ] }
        [ ln "lf_1" (HeroineSpeaker "h_lin") "三週過得比我想像中快。你……還願意繼續和我一起看書嗎？" (Just "lf_2")
        , ch "lf_2"
            [ opt "牽起她的手，約定一起走下去" Nothing
                (Just { emptyEffects | trustDelta = 30, grantFlags = [ "FLAG_EXCLUSIVE_LIN" ] })
                (Just "lf_3")
            , opt "把親手做的書籤留在她手心" Nothing
                (Just { emptyEffects | trustDelta = 12 })
                (Just "lf_3")
            ]
        , lnE "lf_3" Narrator "她把書籤夾進了兩人都讀過的那一頁。"
            { emptyEffects | trustDelta = 5 }
            Nothing
        ]

    -- 江宥希 ------------------------------------------------------------------
    , activeEv "ev_yuxi_chat1" "h_yuxi" "跑道邊的閒聊" "她似乎想聊兩句" False
        emptyPrerequisites
        [ ln "y1_1" Narrator "江宥希擦著汗走過來，笑得爽朗：「今天也來跑？」" (Just "y1_2")
        , ch "y1_2"
            [ opt "稱讚她的跑姿" Nothing
                (Just { emptyEffects | trustDelta = 5 })
                (Just "y1_3")
            , opt "請教熱身流程" Nothing
                (Just { emptyEffects | trustDelta = 4, statRewards = { emptyStats | physique = 1 } })
                (Just "y1_3")
            ]
        , lnE "y1_3" (HeroineSpeaker "h_yuxi") "嘿，別客氣，下次一起跑啊！"
            { emptyEffects | trustDelta = 2 }
            Nothing
        ]
    , activeEv "ev_yuxi_chat2" "h_yuxi" "並肩的節奏" "體格累積開啟了新話題" False
        { emptyPrerequisites | minTrust = Just 20, requiredStats = { emptyStats | physique = 6 } }
        [ ln "y2_1" (HeroineSpeaker "h_yuxi") "你最近體力變好了嘛，要不要試試我的間歇課表？" (Just "y2_2")
        , ch "y2_2"
            [ opt "陪她加練一組" Nothing
                (Just { emptyEffects | trustDelta = 8, staminaDelta = -10 })
                (Just "y2_3")
            , opt "在場邊替她計時" Nothing
                (Just { emptyEffects | trustDelta = 6, grantIntelIds = [ "intel_yuxi_pref" ] })
                (Just "y2_3")
            ]
        , lnE "y2_3" Narrator "兩人的呼吸漸漸合上同一個拍子。"
            { emptyEffects | trustDelta = 4 }
            Nothing
        ]
    , passiveEv "ev_yuxi_icebreak" "h_yuxi" "扭傷的腳踝" "健身房午後・關鍵" False "loc_gym"
        { minDay = Just 2, maxDay = Just 11, allowedSlots = [ Afternoon, Evening ], allowedWeathers = [] }
        { emptyPrerequisites | minTrust = Just 5 }
        [ "ev_yuxi_chat1" ]
        [ ln "yi_1" Narrator "江宥希在器械旁停下來，扶著腳踝皺了眉。" (Just "yi_2")
        , ch "yi_2"
            [ opt "貼上運動肌貼，陪她慢慢復健" (itemCond "item_tape")
                (Just { emptyEffects | trustDelta = 14, consumeItems = [ "item_tape" ], grantFlags = [ "FLAG_YUHSI_TAPED" ] })
                (Just "yi_3")
            , opt "跑去保健室拿冰袋" Nothing
                (Just { emptyEffects | trustDelta = 8, staminaDelta = -5 })
                (Just "yi_3")
            ]
        , lnE "yi_3" (HeroineSpeaker "h_yuxi") "……謝啦。其實我一直怕拖累大家。"
            { emptyEffects | trustDelta = 4, grantIntelIds = [ "intel_yuxi_secret" ] }
            Nothing
        ]
    , activeEv "ev_yuxi_hurt" "h_yuxi" "被比較的成績" "別踩到她的地雷" False
        { emptyPrerequisites | minTrust = Just 30 }
        [ ln "yh_1" (HeroineSpeaker "h_yuxi") "教練說我這季最好成績沒進步……你覺得我很慢吧？" (Just "yh_2")
        , ch "yh_2"
            [ opt "『你今年好像變慢了？』" Nothing
                (Just { emptyEffects | trustDelta = -12, grantFlags = [ "FLAG_HURT_YUHSI" ] })
                (Just "yh_3")
            , opt "『你一直都很努力，我都看得出來』" Nothing
                (Just { emptyEffects | trustDelta = 10 })
                (Just "yh_3")
            ]
        , ln "yh_3" Narrator "她別過臉，用力握了握拳。" Nothing
        ]
    , activeEv "ev_yuxi_apology" "h_yuxi" "補償・跑道上的道歉" "尚未說完" True
        { emptyPrerequisites | requiredFlags = [ "FLAG_HURT_YUHSI" ], requiredItems = [ "item_apology" ] }
        [ ln "ya_1" PlayerSpeaker "上次的話說得太輕率了，我收回。對不起。" (Just "ya_2")
        , ch "ya_2"
            [ opt "把道歉點心禮盒交給她" (itemCond "item_apology")
                (Just { emptyEffects | trustDelta = 15, consumeItems = [ "item_apology" ], clearFlags = [ "FLAG_HURT_YUHSI" ] })
                (Just "ya_3")
            ]
        , lnE "ya_3" (HeroineSpeaker "h_yuxi") "哼……行吧，下次陪我跑完一整圈再說。"
            { emptyEffects | trustDelta = 6 }
            Nothing
        ]
    , activeEv "ev_yuxi_final" "h_yuxi" "終點線之後" "體格與信任都到位了" False
        { emptyPrerequisites | minTrust = Just 45, requiredStats = { emptyStats | physique = 12 }, eventIds = [ "ev_yuxi_icebreak" ] }
        [ ln "yf_1" (HeroineSpeaker "h_yuxi") "最後一場練習賽結束了。我跑完的時候，第一個想找的人是你。" (Just "yf_2")
        , ch "yf_2"
            [ opt "在終點線牽住她" Nothing
                (Just { emptyEffects | trustDelta = 30, grantFlags = [ "FLAG_EXCLUSIVE_YUHSI" ] })
                (Just "yf_3")
            , opt "把運動毛巾遞給她" Nothing
                (Just { emptyEffects | trustDelta = 12 })
                (Just "yf_3")
            ]
        , lnE "yf_3" Narrator "夕陽把兩個人的影子拉得很長。"
            { emptyEffects | trustDelta = 5 }
            Nothing
        ]

    -- 蘇語桐 ------------------------------------------------------------------
    , activeEv "ev_su_chat1" "h_su" "吧檯前的招呼" "似乎能搭上話" False
        emptyPrerequisites
        [ ln "s1_1" Narrator "蘇語桐把一杯拿鐵推到你面前：「今天也來報到啦？」" (Just "s1_2")
        , ch "s1_2"
            [ opt "稱讚她調的拿鐵" Nothing
                (Just { emptyEffects | trustDelta = 5, grantIntelIds = [ "intel_su_pref" ] })
                (Just "s1_3")
            , opt "問今日推薦的甜點" Nothing
                (Just { emptyEffects | trustDelta = 4 })
                (Just "s1_3")
            ]
        , lnE "s1_3" (HeroineSpeaker "h_su") "記得你的口味喔，下次不用說我也會準備。"
            { emptyEffects | trustDelta = 2, statRewards = { emptyStats | charm = 1 } }
            Nothing
        ]
    , passiveEv "ev_su_icebreak" "h_su" "打翻的拿鐵" "咖啡廳白天・契機" False "loc_cafe"
        { minDay = Just 1, maxDay = Just 9, allowedSlots = [ Morning, Afternoon ], allowedWeathers = [] }
        { emptyPrerequisites | minTrust = Just 5 }
        [ "ev_su_chat1" ]
        [ ln "si_1" Narrator "托盤一晃，熱拿鐵潑在吧檯上，蘇語桐愣了一下。" (Just "si_2")
        , ch "si_2"
            [ opt "立刻遞上面紙，幫忙收拾" Nothing
                (Just { emptyEffects | trustDelta = 14 })
                (Just "si_3")
            , opt "先去後場拿拖把" Nothing
                (Just { emptyEffects | trustDelta = 8, staminaDelta = -5 })
                (Just "si_3")
            ]
        , lnE "si_3" (HeroineSpeaker "h_su") "……你手腳挺快的嘛。謝了，這杯我請你。"
            { emptyEffects | trustDelta = 5, grantIntelIds = [ "intel_su_secret" ] }
            Nothing
        ]
    , passiveEv "ev_su_secret" "h_su" "打烊後的街燈" "咖啡廳夜晚・深談" False "loc_cafe"
        { minDay = Just 5, maxDay = Just 15, allowedSlots = [ Evening, Night ], allowedWeathers = [] }
        { emptyPrerequisites | eventIds = [ "ev_su_icebreak" ], requiredIntelIds = [ "intel_su_pref" ] }
        []
        [ ln "ss_1" Narrator "最後一位客人離開，店裡只剩下一盞暖黃的燈。" (Just "ss_2")
        , ch "ss_2"
            [ opt "留下來陪她聊到打烊" Nothing
                (Just { emptyEffects | trustDelta = 16, staminaDelta = -10 })
                (Just "ss_3")
            , opt "幫她洗完最後一批杯子" Nothing
                (Just { emptyEffects | trustDelta = 10, staminaDelta = -5 })
                (Just "ss_3")
            ]
        , lnE "ss_3" (HeroineSpeaker "h_su") "其實……我想攢錢出國學設計，一直沒敢跟人說。"
            { emptyEffects | trustDelta = 6 }
            Nothing
        ]
    , activeEv "ev_su_final" "h_su" "屬於兩人的菜單" "魅力與信任都到位了" False
        { emptyPrerequisites | minTrust = Just 45, requiredStats = { emptyStats | charm = 12 }, eventIds = [ "ev_su_icebreak" ] }
        [ ln "sf_1" (HeroineSpeaker "h_su") "我幫你留了靠窗的位置。三週了，你還是每天都來。" (Just "sf_2")
        , ch "sf_2"
            [ opt "在打烊的燈下向她告白" Nothing
                (Just { emptyEffects | trustDelta = 30, grantFlags = [ "FLAG_EXCLUSIVE_SU" ] })
                (Just "sf_3")
            , opt "約定出國後也保持聯絡" Nothing
                (Just { emptyEffects | trustDelta = 12 })
                (Just "sf_3")
            ]
        , lnE "sf_3" Narrator "她在菜單背面寫下了一句：「下次也一起。」"
            { emptyEffects | trustDelta = 5 }
            Nothing
        ]
    ]


-- 初始遊戲狀態（尚未執行首次解鎖評估）


initialState : GameState
initialState =
    { clock =
        { day = 1
        , maxDay = 21
        , slot = Morning
        , isHoliday = False
        , weather = Cloudy
        , eveningRainChance = 35
        }
    , player =
        { stamina = 100
        , maxStamina = 100
        , money = 1200
        , stats = emptyStats
        , inventory = Dict.empty
        , flags = Set.empty
        }
    , focus =
        { maxSlots = 1
        , slots = [ { slotIndex = 0, heroineId = Just "h_lin", cooldownRemaining = 0 } ]
        }
    , heroines = Dict.fromList (List.map (\h -> ( h.id, h )) heroines)
    , locations = Dict.fromList (List.map (\l -> ( l.id, l )) locations)
    , events = Dict.fromList (List.map (\e -> ( eventIdOf e, e )) events)
    , intels = Dict.fromList (List.map (\i -> ( i.id, i )) intels)
    , activeDialogue = Nothing
    , lastSettlement = Nothing
    , endingResult = Nothing
    , dailySupplyUses = Dict.empty
    , currentLocationId = "loc_library"
    , rngSeed = 20261227
    }
