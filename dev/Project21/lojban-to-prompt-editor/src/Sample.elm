module Sample exposing (defaultProject, sampleReferences)

{-| 內建示範專案：深夜辦公室的兩顆鏡頭，
涵蓋 gi'e / ba 動作鏈、ref_slot（ri）沿用上一步物品、
state_effects 換裝與抽屜狀態、Dialogue 台詞、on_screen_text 與 lips_closed。
-}

import Dict exposing (Dict)
import Types exposing (..)


refS : String -> SlotValue
refS target =
    { emptySlot | kind = "ref", target = target }


ent : String -> String -> List String -> SlotValue
ent en lojban attrs =
    { emptySlot | kind = "entity", en = en, lojban = lojban, attrs = attrs }


entOp : String -> String -> List String -> String -> SlotValue
entOp en lojban attrs op =
    { emptySlot | kind = "entity", en = en, lojban = lojban, attrs = attrs, op = op }


quo : String -> String -> SlotValue
quo text lang =
    { emptySlot | kind = "quote", text = text, lang = lang }


attr : String -> SlotValue
attr en =
    { emptySlot | kind = "attr", en = en }


rsi : String -> Int -> String -> SlotValue
rsi fromBeat actionIndex slot =
    { emptySlot | kind = "ref_slot", from_beat = fromBeat, action_index = actionIndex, slot = slot }


slots : List ( String, SlotValue ) -> Dict String SlotValue
slots =
    Dict.fromList


sampleReferences : List Reference
sampleReferences =
    [ { id = "ref_shen"
      , ref_type = "character"
      , name = "沈惟德"
      , prompt = "Centered studio head-and-neck portrait of a 32-year-old East Asian man with short neat black hair, sharp calm eyes, light stubble, wearing a crisp white shirt, neutral expression"
      }
    , { id = "ref_lin"
      , ref_type = "character"
      , name = "林曉晴"
      , prompt = "Centered studio head-and-neck portrait of a 29-year-old East Asian woman with shoulder-length dark brown hair, soft features, wearing a beige trench coat, calm gaze"
      }
    , { id = "ref_office"
      , ref_type = "env"
      , name = "深夜辦公室"
      , prompt = "Dimly lit modern office at night, wooden desk, leather chair, filing cabinet, cool moonlight through half-open blinds, warm desk lamp"
      }
    , { id = "ref_voice_shen"
      , ref_type = "audio"
      , name = "沈惟德聲線"
      , prompt = "Deep calm male Mandarin voice, measured pace, low volume"
      }
    , { id = "ref_voice_lin"
      , ref_type = "audio"
      , name = "林曉晴聲線"
      , prompt = "Clear gentle female Mandarin voice, slightly breathless, close-mic phone quality"
      }
    ]


defaultProject : Project
defaultProject =
    { title = "深夜辦公室・第二章"
    , references = sampleReferences
    , shots = [ shot03, shot04 ]
    }


shot03 : ShotAst
shot03 =
    { shot_id = "ch02_s04_shot_03"
    , duration_sec = 12
    , refs =
        [ ( "subject_1", "ref_shen" )
        , ( "subject_2", "ref_office" )
        , ( "audio_1", "ref_voice_shen" )
        ]
    , initial_states =
        Dict.fromList
            [ ( "subject_1"
              , Dict.fromList
                    [ ( "wardrobe", "crisp white shirt, dark trousers" )
                    , ( "prop_in_hand", "none" )
                    ]
              )
            , ( "subject_2"
              , Dict.fromList
                    [ ( "drawer_state", "closed" )
                    , ( "chair_state", "suit jacket draped over the chair back" )
                    ]
              )
            ]
    , global_constraints =
        { clean_frame_prefix = "no subtitles or overlays."
        , style = "35mm realistic film still, shallow depth of field"
        , lighting = "warm desk lamp mixed with cool moonlight"
        }
    , beats =
        [ { beat_id = "beat_1"
          , time_range = "00:00-00:03"
          , camera = { framing = "Medium shot", movement = "static" }
          , location_ref = Just "subject_2"
          , actions =
                [ { selbri = "sanli"
                  , connector = ""
                  , slots = slots [ ( "x1", refS "subject_1" ) ]
                  }
                , { selbri = "lebna"
                  , connector = "gi'e"
                  , slots =
                        slots
                            [ ( "x1", refS "subject_1" )
                            , ( "x2", ent "dark grey suit jacket" "grusi kosta" [ "draped over the chair back" ] )
                            , ( "x3", ent "chair back" "stizu" [] )
                            ]
                  }
                ]
          , audio_binding = Nothing
          , on_screen_text = Just { text = "第二章 深夜辦公室", render_mode = "visible on-screen text" }
          , lips_closed = False
          , state_effects = []
          }
        , { beat_id = "beat_2"
          , time_range = "00:03-00:07"
          , camera = { framing = "Medium close-up", movement = "slow push-in" }
          , location_ref = Just "subject_2"
          , actions =
                [ { selbri = "dasni"
                  , connector = ""
                  , slots =
                        slots
                            [ ( "x1", refS "subject_1" )
                            , ( "x2", rsi "beat_1" 1 "x2" )
                            , ( "x3", ent "crisp white shirt" "blabi creka" [] )
                            ]
                  }
                ]
          , audio_binding = Nothing
          , on_screen_text = Nothing
          , lips_closed = False
          , state_effects =
                [ { target = "subject_1", field = "wardrobe", value = "dark grey suit jacket over crisp white shirt" }
                , { target = "subject_2", field = "chair_state", value = "empty chair back" }
                ]
          }
        , { beat_id = "beat_3"
          , time_range = "00:07-00:12"
          , camera = { framing = "Close-up", movement = "static" }
          , location_ref = Just "subject_2"
          , actions =
                [ { selbri = "tavla"
                  , connector = ""
                  , slots =
                        slots
                            [ ( "x1", refS "subject_1" )
                            , ( "x2", quo "別急著走，把抽屜裡的東西留下。" "zh" )
                            , ( "x4", attr "calm, decisive tone" )
                            ]
                  }
                , { selbri = "kargau"
                  , connector = "ba"
                  , slots =
                        slots
                            [ ( "x1", refS "subject_1" )
                            , ( "x2", entOp "wooden desk drawer" "loldi" [] "open" )
                            , ( "x3", attr "decisive pull" )
                            ]
                  }
                ]
          , audio_binding = Just { speaker_ref = "subject_1", voice_ref = "audio_1" }
          , on_screen_text = Nothing
          , lips_closed = False
          , state_effects =
                [ { target = "subject_2", field = "drawer_state", value = "open" } ]
          }
        ]
    , audio_track =
        { soundscape = "Quiet late-night office ambience, distant city hum, soft clock ticking"
        , accent_rule = "Taiwanese Mandarin accent"
        , music_prompt = "Low suspenseful synth drone"
        , music_duration = 12
        }
    }


shot04 : ShotAst
shot04 =
    { shot_id = "ch02_s04_shot_04"
    , duration_sec = 8
    , refs =
        [ ( "subject_1", "ref_lin" )
        , ( "subject_2", "ref_office" )
        , ( "audio_1", "ref_voice_lin" )
        ]
    , initial_states =
        Dict.fromList
            [ ( "subject_1"
              , Dict.fromList
                    [ ( "wardrobe", "beige trench coat" )
                    , ( "prop_in_hand", "phone held to ear" )
                    ]
              )
            , ( "subject_2"
              , Dict.fromList
                    [ ( "drawer_state", "open" )
                    ]
              )
            ]
    , global_constraints =
        { clean_frame_prefix = "no subtitles or overlays."
        , style = "35mm realistic film still, shallow depth of field"
        , lighting = "cool phone glow on face, warm lamp in background"
        }
    , beats =
        [ { beat_id = "beat_1"
          , time_range = "00:00-00:04"
          , camera = { framing = "Medium shot", movement = "static" }
          , location_ref = Just "subject_2"
          , actions =
                [ { selbri = "tavla"
                  , connector = ""
                  , slots =
                        slots
                            [ ( "x1", refS "subject_1" )
                            , ( "x2", quo "我在樓下了，你還在裡面嗎？" "zh" )
                            , ( "x3", ent "phone receiver" "fon" [] )
                            , ( "x4", attr "soft, urgent whisper" )
                            ]
                  }
                ]
          , audio_binding = Just { speaker_ref = "subject_1", voice_ref = "audio_1" }
          , on_screen_text = Nothing
          , lips_closed = False
          , state_effects = []
          }
        , { beat_id = "beat_2"
          , time_range = "00:04-00:08"
          , camera = { framing = "Close-up", movement = "slow push-in" }
          , location_ref = Just "subject_2"
          , actions =
                [ { selbri = "tirna"
                  , connector = ""
                  , slots =
                        slots
                            [ ( "x1", refS "subject_1" )
                            , ( "x2", quo "……你終於來了。" "zh" )
                            ]
                  }
                ]
          , audio_binding = Just { speaker_ref = "subject_1", voice_ref = "audio_1" }
          , on_screen_text = Nothing
          , lips_closed = True
          , state_effects = []
          }
        ]
    , audio_track =
        { soundscape = "Late-night street noise through glass, faint phone line static"
        , accent_rule = "Taiwanese Mandarin accent"
        , music_prompt = "Tense low strings, slow pulse"
        , music_duration = 8
        }
    }
