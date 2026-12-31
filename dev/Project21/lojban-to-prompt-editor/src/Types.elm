module Types exposing
    ( Project, Reference, SlotValue, Action, Camera, AudioBinding, OnScreenText, StateEffect
    , GlobalConstraints, AudioTrack, Beat, ShotAst
    , emptySlot, emptyCamera, emptyGlobalConstraints, emptyAudioTrack, emptyBeat, emptyAction, newShot
    , decodeProject, decodeShot, encodeProjectJ, encodeShotJ, encodeSlotJ, encodeActionJ, encodeBeatJ
    , slotSummary, isAudioRefKey, defaultProjectTitle
    )

{-| 資料結構與 JSON 編解碼。

JSON 形狀對齊 doc/v1.md 的 AST 規範：
  - references / lexicon / shots
  - slot value: ref | ref_slot | quote | attr | entity
  - beat: camera / actions / audio_binding / on_screen_text / lips_closed / state_effects

-}

import Dict exposing (Dict)
import Json.Decode as D
import JsonUtil exposing (JVal(..))


defaultProjectTitle : String
defaultProjectTitle =
    "未命名專案"


type alias Project =
    { title : String
    , references : List Reference
    , shots : List ShotAst
    }


type alias Reference =
    { id : String
    , ref_type : String
    , name : String
    , prompt : String
    }


{-| 槽位值。以 kind 判別："empty" | "ref" | "ref_slot" | "quote" | "attr" | "entity"。
motion / op 為動作修飾欄位（punji 的 x3.motion、kargau 的 x2.op），與原 JS 編譯器相容。
-}
type alias SlotValue =
    { kind : String
    , target : String
    , from_beat : String
    , action_index : Int
    , slot : String
    , text : String
    , lang : String
    , en : String
    , lojban : String
    , attrs : List String
    , motion : String
    , op : String
    }


emptySlot : SlotValue
emptySlot =
    { kind = "empty"
    , target = ""
    , from_beat = ""
    , action_index = 0
    , slot = ""
    , text = ""
    , lang = "zh"
    , en = ""
    , lojban = ""
    , attrs = []
    , motion = ""
    , op = ""
    }


type alias Action =
    { selbri : String
    , connector : String
    , slots : Dict String SlotValue
    }


emptyAction : Action
emptyAction =
    { selbri = "sanli"
    , connector = ""
    , slots = Dict.empty
    }


type alias Camera =
    { framing : String
    , movement : String
    }


emptyCamera : Camera
emptyCamera =
    { framing = "Medium shot"
    , movement = "static"
    }


type alias AudioBinding =
    { speaker_ref : String
    , voice_ref : String
    }


type alias OnScreenText =
    { text : String
    , render_mode : String
    }


type alias StateEffect =
    { target : String
    , field : String
    , value : String
    }


type alias GlobalConstraints =
    { clean_frame_prefix : String
    , style : String
    , lighting : String
    }


emptyGlobalConstraints : GlobalConstraints
emptyGlobalConstraints =
    { clean_frame_prefix = "no subtitles or overlays."
    , style = "35mm realistic film still"
    , lighting = "soft natural light"
    }


type alias AudioTrack =
    { soundscape : String
    , accent_rule : String
    , music_prompt : String
    , music_duration : Float
    }


emptyAudioTrack : AudioTrack
emptyAudioTrack =
    { soundscape = ""
    , accent_rule = ""
    , music_prompt = ""
    , music_duration = 0
    }


type alias Beat =
    { beat_id : String
    , time_range : String
    , camera : Camera
    , location_ref : Maybe String
    , actions : List Action
    , audio_binding : Maybe AudioBinding
    , on_screen_text : Maybe OnScreenText
    , lips_closed : Bool
    , state_effects : List StateEffect
    }


emptyBeat : Beat
emptyBeat =
    { beat_id = "beat_1"
    , time_range = "00:00-00:02"
    , camera = emptyCamera
    , location_ref = Nothing
    , actions = []
    , audio_binding = Nothing
    , on_screen_text = Nothing
    , lips_closed = False
    , state_effects = []
    }


type alias ShotAst =
    { shot_id : String
    , duration_sec : Float
    , refs : List ( String, String )
    , initial_states : Dict String (Dict String String)
    , global_constraints : GlobalConstraints
    , beats : List Beat
    , audio_track : AudioTrack
    }


newShot : String -> List ( String, String ) -> ShotAst
newShot shotId refs =
    { shot_id = shotId
    , duration_sec = 8
    , refs = refs
    , initial_states = Dict.empty
    , global_constraints = emptyGlobalConstraints
    , beats = [ { emptyBeat | beat_id = "beat_1", time_range = "00:00-00:04" } ]
    , audio_track = emptyAudioTrack
    }


isAudioRefKey : String -> Bool
isAudioRefKey refKey =
    String.startsWith "audio_" refKey


slotSummary : Dict String String -> SlotValue -> String
slotSummary subjectTags sv =
    case sv.kind of
        "ref" ->
            case Dict.get sv.target subjectTags of
                Just tag ->
                    tag ++ " " ++ sv.target

                Nothing ->
                    sv.target

        "ref_slot" ->
            "ri ← " ++ sv.from_beat ++ ":" ++ String.fromInt sv.action_index ++ ":" ++ sv.slot

        "quote" ->
            "\"" ++ sv.text ++ "\""

        "attr" ->
            sv.en

        "entity" ->
            if String.isEmpty sv.en then
                sv.lojban

            else if List.isEmpty sv.attrs then
                sv.en

            else
                sv.en ++ " (" ++ String.join ", " sv.attrs ++ ")"

        _ ->
            ""



-- ============================================================
-- Decoders
-- ============================================================


andMap : D.Decoder a -> D.Decoder (a -> b) -> D.Decoder b
andMap =
    D.map2 (|>)


withDefault : String -> D.Decoder a -> a -> D.Decoder a
withDefault name dec def =
    D.oneOf
        [ D.field name dec
        , D.succeed def
        ]


maybeField : String -> D.Decoder a -> D.Decoder (Maybe a)
maybeField name dec =
    D.oneOf
        [ D.field name (D.nullable dec)
        , D.succeed Nothing
        ]


lenientString : D.Decoder String
lenientString =
    D.oneOf
        [ D.string
        , D.int |> D.map String.fromInt
        , D.float |> D.map String.fromFloat
        , D.bool |> D.map (\b -> if b then "true" else "false")
        , D.null ""
        ]


lenientNumber : D.Decoder Float
lenientNumber =
    D.oneOf
        [ D.float
        , D.int |> D.map toFloat
        , D.string |> D.map (\s -> String.toFloat s |> Maybe.withDefault 0)
        ]


nullableString : D.Decoder String
nullableString =
    D.oneOf
        [ D.string
        , D.null ""
        ]


decodeSlot : D.Decoder SlotValue
decodeSlot =
    D.succeed SlotValue
        |> andMap (withDefault "type" D.string "empty")
        |> andMap (withDefault "target" D.string "")
        |> andMap (withDefault "from_beat" D.string "")
        |> andMap (withDefault "action_index" D.int 0)
        |> andMap (withDefault "slot" D.string "")
        |> andMap (withDefault "text" D.string "")
        |> andMap (withDefault "lang" D.string "zh")
        |> andMap (withDefault "en" D.string "")
        |> andMap (withDefault "lojban" D.string "")
        |> andMap (withDefault "attrs" (D.list D.string) [])
        |> andMap (withDefault "motion" D.string "")
        |> andMap (withDefault "op" D.string "")


isMeaningfulSlot : SlotValue -> Bool
isMeaningfulSlot s =
    s.kind /= "empty" || not (String.isEmpty s.motion) || not (String.isEmpty s.op)


decodeAction : D.Decoder Action
decodeAction =
    D.succeed Action
        |> andMap (withDefault "selbri" D.string "sanli")
        |> andMap (withDefault "connector" nullableString "")
        |> andMap (withDefault "slots" (D.dict decodeSlot) Dict.empty |> D.map (Dict.filter (\_ s -> isMeaningfulSlot s)))


decodeCamera : D.Decoder Camera
decodeCamera =
    D.succeed Camera
        |> andMap (withDefault "framing" D.string "Medium shot")
        |> andMap (withDefault "movement" D.string "static")


decodeAudioBinding : D.Decoder AudioBinding
decodeAudioBinding =
    D.succeed AudioBinding
        |> andMap (withDefault "speaker_ref" D.string "")
        |> andMap (withDefault "voice_ref" D.string "")


decodeOnScreenText : D.Decoder OnScreenText
decodeOnScreenText =
    D.succeed OnScreenText
        |> andMap (withDefault "text" D.string "")
        |> andMap (withDefault "render_mode" D.string "visible on-screen text")


decodeStateEffect : D.Decoder StateEffect
decodeStateEffect =
    D.succeed StateEffect
        |> andMap (withDefault "target" lenientString "")
        |> andMap (withDefault "field" lenientString "")
        |> andMap (withDefault "value" lenientString "")


decodeBeat : D.Decoder Beat
decodeBeat =
    D.succeed Beat
        |> andMap (withDefault "beat_id" D.string "beat_1")
        |> andMap (withDefault "time_range" D.string "00:00-00:02")
        |> andMap (withDefault "camera" decodeCamera emptyCamera)
        |> andMap (maybeField "location_ref" D.string)
        |> andMap (withDefault "actions" (D.list decodeAction) [])
        |> andMap (maybeField "audio_binding" decodeAudioBinding)
        |> andMap (maybeField "on_screen_text" decodeOnScreenText)
        |> andMap (withDefault "lips_closed" D.bool False)
        |> andMap (withDefault "state_effects" (D.list decodeStateEffect) [])


decodeGlobalConstraints : D.Decoder GlobalConstraints
decodeGlobalConstraints =
    D.succeed GlobalConstraints
        |> andMap (withDefault "clean_frame_prefix" D.string emptyGlobalConstraints.clean_frame_prefix)
        |> andMap (withDefault "style" D.string emptyGlobalConstraints.style)
        |> andMap (withDefault "lighting" D.string emptyGlobalConstraints.lighting)


decodeAudioTrack : D.Decoder AudioTrack
decodeAudioTrack =
    D.succeed AudioTrack
        |> andMap (withDefault "soundscape" D.string "")
        |> andMap (withDefault "accent_rule" D.string "")
        |> andMap (withDefault "music_prompt" D.string "")
        |> andMap (withDefault "music_duration" lenientNumber 0)


decodeRefs : D.Decoder (List ( String, String ))
decodeRefs =
    D.oneOf
        [ D.keyValuePairs D.string
        , D.succeed []
        ]


decodeInitialStates : D.Decoder (Dict String (Dict String String))
decodeInitialStates =
    D.oneOf
        [ D.dict (D.dict lenientString)
        , D.succeed Dict.empty
        ]


decodeShot : D.Decoder ShotAst
decodeShot =
    D.succeed ShotAst
        |> andMap (withDefault "shot_id" D.string "shot_1")
        |> andMap (withDefault "duration_sec" lenientNumber 8)
        |> andMap (withDefault "refs" decodeRefs [])
        |> andMap (withDefault "initial_states" decodeInitialStates Dict.empty)
        |> andMap (withDefault "global_constraints" decodeGlobalConstraints emptyGlobalConstraints)
        |> andMap (withDefault "beats" (D.list decodeBeat) [])
        |> andMap (withDefault "audio_track" decodeAudioTrack emptyAudioTrack)


decodeReference : D.Decoder Reference
decodeReference =
    D.succeed Reference
        |> andMap (withDefault "id" D.string "ref")
        |> andMap (withDefault "type" D.string "character")
        |> andMap (withDefault "name" D.string "未命名資產")
        |> andMap (withDefault "prompt" D.string "")


decodeProject : D.Decoder Project
decodeProject =
    D.succeed Project
        |> andMap (withDefault "title" D.string defaultProjectTitle)
        |> andMap (withDefault "references" (D.list decodeReference) [])
        |> andMap (withDefault "shots" (D.list decodeShot) [])



-- ============================================================
-- Encoders (JVal -> Json.Encode.Value / pretty string)
-- ============================================================


encodeSlotJ : SlotValue -> JVal
encodeSlotJ s =
    let
        extras =
            (if String.isEmpty s.motion then
                []

             else
                [ ( "motion", JStr s.motion ) ]
            )
                ++ (if String.isEmpty s.op then
                        []

                    else
                        [ ( "op", JStr s.op ) ]
                   )
    in
    case s.kind of
        "ref" ->
            JObj ([ ( "type", JStr "ref" ), ( "target", JStr s.target ) ] ++ extras)

        "ref_slot" ->
            JObj
                ([ ( "type", JStr "ref_slot" )
                 , ( "from_beat", JStr s.from_beat )
                 , ( "action_index", JNum (toFloat s.action_index) )
                 , ( "slot", JStr s.slot )
                 ]
                    ++ extras
                )

        "quote" ->
            JObj
                ([ ( "type", JStr "quote" )
                 , ( "text", JStr s.text )
                 , ( "lang", JStr s.lang )
                 ]
                    ++ extras
                )

        "attr" ->
            JObj ([ ( "type", JStr "attr" ), ( "en", JStr s.en ) ] ++ extras)

        "entity" ->
            JObj
                ([ ( "type", JStr "entity" )
                 , ( "en", JStr s.en )
                 , ( "lojban", JStr s.lojban )
                 ]
                    ++ (if List.isEmpty s.attrs then
                            []

                        else
                            [ ( "attrs", JArr (List.map JStr s.attrs) ) ]
                       )
                    ++ extras
                )

        _ ->
            JObj ([ ( "type", JStr "empty" ) ] ++ extras)


encodeActionJ : Action -> JVal
encodeActionJ a =
    JObj
        [ ( "selbri", JStr a.selbri )
        , ( "connector", JStr a.connector )
        , ( "slots"
          , JObj (a.slots |> Dict.toList |> List.map (\( k, v ) -> ( k, encodeSlotJ v )))
          )
        ]


encodeCameraJ : Camera -> JVal
encodeCameraJ c =
    JObj
        [ ( "framing", JStr c.framing )
        , ( "movement", JStr c.movement )
        ]


encodeAudioBindingJ : AudioBinding -> JVal
encodeAudioBindingJ ab =
    JObj
        [ ( "speaker_ref", JStr ab.speaker_ref )
        , ( "voice_ref", JStr ab.voice_ref )
        ]


encodeOnScreenTextJ : OnScreenText -> JVal
encodeOnScreenTextJ ost =
    JObj
        [ ( "text", JStr ost.text )
        , ( "render_mode", JStr ost.render_mode )
        ]


encodeStateEffectJ : StateEffect -> JVal
encodeStateEffectJ eff =
    JObj
        [ ( "target", JStr eff.target )
        , ( "field", JStr eff.field )
        , ( "value", JStr eff.value )
        ]


maybePair : String -> Maybe JVal -> List ( String, JVal )
maybePair key mv =
    case mv of
        Just v ->
            [ ( key, v ) ]

        Nothing ->
            []


encodeBeatJ : Beat -> JVal
encodeBeatJ b =
    JObj
        ([ ( "beat_id", JStr b.beat_id )
         , ( "time_range", JStr b.time_range )
         , ( "camera", encodeCameraJ b.camera )
         ]
            ++ maybePair "location_ref" (Maybe.map JStr b.location_ref)
            ++ [ ( "actions", JArr (List.map encodeActionJ b.actions) ) ]
            ++ maybePair "audio_binding" (Maybe.map encodeAudioBindingJ b.audio_binding)
            ++ maybePair "on_screen_text" (Maybe.map encodeOnScreenTextJ b.on_screen_text)
            ++ [ ( "lips_closed", JBool b.lips_closed )
               , ( "state_effects", JArr (List.map encodeStateEffectJ b.state_effects) )
               ]
        )


encodeInitialStatesJ : Dict String (Dict String String) -> JVal
encodeInitialStatesJ states =
    JObj
        (states
            |> Dict.toList
            |> List.map
                (\( refKey, fields ) ->
                    ( refKey, JObj (fields |> Dict.toList |> List.map (\( k, v ) -> ( k, JStr v ))) )
                )
        )


encodeShotJ : ShotAst -> JVal
encodeShotJ shot =
    JObj
        [ ( "shot_id", JStr shot.shot_id )
        , ( "duration_sec", JNum shot.duration_sec )
        , ( "refs", JObj (List.map (\( k, v ) -> ( k, JStr v )) shot.refs) )
        , ( "initial_states", encodeInitialStatesJ shot.initial_states )
        , ( "global_constraints"
          , JObj
                [ ( "clean_frame_prefix", JStr shot.global_constraints.clean_frame_prefix )
                , ( "style", JStr shot.global_constraints.style )
                , ( "lighting", JStr shot.global_constraints.lighting )
                ]
          )
        , ( "beats", JArr (List.map encodeBeatJ shot.beats) )
        , ( "audio_track"
          , JObj
                [ ( "soundscape", JStr shot.audio_track.soundscape )
                , ( "accent_rule", JStr shot.audio_track.accent_rule )
                , ( "music_prompt", JStr shot.audio_track.music_prompt )
                , ( "music_duration", JNum shot.audio_track.music_duration )
                ]
          )
        ]


encodeReferenceJ : Reference -> JVal
encodeReferenceJ r =
    JObj
        [ ( "id", JStr r.id )
        , ( "type", JStr r.ref_type )
        , ( "name", JStr r.name )
        , ( "prompt", JStr r.prompt )
        ]


encodeProjectJ : Project -> JVal
encodeProjectJ p =
    JObj
        [ ( "title", JStr p.title )
        , ( "references", JArr (List.map encodeReferenceJ p.references) )
        , ( "shots", JArr (List.map encodeShotJ p.shots) )
        ]
