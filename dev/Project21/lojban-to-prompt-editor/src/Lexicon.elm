module Lexicon exposing
    ( LexiconEntry, entries, categoryOrder, categoryLabel
    , entryFor, isKnown, renderEn, renderLojban, slotNames
    )

{-| 預設邏輯語視覺分鏡詞庫（28 個高頻 gismu），
對齊 doc/v1.md 的 DEFAULT_LEXICON：slots 定義、分類、stateHints、
以及 renderEn / renderLojban 的英文與邏輯語渲染。
-}

import Dict exposing (Dict)


type alias LexiconEntry =
    { selbri : String
    , zh : String
    , category : String
    , slots : List ( String, String )
    , stateHints : List String
    }


entries : List LexiconEntry
entries =
    [ -- 移動與位置
      { selbri = "klama"
      , zh = "前往／移動"
      , category = "motion"
      , slots = [ ( "x1", "移動者" ), ( "x2", "目的地" ), ( "x3", "出發地" ), ( "x4", "路線" ), ( "x5", "交通工具" ) ]
      , stateHints = []
      }
    , { selbri = "xruti"
      , zh = "返回／折返"
      , category = "motion"
      , slots = [ ( "x1", "返回者" ), ( "x2", "返回目標" ), ( "x3", "起點" ) ]
      , stateHints = []
      }
    , { selbri = "klaji"
      , zh = "走／步行"
      , category = "motion"
      , slots = [ ( "x1", "步行者" ), ( "x2", "路徑／地面" ) ]
      , stateHints = []
      }
    , { selbri = "bajra"
      , zh = "跑／奔跑"
      , category = "motion"
      , slots = [ ( "x1", "奔跑者" ), ( "x2", "路徑" ), ( "x3", "步態" ) ]
      , stateHints = []
      }

    -- 空間
    , { selbri = "cpana"
      , zh = "位於上方／覆蓋"
      , category = "spatial"
      , slots = [ ( "x1", "上方物體" ), ( "x2", "支撐面" ), ( "x3", "接觸點" ) ]
      , stateHints = []
      }

    -- 姿態與身體動作
    , { selbri = "sanli"
      , zh = "站立／站起"
      , category = "posture"
      , slots = [ ( "x1", "站立者" ), ( "x2", "支撐面" ) ]
      , stateHints = []
      }
    , { selbri = "zutse"
      , zh = "坐下／就座"
      , category = "posture"
      , slots = [ ( "x1", "就座者" ), ( "x2", "座椅／平面" ) ]
      , stateHints = []
      }
    , { selbri = "vreta"
      , zh = "躺臥／倚靠"
      , category = "posture"
      , slots = [ ( "x1", "躺臥者" ), ( "x2", "支撐物" ) ]
      , stateHints = []
      }
    , { selbri = "catlu"
      , zh = "注視／望向"
      , category = "gaze"
      , slots = [ ( "x1", "注視者" ), ( "x2", "注視目標" ), ( "x3", "視線方向" ) ]
      , stateHints = []
      }
    , { selbri = "viska"
      , zh = "看見／察覺"
      , category = "perception"
      , slots = [ ( "x1", "觀看者" ), ( "x2", "被看見事物" ), ( "x3", "觀測條件" ) ]
      , stateHints = []
      }
    , { selbri = "zgana"
      , zh = "觀察／盯梢"
      , category = "perception"
      , slots = [ ( "x1", "觀察者" ), ( "x2", "被觀察事件或物" ) ]
      , stateHints = []
      }
    , { selbri = "tirxu"
      , zh = "推開／推向"
      , category = "manipulation"
      , slots = [ ( "x1", "推動者" ), ( "x2", "被推物" ), ( "x3", "方向" ) ]
      , stateHints = []
      }
    , { selbri = "radno"
      , zh = "拉／拽"
      , category = "manipulation"
      , slots = [ ( "x1", "拉扯者" ), ( "x2", "被拉物" ), ( "x3", "方向" ) ]
      , stateHints = []
      }

    -- 物件操作與狀態變更
    , { selbri = "lebna"
      , zh = "拿起／抓起"
      , category = "manipulation"
      , slots = [ ( "x1", "抓起者" ), ( "x2", "物品" ), ( "x3", "來源位置" ) ]
      , stateHints = [ "prop_in_hand" ]
      }
    , { selbri = "punji"
      , zh = "放置／放下"
      , category = "manipulation"
      , slots = [ ( "x1", "放置者" ), ( "x2", "物品" ), ( "x3", "放置位置" ) ]
      , stateHints = [ "prop_in_hand" ]
      }
    , { selbri = "dunda"
      , zh = "給予／遞交"
      , category = "interaction"
      , slots = [ ( "x1", "給予者" ), ( "x2", "物品" ), ( "x3", "接收者" ) ]
      , stateHints = []
      }
    , { selbri = "dasni"
      , zh = "穿戴／穿上"
      , category = "wardrobe"
      , slots = [ ( "x1", "穿戴者" ), ( "x2", "衣物" ), ( "x3", "內搭／部位" ) ]
      , stateHints = [ "wardrobe" ]
      }
    , { selbri = "kargau"
      , zh = "開關／操控"
      , category = "manipulation"
      , slots = [ ( "x1", "操作者" ), ( "x2", "裝置／門／抽屜" ), ( "x3", "操作方式" ) ]
      , stateHints = [ "drawer_state", "door_state" ]
      }
    , { selbri = "tcidu"
      , zh = "閱讀／檢視"
      , category = "action"
      , slots = [ ( "x1", "閱讀者" ), ( "x2", "文本／書頁" ), ( "x3", "來源" ) ]
      , stateHints = []
      }
    , { selbri = "ciska"
      , zh = "書寫／紀錄"
      , category = "action"
      , slots = [ ( "x1", "書寫者" ), ( "x2", "內容" ), ( "x3", "載體" ), ( "x4", "工具" ) ]
      , stateHints = []
      }
    , { selbri = "sisti"
      , zh = "停止／停下"
      , category = "state"
      , slots = [ ( "x1", "主體" ), ( "x2", "停止的動作或物" ) ]
      , stateHints = []
      }

    -- 對話與人際互動
    , { selbri = "tavla"
      , zh = "交談／說話"
      , category = "dialogue"
      , slots = [ ( "x1", "說話者" ), ( "x2", "內容／台詞" ), ( "x3", "對象" ), ( "x4", "語氣／媒介" ) ]
      , stateHints = []
      }
    , { selbri = "cusku"
      , zh = "宣告／表達台詞"
      , category = "dialogue"
      , slots = [ ( "x1", "表達者" ), ( "x2", "引語" ), ( "x3", "聽者" ), ( "x4", "媒介" ) ]
      , stateHints = []
      }
    , { selbri = "tirna"
      , zh = "聽見／接聽"
      , category = "perception"
      , slots = [ ( "x1", "聽者" ), ( "x2", "聲音／通話" ), ( "x3", "聲源" ) ]
      , stateHints = []
      }
    , { selbri = "ganse"
      , zh = "感應／起雞皮疙瘩"
      , category = "perception"
      , slots = [ ( "x1", "感受者" ), ( "x2", "刺激來源" ) ]
      , stateHints = []
      }
    , { selbri = "spofu"
      , zh = "滑落／碎裂"
      , category = "event"
      , slots = [ ( "x1", "受損或掉落物" ), ( "x2", "原因／施力者" ) ]
      , stateHints = []
      }
    , { selbri = "carvi"
      , zh = "下雨／降雨"
      , category = "weather"
      , slots = [ ( "x1", "降雨區域" ), ( "x2", "雨勢／形態" ) ]
      , stateHints = []
      }
    , { selbri = "gusni"
      , zh = "照亮／光線變化"
      , category = "lighting"
      , slots = [ ( "x1", "光源" ), ( "x2", "被照亮區域" ) ]
      , stateHints = []
      }
    ]


categoryOrder : List String
categoryOrder =
    [ "motion"
    , "spatial"
    , "posture"
    , "gaze"
    , "perception"
    , "manipulation"
    , "interaction"
    , "wardrobe"
    , "action"
    , "state"
    , "dialogue"
    , "event"
    , "weather"
    , "lighting"
    ]


categoryLabel : String -> String
categoryLabel cat =
    case cat of
        "motion" ->
            "移動與位置"

        "spatial" ->
            "空間關係"

        "posture" ->
            "姿態與身體動作"

        "gaze" ->
            "注視"

        "perception" ->
            "感知"

        "manipulation" ->
            "物件操作"

        "interaction" ->
            "人際互動"

        "wardrobe" ->
            "服裝"

        "action" ->
            "日常動作"

        "state" ->
            "狀態"

        "dialogue" ->
            "對話"

        "event" ->
            "事件"

        "weather" ->
            "天氣"

        "lighting" ->
            "光線"

        _ ->
            cat


entryFor : String -> Maybe LexiconEntry
entryFor selbri =
    entries
        |> List.filter (\e -> e.selbri == selbri)
        |> List.head


isKnown : String -> Bool
isKnown selbri =
    case entryFor selbri of
        Just _ ->
            True

        Nothing ->
            False


slotNames : String -> List String
slotNames selbri =
    case entryFor selbri of
        Just e ->
            List.map Tuple.first e.slots

        Nothing ->
            [ "x1", "x2", "x3", "x4" ]



-- ============================================================
-- Rendering
-- ============================================================


v : Dict String String -> String -> String -> String
v slots key def =
    case Dict.get key slots of
        Just s ->
            if String.isEmpty s then
                def

            else
                s

        Nothing ->
            def


opt : Dict String String -> String -> String -> String -> String
opt slots key prefix suffix =
    case Dict.get key slots of
        Just s ->
            if String.isEmpty s then
                ""

            else
                prefix ++ s ++ suffix

        Nothing ->
            ""


renderEn : String -> Dict String String -> String -> String -> String
renderEn selbri slots motion op =
    let
        x1 def =
            v slots "x1" def

        x2 def =
            v slots "x2" def

        x3 def =
            v slots "x3" def

        x4 def =
            v slots "x4" def

        x5 def =
            v slots "x5" def
    in
    case selbri of
        "klama" ->
            x1 "subject"
                ++ " moving"
                ++ opt slots "x2" " toward " ""
                ++ opt slots "x3" " from " ""
                ++ opt slots "x4" " along " ""
                ++ opt slots "x5" " by " ""

        "xruti" ->
            x1 "subject" ++ " turning back" ++ opt slots "x2" " toward " ""

        "klaji" ->
            x1 "subject" ++ " walking" ++ opt slots "x2" " across " ""

        "bajra" ->
            x1 "subject" ++ " running" ++ opt slots "x2" " along " ""

        "cpana" ->
            x1 "object" ++ " resting on " ++ x2 "surface"

        "sanli" ->
            x1 "subject" ++ " standing up" ++ opt slots "x2" " on " ""

        "zutse" ->
            x1 "subject" ++ " sitting" ++ opt slots "x2" " on " ""

        "vreta" ->
            x1 "subject" ++ " lying or leaning on " ++ x2 "surface"

        "catlu" ->
            x1 "subject" ++ " looking" ++ opt slots "x2" " at " "" ++ opt slots "x3" " toward " ""

        "viska" ->
            x1 "subject" ++ " seeing " ++ x2 "scene"

        "zgana" ->
            x1 "subject" ++ " observing " ++ x2 "target"

        "tirxu" ->
            x1 "subject" ++ " pushing " ++ x2 "object" ++ opt slots "x3" " toward " ""

        "radno" ->
            x1 "subject" ++ " pulling " ++ x2 "object" ++ opt slots "x3" " " ""

        "lebna" ->
            x1 "subject" ++ " grabbing " ++ x2 "object" ++ opt slots "x3" " from " ""

        "punji" ->
            x1 "subject"
                ++ " "
                ++ (if motion == "slam" then
                        "slamming"

                    else
                        "placing"
                   )
                ++ " "
                ++ x2 "object"
                ++ opt slots "x3" " onto " ""

        "dunda" ->
            x1 "subject" ++ " handing " ++ x2 "item" ++ opt slots "x3" " to " ""

        "dasni" ->
            x1 "subject" ++ " slipping " ++ x2 "garment" ++ " on" ++ opt slots "x3" " over " ""

        "kargau" ->
            x1 "subject"
                ++ " "
                ++ (if op == "open" then
                        "pulling open"

                    else if op == "close" then
                        "closing"

                    else
                        "operating"
                   )
                ++ " "
                ++ x2 "object"

        "tcidu" ->
            x1 "subject" ++ " reading " ++ x2 "text"

        "ciska" ->
            x1 "subject" ++ " writing " ++ x2 "notes" ++ opt slots "x3" " on " ""

        "sisti" ->
            x1 "subject" ++ " stopping " ++ x2 "motion"

        "tavla" ->
            x1 "subject"
                ++ " speaking"
                ++ opt slots "x3" " to " ""
                ++ opt slots "x4" " (" ")"
                ++ opt slots "x2" " saying " ""

        "cusku" ->
            x1 "subject" ++ " uttering " ++ x2 "line" ++ opt slots "x3" " toward " ""

        "tirna" ->
            x1 "subject" ++ " listening to " ++ x2 "sound"

        "ganse" ->
            x1 "subject" ++ " reacting to " ++ x2 "stimulus"

        "spofu" ->
            x1 "object" ++ " slipping or breaking" ++ opt slots "x2" " from " ""

        "carvi" ->
            "rain"
                ++ opt slots "x2" " (" ")"
                ++ " pouring"
                ++ opt slots "x1" " over " ""

        "gusni" ->
            x1 "light" ++ " illuminating " ++ x2 "scene"

        _ ->
            if String.isEmpty selbri then
                x1 "subject" ++ " " ++ x2 ""

            else
                (x1 "subject" ++ " " ++ selbri ++ " " ++ x2 "") |> String.trim


loj : Dict String String -> String -> String
loj slots key =
    case Dict.get key slots of
        Just s ->
            s

        Nothing ->
            ""


zoE : Dict String String -> String -> String
zoE slots key =
    let
        s =
            loj slots key
    in
    if String.isEmpty s then
        "zo'e"

    else
        s


renderLojban : String -> Dict String String -> String
renderLojban selbri slots =
    let
        x1 =
            zoE slots "x1"

        x2 =
            zoE slots "x2"

        rawX1 =
            loj slots "x1"

        rawX2 =
            loj slots "x2"

        x1r def =
            if String.isEmpty rawX1 then
                def

            else
                rawX1

        joinTrim parts =
            parts |> List.filter (not << String.isEmpty) |> String.join " "
    in
    case selbri of
        "klama" ->
            joinTrim [ x1, "klama", x2, loj slots "x3" ]

        "xruti" ->
            joinTrim [ x1, "xruti", rawX2 ]

        "klaji" ->
            joinTrim [ x1, "klaji", rawX2 ]

        "bajra" ->
            joinTrim [ x1, "bajra", rawX2 ]

        "cpana" ->
            joinTrim [ x1, "cpana", x2 ]

        "sanli" ->
            joinTrim [ x1, "sanli" ]

        "zutse" ->
            joinTrim [ x1, "zutse", rawX2 ]

        "vreta" ->
            joinTrim [ x1, "vreta", rawX2 ]

        "catlu" ->
            joinTrim [ x1, "catlu", rawX2 ]

        "viska" ->
            joinTrim [ x1, "viska", x2 ]

        "zgana" ->
            joinTrim [ x1, "zgana", x2 ]

        "tirxu" ->
            joinTrim [ x1, "tirxu", x2 ]

        "radno" ->
            joinTrim [ x1, "radno", x2 ]

        "lebna" ->
            joinTrim [ x1, "lebna", x2 ]

        "punji" ->
            joinTrim [ x1, "punji", x2, loj slots "x3" ]

        "dunda" ->
            joinTrim [ x1, "dunda", x2, loj slots "x3" ]

        "dasni" ->
            joinTrim [ x1, "dasni", x2 ]

        "kargau" ->
            joinTrim [ x1, "kargau", x2 ]

        "tcidu" ->
            joinTrim [ x1, "tcidu", x2 ]

        "ciska" ->
            joinTrim [ x1, "ciska", x2 ]

        "sisti" ->
            joinTrim [ x1r "zo'e", "sisti", rawX2 ]

        "tavla" ->
            joinTrim [ x1r "zo'e", "tavla", rawX2 ]

        "cusku" ->
            joinTrim [ x1, "cusku", x2 ]

        "tirna" ->
            joinTrim [ x1, "tirna", x2 ]

        "ganse" ->
            joinTrim [ x1, "ganse", x2 ]

        "spofu" ->
            joinTrim [ x1r "zo'e", "spofu" ]

        "carvi" ->
            joinTrim [ "carvi", rawX1 ]

        "gusni" ->
            joinTrim [ x1, "gusni", x2 ]

        _ ->
            joinTrim [ x1r "zo'e", selbri, rawX2 ]
