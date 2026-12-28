module Stage.Script exposing
    ( Script
    , CastMember
    , Beat(..)
    , LineBeatData
    , ChoiceBeatData
    , ChoiceOption
    , BranchBeatData
    , Speaker(..)
    , Flow(..)
    , MotionCue
    , MotionKind(..)
    , VarOp(..)
    , Condition(..)
    , beatId
    , castMember
    , findBeatIndex
    , motionName
    , motionLabel
    , speakerLabel
    )

{-| 舞台播放器的輸入格式（純資料，不依賴任何遊戲規則）。

這個格式是「劇本」與「播放器」之間的唯一介面：
- 遊戲端的劇本（DialogueNode 節點圖）由轉換層（Contract.StageAdapter）臨時轉換成 `Script`；
- 播放器（Stage.Player）只認得 `Script`，不認得 GameState、Engine、角色好感度或事件狀態。

格式刻意保留與遊戲無關的通用舞台語彙：
- 台詞節點可帶 `expression`（情緒字串）與 `motions`（預先定義好的圖像動作）；
- 選項節點可帶每個選項的可用狀態（反灰原因）與變數操作；
- 分歧節點以 `Condition` 對腳本變數求值（旗標、信任度等在轉換時被映射成變數）。

@docs Script, CastMember, Beat, LineBeatData, ChoiceBeatData, ChoiceOption, BranchBeatData
@docs Speaker, Flow, MotionCue, MotionKind, VarOp, Condition
@docs beatId, castMember, findBeatIndex, motionName, motionLabel, speakerLabel

-}

import Dict exposing (Dict)


{-| 一段可直接交給播放器播放的劇本。
-}
type alias Script =
    { id : String
    , title : String
    , backdropUrl : Maybe String
    , cast : List CastMember
    , initialVars : Dict String Int
    , beats : List Beat
    }


{-| 舞台上的角色（立繪與大頭像 URL 由外部解析好後傳入）。
-}
type alias CastMember =
    { id : String
    , name : String
    , standUrl : Maybe String
    , avatarUrl : Maybe String
    }


{-| 台詞的說話者：旁白 / 玩家 / 主角內心戲 / 某位角色。
-}
type Speaker
    = Narrator
    | Player
    | InnerThought
    | Character String


{-| 播放完一個 beat 之後的流向。
-}
type Flow
    = NextBeat
    | Goto String
    | FlowEnd


{-| 預先定義好的圖像動作（對應 CSS 動畫 preset）。
-}
type MotionKind
    = Jump
    | Shake
    | Bob
    | Nod
    | Sink
    | Recoil
    | LeanIn
    | Sway
    | Pop


{-| 對某位角色下達一個動作指令。
-}
type alias MotionCue =
    { actor : String
    , motion : MotionKind
    }


{-| 選項被選中時對腳本變數的操作。
-}
type VarOp
    = SetVar String
    | ClearVar String
    | AddVar String Int


{-| 分歧條件的宣告式描述。
-}
type Condition
    = HasVar String
    | AllVars (List String)
    | VarAtLeast String Int
    | AllOf (List Condition)
    | AlwaysTrue


type Beat
    = LineBeat LineBeatData
    | ChoiceBeat ChoiceBeatData
    | BranchBeat BranchBeatData


type alias LineBeatData =
    { id : String
    , speaker : Speaker
    , expression : Maybe String
    , sfx : Maybe String
    , text : String
    , motions : List MotionCue
    , next : Flow
    }


type alias ChoiceBeatData =
    { id : String
    , prompt : Maybe String
    , options : List ChoiceOption
    }


type alias ChoiceOption =
    { index : Int
    , label : String
    , enabled : Bool
    , lockReason : Maybe String
    , vars : List VarOp
    , next : Flow
    }


type alias BranchBeatData =
    { id : String
    , condition : Condition
    , trueNext : Flow
    , falseNext : Flow
    }


beatId : Beat -> String
beatId beat =
    case beat of
        LineBeat b ->
            b.id

        ChoiceBeat b ->
            b.id

        BranchBeat b ->
            b.id


castMember : String -> Script -> Maybe CastMember
castMember id script =
    script.cast
        |> List.filter (\member -> member.id == id)
        |> List.head


speakerLabel : Script -> Speaker -> String
speakerLabel script speaker =
    case speaker of
        Narrator ->
            "旁白"

        Player ->
            "你"

        InnerThought ->
            "我・心聲"

        Character id ->
            Maybe.withDefault id (Maybe.map .name (castMember id script))


findBeatIndex : String -> Script -> Maybe Int
findBeatIndex id script =
    script.beats
        |> List.indexedMap Tuple.pair
        |> List.filter (\( _, beat ) -> beatId beat == id)
        |> List.head
        |> Maybe.map Tuple.first


{-| 動作的 CSS 名稱（對應 `.motion-<name>` class 與 keyframes）。
-}
motionName : MotionKind -> String
motionName motion =
    case motion of
        Jump ->
            "jump"

        Shake ->
            "shake"

        Bob ->
            "bob"

        Nod ->
            "nod"

        Sink ->
            "sink"

        Recoil ->
            "recoil"

        LeanIn ->
            "leanin"

        Sway ->
            "sway"

        Pop ->
            "pop"


{-| 動作的中文說明（測試頁／除錯用）。
-}
motionLabel : MotionKind -> String
motionLabel motion =
    case motion of
        Jump ->
            "生氣跳一下"

        Shake ->
            "緊張發抖"

        Bob ->
            "開心輕晃"

        Nod ->
            "點頭"

        Sink ->
            "沮喪下沉"

        Recoil ->
            "驚訝後仰"

        LeanIn ->
            "傾身靠近"

        Sway ->
            "得意搖擺"

        Pop ->
            "強調放大"
