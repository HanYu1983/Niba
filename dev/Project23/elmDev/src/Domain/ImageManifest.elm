module Domain.ImageManifest exposing
    ( ImageManifest
    , empty
    , decode
    , avatarUrl
    , standUrl
    , sceneUrl
    )

import Dict exposing (Dict)
import Json.Decode as Decode exposing (Decoder)


-- 對應 public/assets/image-manifest.json
-- 只取 UI 需要的圖片路徑；prompt 等欄位不進 UI。


type alias ImageManifest =
    { avatars : Dict String String
    , stands : Dict String String
    , scenes : Dict String String
    }


empty : ImageManifest
empty =
    { avatars = Dict.empty
    , stands = Dict.empty
    , scenes = Dict.empty
    }


decode : Decoder ImageManifest
decode =
    Decode.map2
        (\heroines scenes ->
            { avatars = Dict.fromList (List.map (\h -> ( h.id, h.avatar )) heroines)
            , stands = Dict.fromList (List.map (\h -> ( h.id, h.stand )) heroines)
            , scenes = scenes
            }
        )
        (Decode.field "heroines" (Decode.list decodeHeroine))
        (Decode.field "scenes" (Decode.list decodeScene)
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


type alias SceneImage =
    { id : String
    , path : Maybe String
    }


decodeScene : Decoder SceneImage
decodeScene =
    Decode.map2 SceneImage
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
