module Domain.Data exposing
    ( GameData
    , decodeGameData
    , initialStateFromData
    )

import Dict exposing (Dict)
import Domain.JsonCodec as JsonCodec
import Domain.Types exposing (..)
import Json.Decode as Decode


type alias GameData =
    JsonCodec.GameData


decodeGameData : Decode.Decoder GameData
decodeGameData =
    JsonCodec.decodeGameData


-- 資料由 public/assets/game-data.json 載入，透過 JsonCodec 解碼為 GameData。
-- 此模組只負責將解碼後的資料組裝成 GameState 的初始狀態。


initialStateFromData : GameData -> GameState
initialStateFromData data =
    { clock = data.clock
    , player = data.player
    , focus = data.focus
    , heroines = Dict.fromList (List.map (\h -> ( h.id, h )) data.heroines)
    , locations = Dict.fromList (List.map (\l -> ( l.id, l )) data.locations)
    , events = Dict.fromList (List.map (\e -> ( eventIdOf e, e )) data.events)
    , intels = Dict.fromList (List.map (\i -> ( i.id, i )) data.intels)
    , activeDialogue = Nothing
    , lastSettlement = Nothing
    , endingResult = Nothing
    , dailySupplyUses = Dict.empty
    , currentLocationId = data.currentLocationId
    , rngSeed = data.rngSeed
    , itemNames = data.itemNames
    , actionCounts = Dict.empty
    }
