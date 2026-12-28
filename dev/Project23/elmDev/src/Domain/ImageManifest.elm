module Domain.ImageManifest exposing
    ( ImageManifest
    , empty
    , decode
    , avatarUrl
    , standUrl
    , sceneUrl
    , eventUrl
    , itemUrl
    , textureUrl
    )

import Dict exposing (Dict)
import Json.Decode as Decode exposing (Decoder)


-- 對應 public/assets/image-manifest.json
-- 只取 UI 需要的圖片路徑；prompt 等欄位不進 UI。


type alias ImageManifest =
    { avatars : Dict String String
    , stands : Dict String String
    , scenes : Dict String String
    , events : Dict String String
    , items : Dict String String
    , textures : Dict String String
    }


empty : ImageManifest
empty =
    { avatars = Dict.empty
    , stands = Dict.empty
    , scenes = Dict.empty
    , events = Dict.empty
    , items = Dict.empty
    , textures = Dict.empty
    }


decode : Decoder ImageManifest
decode =
    Decode.map5
        (\heroines scenes events items textures ->
            { avatars = Dict.fromList (List.map (\h -> ( h.id, h.avatar )) heroines)
            , stands = Dict.fromList (List.map (\h -> ( h.id, h.stand )) heroines)
            , scenes = scenes
            , events = events
            , items = items
            , textures = textures
            }
        )
        (Decode.field "heroines" (Decode.list decodeHeroine))
        (decodePathDict "scenes")
        (Decode.maybe (decodePathDict "events")
            |> Decode.map (Maybe.withDefault Dict.empty)
        )
        (decodePathDict "items")
        (Decode.maybe (decodePathDict "textures")
            |> Decode.map (Maybe.withDefault Dict.empty)
        )


type alias HeroineImage =
    { id : String
    , avatar : String
    , stand : String
    }


decodeHeroine : Decoder HeroineImage
decodeHeroine =
    Decode.map3 HeroineImage
        (Decode.field "id" Decode.string)
        (Decode.at [ "avatar", "path" ] Decode.string)
        (Decode.at [ "stand", "path" ] Decode.string)


decodePathDict : String -> Decoder (Dict String String)
decodePathDict field =
    Decode.field field (Decode.list decodePathEntry)
        |> Decode.map
            (List.filterMap
                (\s ->
                    case s.path of
                        Just p ->
                            Just ( s.id, p )

                        Nothing ->
                            Nothing
                )
                >> Dict.fromList
            )


type alias PathEntry =
    { id : String
    , path : Maybe String
    }


decodePathEntry : Decoder PathEntry
decodePathEntry =
    Decode.map2 PathEntry
        (Decode.field "id" Decode.string)
        (Decode.maybe (Decode.field "path" Decode.string))


-- 圖片路徑（相對 index.html）


assetUrl : String -> String
assetUrl relPath =
    "./assets/" ++ relPath


avatarUrl : ImageManifest -> String -> Maybe String
avatarUrl manifest heroineId =
    Dict.get heroineId manifest.avatars |> Maybe.map assetUrl


standUrl : ImageManifest -> String -> Maybe String
standUrl manifest heroineId =
    Dict.get heroineId manifest.stands |> Maybe.map assetUrl


sceneUrl : ImageManifest -> String -> Maybe String
sceneUrl manifest locationId =
    Dict.get locationId manifest.scenes |> Maybe.map assetUrl


eventUrl : ImageManifest -> String -> Maybe String
eventUrl manifest eventId =
    Dict.get eventId manifest.events |> Maybe.map assetUrl


itemUrl : ImageManifest -> String -> Maybe String
itemUrl manifest itemId =
    Dict.get itemId manifest.items |> Maybe.map assetUrl


textureUrl : ImageManifest -> String -> Maybe String
textureUrl manifest textureId =
    Dict.get textureId manifest.textures |> Maybe.map assetUrl
