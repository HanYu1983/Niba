module Domain.Save exposing
    ( SaveSlotEntry
    , SaveStore
    , emptyStore
    , slotCount
    , encodePayload
    , decodeStore
    , entryAt
    , lastEntry
    , summaryOf
    )

import Dict
import Domain.Engine as Engine
import Domain.JsonCodec as JsonCodec
import Domain.Types exposing (GameState)
import Json.Decode as Decode exposing (Decoder, Value)
import Json.Encode as Encode


{-| 記憶槽位數量（對應 index.html 的 SAVE_SLOT_COUNT）。
-}
slotCount : Int
slotCount =
    3


type alias SaveSlotEntry =
    { slot : Int
    , savedAt : String
    , state : GameState
    }


type alias SaveStore =
    { lastSlot : Maybe Int
    , entries : List SaveSlotEntry
    }


emptyStore : SaveStore
emptyStore =
    { lastSlot = Nothing, entries = [] }


{-| 送給 JS 寫入 localStorage 的內容：槽位編號 + 完整 GameState。
    JS 會補上 savedAt（ISO 時間）與 version 後字串化儲存。
-}
encodePayload : Int -> GameState -> Value
encodePayload slot state =
    Encode.object
        [ ( "slot", Encode.int slot )
        , ( "state", JsonCodec.encodeGameState state )
        ]


{-| 解碼 JS 回傳的 { lastSlot, slots: [ { slot, savedAt, state } ] }。
    單一槽位若資料毀損或版本不合就略過，不影響其他槽位。
-}
decodeStore : Decoder SaveStore
decodeStore =
    Decode.map2
        (\lastSlot entries ->
            { lastSlot = lastSlot
            , entries = List.filterMap identity entries
            }
        )
        (Decode.field "lastSlot" (Decode.maybe Decode.int))
        (Decode.field "slots" (Decode.list decodeEntry))


decodeEntry : Decoder (Maybe SaveSlotEntry)
decodeEntry =
    Decode.map3
        (\slot savedAt state ->
            Maybe.map
                (\s ->
                    { slot = slot
                    , savedAt = savedAt
                    , state = s
                    }
                )
                state
        )
        (Decode.field "slot" Decode.int)
        (Decode.maybe (Decode.field "savedAt" Decode.string)
            |> Decode.map (Maybe.withDefault "")
        )
        (Decode.maybe (Decode.field "state" JsonCodec.decodeGameState))


entryAt : Int -> SaveStore -> Maybe SaveSlotEntry
entryAt slot store =
    store.entries
        |> List.filter (\e -> e.slot == slot)
        |> List.head


lastEntry : SaveStore -> Maybe SaveSlotEntry
lastEntry store =
    case store.lastSlot of
        Nothing ->
            Nothing

        Just slot ->
            entryAt slot store


{-| 槽位預覽摘要：天數、時段、金錢與三位女主信任度。
-}
summaryOf : SaveSlotEntry -> String
summaryOf entry =
    let
        s =
            entry.state

        trustText =
            s.heroines
                |> Dict.values
                |> List.map (\h -> Engine.displayName s h ++ " " ++ String.fromInt h.trust)
                |> String.join "・"
    in
    "第 "
        ++ String.fromInt s.clock.day
        ++ " / "
        ++ String.fromInt s.clock.maxDay
        ++ " 天・"
        ++ Engine.slotLabel s.clock.slot
        ++ "　¥"
        ++ String.fromInt s.player.money
        ++ "　"
        ++ trustText
