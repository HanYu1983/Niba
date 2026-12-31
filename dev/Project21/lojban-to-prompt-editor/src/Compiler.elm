module Compiler exposing
    ( SubjectInfo, CompiledShot, compileShot, compileAll
    , buildRegistry, formatEntityEn, formatEntityLojban
    )

{-| 邏輯語分鏡 AST -> 視頻提示詞編譯器（對齊 doc/v1.md 的 Phase 2 JS 核心模組）。

五個確定性步驟：
1. 解析引用與編號（<Subject N> / <Picture N> / <Audio N>）並生成 subject_definitions
2. 動態套用 state_effects（走訪 beats 並維護狀態快照，不污染原始 AST）
3. 展開 gi'e / ba 動作鏈與 ref_slot（ri）引用
4. 處理 quote / lips_closed / on_screen_text 等特殊槽位與開關
5. 組裝 clean_frame_prefix / detailed_description / overall_soundscape 外框

-}

import Dict exposing (Dict)
import Lexicon
import Types exposing (..)


type alias SubjectInfo =
    { refKey : String
    , refId : String
    , subjectTag : String
    , mediaTag : String
    , meta : Reference
    , isAudio : Bool
    }


type alias Registry =
    { subjects : List SubjectInfo
    , subjectMap : Dict String SubjectInfo
    }


type alias RegistryAcc =
    { subjects : List SubjectInfo
    , subjectMap : Dict String SubjectInfo
    , pictureCount : Int
    , audioCount : Int
    , subjectCount : Int
    }


type alias CompiledShot =
    { shotId : String
    , prompt : String
    , lojbanBeats : List String
    , finalStates : Dict String (Dict String String)
    , dialog : String
    , refIds : List String
    , duration : Float
    , musicPrompt : String
    , musicDuration : Float
    , subjectDefs : String
    , registry : List SubjectInfo
    , subjectMap : Dict String SubjectInfo
    }


buildRegistry : List Reference -> List ( String, String ) -> Registry
buildRegistry references refs =
    let
        refsById =
            Dict.fromList (List.map (\r -> ( r.id, r )) references)

        step ( refKey, refId ) acc =
            let
                meta =
                    case Dict.get refId refsById of
                        Just r ->
                            r

                        Nothing ->
                            { id = refId, ref_type = "unknown", name = refId, prompt = "" }

                isAudio =
                    meta.ref_type == "audio" || String.startsWith "audio_" refKey
            in
            if isAudio then
                let
                    n =
                        acc.audioCount + 1

                    tag =
                        "<Audio " ++ String.fromInt n ++ ">"

                    info =
                        { refKey = refKey
                        , refId = refId
                        , subjectTag = tag
                        , mediaTag = tag
                        , meta = meta
                        , isAudio = True
                        }
                in
                { acc
                    | audioCount = n
                    , subjects = acc.subjects ++ [ info ]
                    , subjectMap = Dict.insert refKey info acc.subjectMap
                }

            else
                let
                    sn =
                        acc.subjectCount + 1

                    pn =
                        acc.pictureCount + 1

                    subjectTag =
                        "<Subject " ++ String.fromInt sn ++ ">"

                    mediaTag =
                        "<Picture " ++ String.fromInt pn ++ ">"

                    info =
                        { refKey = refKey
                        , refId = refId
                        , subjectTag = subjectTag
                        , mediaTag = mediaTag
                        , meta = meta
                        , isAudio = False
                        }
                in
                { acc
                    | subjectCount = sn
                    , pictureCount = pn
                    , subjects = acc.subjects ++ [ info ]
                    , subjectMap = Dict.insert refKey info acc.subjectMap
                }

        init =
            { subjects = []
            , subjectMap = Dict.empty
            , pictureCount = 0
            , audioCount = 0
            , subjectCount = 0
            }
    in
    let
        acc =
            List.foldl step init refs
    in
    { subjects = acc.subjects, subjectMap = acc.subjectMap }


formatEntityEn : Registry -> Dict String String -> SlotValue -> String
formatEntityEn registry slotMemory sv =
    case sv.kind of
        "ref" ->
            case Dict.get sv.target registry.subjectMap of
                Just info ->
                    info.subjectTag

                Nothing ->
                    sv.target

        "ref_slot" ->
            let
                key =
                    sv.from_beat ++ ":" ++ String.fromInt sv.action_index ++ ":" ++ sv.slot
            in
            case Dict.get key slotMemory of
                Just s ->
                    s

                Nothing ->
                    sv.slot

        "quote" ->
            "\"" ++ sv.text ++ "\""

        "attr" ->
            sv.en

        "entity" ->
            let
                base =
                    if String.isEmpty sv.en then
                        sv.lojban

                    else
                        sv.en

                attrs =
                    if List.isEmpty sv.attrs then
                        ""

                    else
                        " (" ++ String.join ", " sv.attrs ++ ")"
            in
            String.trim (base ++ attrs)

        _ ->
            ""


formatEntityLojban : SlotValue -> String
formatEntityLojban sv =
    case sv.kind of
        "ref" ->
            "la ." ++ sv.target ++ "."

        "ref_slot" ->
            "ri"

        "quote" ->
            "zoi gy. " ++ sv.text ++ " .gy"

        "attr" ->
            if String.isEmpty sv.lojban then
                "zo'e"

            else
                sv.lojban

        "entity" ->
            if String.isEmpty sv.lojban then
                "zo'e"

            else
                sv.lojban

        _ ->
            ""


adjustPrefix : String -> String
adjustPrefix prefix =
    let
        lower =
            String.toLower prefix
    in
    if String.endsWith "overlays." lower then
        String.dropRight 9 prefix ++ "captions."

    else if String.endsWith "overlays" lower then
        String.dropRight 8 prefix ++ "captions"

    else
        prefix


type alias ActionAcc =
    { slotMemory : Dict String String
    , partsEn : List String
    , partsLojban : List String
    , prevActorEn : String
    }


type alias BeatOut =
    { textEn : String
    , textLojban : String
    , slotMemory : Dict String String
    }


compileBeat : GlobalConstraints -> Registry -> Dict String String -> Int -> Beat -> BeatOut
compileBeat constraints registry initialMemory beatIndex beat =
    let
        prefix =
            case beat.on_screen_text of
                Just _ ->
                    adjustPrefix constraints.clean_frame_prefix

                Nothing ->
                    constraints.clean_frame_prefix

        framing =
            [ beat.camera.framing
            , if beat.camera.movement == "static" then
                ""

              else
                beat.camera.movement
            ]
                |> List.filter (not << String.isEmpty)
                |> String.join " "

        locTag =
            case beat.location_ref of
                Just target ->
                    case Dict.get target registry.subjectMap of
                        Just info ->
                            info.subjectTag

                        Nothing ->
                            target

                Nothing ->
                    ""

        initAcc =
            { slotMemory = initialMemory
            , partsEn = []
            , partsLojban = []
            , prevActorEn = ""
            }

        step ( actIdx, act ) acc =
            let
                rendered =
                    act.slots
                        |> Dict.toList
                        |> List.sortBy Tuple.first
                        |> List.map
                            (\( k, sv ) ->
                                ( k
                                , formatEntityEn registry acc.slotMemory sv
                                , formatEntityLojban sv
                                )
                            )

                slotEn =
                    Dict.fromList (List.map (\( k, e, _ ) -> ( k, e )) rendered)

                slotLojban =
                    Dict.fromList (List.map (\( k, _, l ) -> ( k, l )) rendered)

                memoryKey k =
                    beat.beat_id ++ ":" ++ String.fromInt actIdx ++ ":" ++ k

                slotMemoryNext =
                    List.foldl
                        (\( k, e, _ ) mem -> Dict.insert (memoryKey k) e mem)
                        acc.slotMemory
                        rendered

                motion =
                    Dict.get "x3" act.slots
                        |> Maybe.map .motion
                        |> Maybe.withDefault ""

                op =
                    Dict.get "x2" act.slots
                        |> Maybe.map .op
                        |> Maybe.withDefault ""

                phraseEn =
                    Lexicon.renderEn act.selbri slotEn motion op

                lojbanPhrase =
                    Lexicon.renderLojban act.selbri slotLojban

                ( partsEnNext, partsLojbanNext ) =
                    if act.connector == "gi'e" && not (String.isEmpty acc.prevActorEn) && String.startsWith (acc.prevActorEn ++ " ") phraseEn then
                        ( acc.partsEn
                            ++ [ "and " ++ String.dropLeft (String.length acc.prevActorEn + 1) phraseEn ]
                        , acc.partsLojban ++ [ "gi'e " ++ lojbanPhrase ]
                        )

                    else if act.connector == "ba" then
                        ( acc.partsEn ++ [ "then " ++ phraseEn ]
                        , acc.partsLojban ++ [ ".i ba " ++ lojbanPhrase ]
                        )

                    else
                        ( acc.partsEn ++ [ phraseEn ]
                        , acc.partsLojban ++ [ lojbanPhrase ]
                        )

                prevActor =
                    Dict.get "x1" slotEn |> Maybe.withDefault ""
            in
            { slotMemory = slotMemoryNext
            , partsEn = partsEnNext
            , partsLojban = partsLojbanNext
            , prevActorEn = prevActor
            }

        finalAcc =
            List.indexedMap Tuple.pair beat.actions
                |> List.foldl step initAcc

        locSuffix =
            if String.isEmpty locTag then
                ""

            else
                " in " ++ locTag

        textClause =
            case beat.on_screen_text of
                Just ost ->
                    let
                        mode =
                            if String.isEmpty ost.render_mode then
                                "visible on-screen text"

                            else
                                ost.render_mode
                    in
                    " showing " ++ mode ++ " \"" ++ ost.text ++ "\""

                Nothing ->
                    ""

        lipsClause =
            if beat.lips_closed then
                " with closed, completely still lips and no jaw movement"

            else
                ""

        framingPart =
            if String.isEmpty framing then
                ""

            else
                " " ++ framing ++ " of"

        actionLine =
            "[Shot "
                ++ String.fromInt (beatIndex + 1)
                ++ "]\n"
                ++ beat.time_range
                ++ "\nAction: "
                ++ prefix
                ++ framingPart
                ++ " "
                ++ String.join ", " finalAcc.partsEn
                ++ locSuffix
                ++ textClause
                ++ lipsClause
                ++ "."

        dialogueBlock =
            case beat.audio_binding of
                Just ab ->
                    let
                        speakerTag =
                            case Dict.get ab.speaker_ref registry.subjectMap of
                                Just info ->
                                    info.subjectTag

                                Nothing ->
                                    "Speaker"

                        voiceTag =
                            case Dict.get ab.voice_ref registry.subjectMap of
                                Just info ->
                                    info.mediaTag

                                Nothing ->
                                    "<Audio 1>"

                        quoteSlot =
                            beat.actions
                                |> List.filterMap (\a -> Dict.get "x2" a.slots)
                                |> List.filter (\sv -> sv.kind == "quote")
                                |> List.head

                        quoteText =
                            quoteSlot |> Maybe.map .text |> Maybe.withDefault ""

                        lang =
                            quoteSlot
                                |> Maybe.map .lang
                                |> Maybe.withDefault "zh"
                                |> String.toUpper
                    in
                    "\nDialogue:\n"
                        ++ speakerTag
                        ++ " (with the voice of "
                        ++ voiceTag
                        ++ "), speaking in a calm, decisive tone:\n<d>\n["
                        ++ lang
                        ++ "]\n"
                        ++ quoteText
                        ++ "\n</d>"

                Nothing ->
                    ""
    in
    { textEn = actionLine ++ dialogueBlock
    , textLojban = "[Shot " ++ String.fromInt (beatIndex + 1) ++ "] " ++ String.join " " finalAcc.partsLojban
    , slotMemory = finalAcc.slotMemory
    }


stripPrefixCI : String -> String -> String
stripPrefixCI prefix s =
    let
        lp =
            String.toLower prefix

        ls =
            String.toLower s
    in
    if String.startsWith lp ls then
        String.dropLeft (String.length prefix) s

    else
        s


buildSubjectDefinitions : Registry -> Dict String (Dict String String) -> String
buildSubjectDefinitions registry stateSnapshot =
    let
        line info =
            let
                state =
                    Dict.get info.refKey stateSnapshot |> Maybe.withDefault Dict.empty

                stateParts =
                    state
                        |> Dict.toList
                        |> List.filter (\( k, v ) -> not (String.isEmpty k) && not (String.isEmpty v))
                        |> List.map (\( k, v ) -> k ++ ": " ++ v)

                stateNote =
                    if List.isEmpty stateParts then
                        ""

                    else
                        " [current state: " ++ String.join "; " stateParts ++ "]"

                rawBase =
                    if String.isEmpty info.meta.prompt then
                        info.refId

                    else
                        info.meta.prompt

                firstPart =
                    rawBase |> String.split ":" |> List.head |> Maybe.withDefault rawBase

                shortBase =
                    stripPrefixCI "Centered studio head-and-neck portrait of " firstPart
            in
            info.subjectTag ++ " is " ++ shortBase ++ " from " ++ info.mediaTag ++ stateNote ++ "."

        subjectLines =
            registry.subjects
                |> List.filter (\info -> not info.isAudio)
                |> List.map line
    in
    String.join "\n" ("subject_definitions:" :: subjectLines)


applyStateEffects : List StateEffect -> Dict String (Dict String String) -> Dict String (Dict String String)
applyStateEffects effects state =
    List.foldl
        (\eff acc ->
            if String.isEmpty eff.target || String.isEmpty eff.field then
                acc

            else
                let
                    existing =
                        Dict.get eff.target acc |> Maybe.withDefault Dict.empty
                in
                Dict.insert eff.target (Dict.insert eff.field eff.value existing) acc
        )
        state
        effects


type alias LoopState =
    { slotMemory : Dict String String
    , stateSnapshot : Dict String (Dict String String)
    , beatsEn : List String
    , beatsLojban : List String
    }


compileShot : List Reference -> ShotAst -> CompiledShot
compileShot references shot =
    let
        registry =
            buildRegistry references shot.refs

        initLoop =
            { slotMemory = Dict.empty
            , stateSnapshot = shot.initial_states
            , beatsEn = []
            , beatsLojban = []
            }

        step ( beatIndex, beat ) acc =
            let
                out =
                    compileBeat shot.global_constraints registry acc.slotMemory beatIndex beat

                nextState =
                    applyStateEffects beat.state_effects acc.stateSnapshot
            in
            { slotMemory = out.slotMemory
            , stateSnapshot = nextState
            , beatsEn = acc.beatsEn ++ [ out.textEn ]
            , beatsLojban = acc.beatsLojban ++ [ out.textLojban ]
            }

        final =
            List.indexedMap Tuple.pair shot.beats
                |> List.foldl step initLoop

        subjectDefs =
            buildSubjectDefinitions registry final.stateSnapshot

        detailedParts =
            [ shot.global_constraints.style
            , shot.global_constraints.lighting
            , "clean bottom frame."
            ]
                |> List.filter (not << String.isEmpty)

        detailedDesc =
            "detailed_description:\n" ++ String.join ", " detailedParts

        summaryBeats =
            shot.beats
                |> List.map (\b -> b.actions |> List.map .selbri |> String.join "->")
                |> String.join "; "

        audio =
            shot.audio_track

        soundscapeParts =
            [ audio.soundscape
            , if String.isEmpty audio.accent_rule then
                ""

              else
                "All spoken lines are delivered in " ++ audio.accent_rule
            ]
                |> List.filter (not << String.isEmpty)
                |> String.join " "

        prompt =
            String.join "\n"
                ([ subjectDefs
                 , "summary:\n" ++ summaryBeats
                 , detailedDesc
                 ]
                    ++ final.beatsEn
                    ++ [ "overall_soundscape:\n" ++ soundscapeParts ]
                )

        dialogs =
            shot.beats
                |> List.concatMap .actions
                |> List.filterMap (\a -> Dict.get "x2" a.slots)
                |> List.filter (\sv -> sv.kind == "quote")
                |> List.map .text
                |> String.concat

        refIds =
            List.map Tuple.second shot.refs
    in
    { shotId = shot.shot_id
    , prompt = prompt
    , lojbanBeats = final.beatsLojban
    , finalStates = final.stateSnapshot
    , dialog = dialogs
    , refIds = refIds
    , duration = shot.duration_sec
    , musicPrompt = audio.music_prompt
    , musicDuration = audio.music_duration
    , subjectDefs = subjectDefs
    , registry = registry.subjects
    , subjectMap = registry.subjectMap
    }


compileAll : Project -> List ( String, CompiledShot )
compileAll project =
    List.map (\shot -> ( shot.shot_id, compileShot project.references shot )) project.shots
