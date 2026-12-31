port module Main exposing (main)

import Browser
import Compiler exposing (CompiledShot, SubjectInfo, compileAll, compileShot)
import Dict exposing (Dict)
import Html exposing (Html, aside, button, code, details, div, h1, h2, h3, h4, header, input, label, option, optgroup, p, pre, section, select, span, strong, summary, text, textarea)
import Html.Attributes exposing (attribute, checked, class, placeholder, selected, step, title, type_, value)
import Html.Events as HE
import Html.Events exposing (onCheck, onClick, onInput)
import Json.Decode as D
import JsonUtil exposing (JVal(..), encodeCompact, pretty)
import Lexicon
import Sample
import Types exposing (..)


port copyToClipboard : String -> Cmd msg


port downloadFile : { filename : String, content : String, mime : String } -> Cmd msg


port saveLocal : String -> Cmd msg


port requestLocal : () -> Cmd msg


port localLoaded : (String -> msg) -> Sub msg


port pickFile : () -> Cmd msg


port fileLoaded : (String -> msg) -> Sub msg



-- ============================================================
-- Model
-- ============================================================


type alias Model =
    { project : Project
    , selectedShotId : String
    , leftTab : String
    , rightTab : String
    , copyFlash : String
    , showImport : Bool
    , importDraft : String
    , importError : String
    , mountPick : String
    }


type Msg
    = NoOp
    | SetTitle String
    | SelectShot String
    | AddShot
    | DeleteShot String
    | SetLeftTab String
    | SetRightTab String
    | CopyPrompt
    | CopyLojban
    | CopyAst
    | CopyBatch
    | CopyText String String
    | ExportProject
    | DownloadBatch
    | OpenImport
    | CloseImport
    | ImportDraftChanged String
    | ApplyImport
    | PickFile
    | FileLoaded String
    | LocalLoaded String
    | LoadSample
    | UpdateShotId String
    | UpdateShotDuration String
    | UpdateConstraint String String
    | UpdateAudioTrack String String
    | AddBeat
    | DeleteBeat String
    | UpdateBeatTime String String
    | UpdateCamera String String String
    | SetLocationRef String (Maybe String)
    | AddAction String
    | DeleteAction String Int
    | UpdateActionSelbri String Int String
    | UpdateActionConnector String Int String
    | UpdateSlotKind String Int String String
    | UpdateSlotField String Int String String String
    | PickRefSlot String Int String String
    | ToggleLipsClosed String Bool
    | ToggleAudioBinding String Bool
    | UpdateAudioBinding String String String
    | ToggleOnScreenText String Bool
    | UpdateOnScreenText String String String
    | AddStateEffect String
    | UpdateStateEffect String Int String String
    | DeleteStateEffect String Int
    | SetMountPick String
    | AddShotRef String
    | RemoveShotRef String
    | AddInitialStateField String
    | UpdateInitialStateField String String String String
    | DeleteInitialStateField String String
    | AddReference
    | UpdateReference Int String String
    | DeleteReference Int


init : () -> ( Model, Cmd Msg )
init _ =
    let
        project =
            Sample.defaultProject

        firstId =
            project.shots |> List.head |> Maybe.map .shot_id |> Maybe.withDefault ""
    in
    ( { project = project
      , selectedShotId = firstId
      , leftTab = "assets"
      , rightTab = "prompt"
      , copyFlash = ""
      , showImport = False
      , importDraft = ""
      , importError = ""
      , mountPick = ""
      }
    , requestLocal ()
    )


subscriptions : Model -> Sub Msg
subscriptions _ =
    Sub.batch
        [ localLoaded LocalLoaded
        , fileLoaded FileLoaded
        ]


main : Program () Model Msg
main =
    Browser.element
        { init = init
        , update = update
        , view = view
        , subscriptions = subscriptions
        }



-- ============================================================
-- Update
-- ============================================================


update : Msg -> Model -> ( Model, Cmd Msg )
update msg model =
    let
        ( newModel, cmd ) =
            updateInner msg model
    in
    ( newModel
    , Cmd.batch
        [ cmd
        , saveLocal (encodeCompact (encodeProjectJ newModel.project))
        ]
    )


findShot : String -> List ShotAst -> Maybe ShotAst
findShot id shots =
    case List.filter (\s -> s.shot_id == id) shots |> List.head of
        Just s ->
            Just s

        Nothing ->
            List.head shots


updateSelectedShot : (ShotAst -> ShotAst) -> Model -> Model
updateSelectedShot f model =
    let
        p =
            model.project

        targetId =
            case findShot model.selectedShotId p.shots of
                Just s ->
                    s.shot_id

                Nothing ->
                    model.selectedShotId

        shotsNext =
            List.map (\s -> if s.shot_id == targetId then f s else s) p.shots
    in
    { model | project = { p | shots = shotsNext } }


updateBeat : String -> (Beat -> Beat) -> Model -> Model
updateBeat beatId f model =
    updateSelectedShot
        (\shot ->
            { shot
                | beats =
                    List.map (\b -> if b.beat_id == beatId then f b else b) shot.beats
            }
        )
        model


updateAction : String -> Int -> (Action -> Action) -> Model -> Model
updateAction beatId idx f model =
    updateBeat beatId
        (\beat ->
            { beat
                | actions =
                    List.indexedMap (\i a -> if i == idx then f a else a) beat.actions
            }
        )
        model


updateSlot : String -> Int -> String -> (SlotValue -> SlotValue) -> Model -> Model
updateSlot beatId idx slotName f model =
    updateAction beatId idx
        (\a ->
            let
                old =
                    Dict.get slotName a.slots |> Maybe.withDefault emptySlot

                new =
                    f old

                slotsNext =
                    if new.kind == "empty" && String.isEmpty new.motion && String.isEmpty new.op then
                        Dict.remove slotName a.slots

                    else
                        Dict.insert slotName new a.slots
            in
            { a | slots = slotsNext }
        )
        model


updateInner : Msg -> Model -> ( Model, Cmd Msg )
updateInner msg model =
    case msg of
        NoOp ->
            ( model, Cmd.none )

        SetTitle t ->
            ( { model | project = (\p -> { p | title = t }) model.project }, Cmd.none )

        SelectShot id ->
            ( { model | selectedShotId = id, copyFlash = "" }, Cmd.none )

        AddShot ->
            let
                p =
                    model.project

                newId =
                    uniqueId (\id -> List.any (\s -> s.shot_id == id) p.shots) ("shot_" ++ String.fromInt (List.length p.shots + 1))

                firstChar =
                    p.references |> List.filter (\r -> r.ref_type == "character") |> List.head

                refs =
                    case firstChar of
                        Just r ->
                            [ ( "subject_1", r.id ) ]

                        Nothing ->
                            []

                shot =
                    newShot newId refs
            in
            ( { model
                | project = { p | shots = p.shots ++ [ shot ] }
                , selectedShotId = newId
                , copyFlash = ""
              }
            , Cmd.none
            )

        DeleteShot id ->
            if List.length model.project.shots <= 1 then
                ( model, Cmd.none )

            else
                let
                    p =
                        model.project

                    remaining =
                        List.filter (\s -> s.shot_id /= id) p.shots

                    nextId =
                        if model.selectedShotId == id then
                            remaining |> List.head |> Maybe.map .shot_id |> Maybe.withDefault ""

                        else
                            model.selectedShotId
                in
                ( { model
                    | project = { p | shots = remaining }
                    , selectedShotId = nextId
                    , copyFlash = ""
                  }
                , Cmd.none
                )

        SetLeftTab t ->
            ( { model | leftTab = t }, Cmd.none )

        SetRightTab t ->
            ( { model | rightTab = t, copyFlash = "" }, Cmd.none )

        CopyPrompt ->
            case findShot model.selectedShotId model.project.shots of
                Just shot ->
                    ( { model | copyFlash = "prompt" }
                    , copyToClipboard (compileShot model.project.references shot).prompt
                    )

                Nothing ->
                    ( model, Cmd.none )

        CopyLojban ->
            case findShot model.selectedShotId model.project.shots of
                Just shot ->
                    ( { model | copyFlash = "lojban" }
                    , copyToClipboard (String.join "\n" (compileShot model.project.references shot).lojbanBeats)
                    )

                Nothing ->
                    ( model, Cmd.none )

        CopyAst ->
            case findShot model.selectedShotId model.project.shots of
                Just shot ->
                    ( { model | copyFlash = "ast" }
                    , copyToClipboard (pretty (encodeShotJ shot))
                    )

                Nothing ->
                    ( model, Cmd.none )

        CopyBatch ->
            let
                compiled =
                    compileAll model.project
            in
            ( { model | copyFlash = "batch" }
            , copyToClipboard (String.join "\n\n---\n\n" (List.map (\( _, c ) -> c.prompt) compiled))
            )

        CopyText txt key ->
            ( { model | copyFlash = key }, copyToClipboard txt )

        ExportProject ->
            ( { model | copyFlash = "export" }
            , downloadFile
                { filename = safeFilename model.project.title ++ ".json"
                , content = pretty (encodeProjectJ model.project)
                , mime = "application/json"
                }
            )

        DownloadBatch ->
            let
                compiled =
                    compileAll model.project

                batchJ =
                    JObj
                        [ ( "title", JStr model.project.title )
                        , ( "compiled"
                          , JArr
                                (List.map
                                    (\( _, c ) ->
                                        JObj
                                            [ ( "shot_id", JStr c.shotId )
                                            , ( "prompt", JStr c.prompt )
                                            , ( "duration_sec", JNum c.duration )
                                            , ( "dialog", JStr c.dialog )
                                            , ( "ref_ids", JArr (List.map JStr c.refIds) )
                                            , ( "debug_lojban_beats", JArr (List.map JStr c.lojbanBeats) )
                                            , ( "music_prompt", JStr c.musicPrompt )
                                            , ( "music_duration", JNum c.musicDuration )
                                            ]
                                    )
                                    compiled
                                )
                          )
                        ]
            in
            ( { model | copyFlash = "batchdl" }
            , downloadFile
                { filename = safeFilename model.project.title ++ "_batch.json"
                , content = pretty batchJ
                , mime = "application/json"
                }
            )

        OpenImport ->
            ( { model
                | showImport = True
                , importDraft = pretty (encodeProjectJ model.project)
                , importError = ""
              }
            , Cmd.none
            )

        CloseImport ->
            ( { model | showImport = False, importError = "" }, Cmd.none )

        ImportDraftChanged s ->
            ( { model | importDraft = s, importError = "" }, Cmd.none )

        ApplyImport ->
            case D.decodeString decodeProject model.importDraft of
                Ok p ->
                    if List.isEmpty p.shots then
                        ( { model | importError = "專案中沒有任何 shots，請確認 JSON 格式。" }, Cmd.none )

                    else
                        let
                            firstId =
                                p.shots |> List.head |> Maybe.map .shot_id |> Maybe.withDefault ""
                        in
                        ( { model
                            | project = p
                            , selectedShotId = firstId
                            , showImport = False
                            , importError = ""
                            , copyFlash = "import"
                          }
                        , Cmd.none
                        )

                Err err ->
                    ( { model | importError = D.errorToString err }, Cmd.none )

        PickFile ->
            ( model, pickFile () )

        FileLoaded content ->
            ( { model | importDraft = content, importError = "", showImport = True }, Cmd.none )

        LocalLoaded content ->
            if String.isEmpty content then
                ( model, Cmd.none )

            else
                case D.decodeString decodeProject content of
                    Ok p ->
                        if List.isEmpty p.shots then
                            ( model, Cmd.none )

                        else
                            let
                                firstId =
                                    p.shots |> List.head |> Maybe.map .shot_id |> Maybe.withDefault ""
                            in
                            ( { model | project = p, selectedShotId = firstId }, Cmd.none )

                    Err _ ->
                        ( model, Cmd.none )

        LoadSample ->
            let
                p =
                    Sample.defaultProject

                firstId =
                    p.shots |> List.head |> Maybe.map .shot_id |> Maybe.withDefault ""
            in
            ( { model
                | project = p
                , selectedShotId = firstId
                , showImport = False
                , importError = ""
                , copyFlash = ""
              }
            , Cmd.none
            )

        UpdateShotId newId ->
            let
                updated =
                    updateSelectedShot (\s -> { s | shot_id = newId }) model
            in
            ( { updated | selectedShotId = newId, copyFlash = "" }, Cmd.none )

        UpdateShotDuration s ->
            let
                n =
                    String.toFloat s |> Maybe.withDefault 0
            in
            ( updateSelectedShot (\shot -> { shot | duration_sec = n }) model, Cmd.none )

        UpdateConstraint field val ->
            updateSelectedShot
                (\shot ->
                    let
                        gc =
                            shot.global_constraints

                        gcNext =
                            case field of
                                "clean_frame_prefix" ->
                                    { gc | clean_frame_prefix = val }

                                "style" ->
                                    { gc | style = val }

                                "lighting" ->
                                    { gc | lighting = val }

                                _ ->
                                    gc
                    in
                    { shot | global_constraints = gcNext }
                )
                model
                |> noCmd

        UpdateAudioTrack field val ->
            updateSelectedShot
                (\shot ->
                    let
                        at =
                            shot.audio_track

                        atNext =
                            case field of
                                "soundscape" ->
                                    { at | soundscape = val }

                                "accent_rule" ->
                                    { at | accent_rule = val }

                                "music_prompt" ->
                                    { at | music_prompt = val }

                                "music_duration" ->
                                    { at | music_duration = String.toFloat val |> Maybe.withDefault 0 }

                                _ ->
                                    at
                    in
                    { shot | audio_track = atNext }
                )
                model
                |> noCmd

        AddBeat ->
            updateSelectedShot
                (\shot ->
                    let
                        newId =
                            uniqueId (\id -> List.any (\b -> b.beat_id == id) shot.beats) ("beat_" ++ String.fromInt (List.length shot.beats + 1))

                        beat =
                            { emptyBeat | beat_id = newId, time_range = "00:00-00:02" }
                    in
                    { shot | beats = shot.beats ++ [ beat ] }
                )
                model
                |> noCmd

        DeleteBeat beatId ->
            updateSelectedShot
                (\shot -> { shot | beats = List.filter (\b -> b.beat_id /= beatId) shot.beats })
                model
                |> noCmd

        UpdateBeatTime beatId t ->
            updateBeat beatId (\b -> { b | time_range = t }) model |> noCmd

        UpdateCamera beatId field val ->
            updateBeat beatId
                (\b ->
                    let
                        c =
                            b.camera

                        cNext =
                            case field of
                                "framing" ->
                                    { c | framing = val }

                                "movement" ->
                                    { c | movement = val }

                                _ ->
                                    c
                    in
                    { b | camera = cNext }
                )
                model
                |> noCmd

        SetLocationRef beatId mv ->
            updateBeat beatId (\b -> { b | location_ref = mv }) model |> noCmd

        AddAction beatId ->
            updateSelectedShot
                (\shot ->
                    let
                        firstSubject =
                            shot.refs
                                |> List.filter (\( k, _ ) -> not (String.startsWith "audio_" k))
                                |> List.head
                                |> Maybe.map Tuple.first

                        defaultSlots =
                            case firstSubject of
                                Just k ->
                                    Dict.singleton "x1" { emptySlot | kind = "ref", target = k }

                                Nothing ->
                                    Dict.empty

                        addTo b =
                            if b.beat_id == beatId then
                                let
                                    connector =
                                        if List.isEmpty b.actions then
                                            ""

                                        else
                                            "gi'e"

                                    action =
                                        { selbri = "sanli", connector = connector, slots = defaultSlots }
                                in
                                { b | actions = b.actions ++ [ action ] }

                            else
                                b
                    in
                    { shot | beats = List.map addTo shot.beats }
                )
                model
                |> noCmd

        DeleteAction beatId idx ->
            updateBeat beatId (\b -> { b | actions = removeAt idx b.actions }) model |> noCmd

        UpdateActionSelbri beatId idx val ->
            let
                newVal =
                    if val == "__custom__" then
                        "custom"

                    else if String.isEmpty val then
                        "custom"

                    else
                        val

                changeSelbri action =
                    if action.selbri == newVal then
                        action

                    else
                        { action
                            | selbri = newVal
                            , slots =
                                case Dict.get "x1" action.slots of
                                    Just x1 ->
                                        if x1.kind == "empty" && String.isEmpty x1.motion && String.isEmpty x1.op then
                                            Dict.empty

                                        else
                                            Dict.singleton "x1" { x1 | motion = "", op = "" }

                                    Nothing ->
                                        Dict.empty
                        }
            in
            updateAction beatId idx changeSelbri model |> noCmd

        UpdateActionConnector beatId idx val ->
            updateAction beatId idx (\a -> { a | connector = val }) model |> noCmd

        UpdateSlotKind beatId idx slotName kind ->
            updateSlot beatId idx slotName
                (\old ->
                    if kind == "empty" then
                        { old
                            | kind = "empty"
                            , target = ""
                            , from_beat = ""
                            , action_index = 0
                            , slot = ""
                            , text = ""
                            , en = ""
                            , lojban = ""
                            , attrs = []
                        }

                    else if old.kind == kind then
                        old

                    else
                        { emptySlot
                            | kind = kind
                            , motion = old.motion
                            , op = old.op
                            , lang = "zh"
                        }
                )
                model
                |> noCmd

        UpdateSlotField beatId idx slotName field val ->
            updateSlot beatId idx slotName
                (\old ->
                    case field of
                        "target" ->
                            { old | target = val }

                        "text" ->
                            { old | text = val }

                        "lang" ->
                            { old | lang = val }

                        "en" ->
                            { old | en = val }

                        "lojban" ->
                            { old | lojban = val }

                        "attrs" ->
                            { old | attrs = splitAttrs val }

                        "motion" ->
                            { old | motion = val }

                        "op" ->
                            { old | op = val }

                        _ ->
                            old
                )
                model
                |> noCmd

        PickRefSlot beatId idx slotName key ->
            if String.isEmpty key then
                updateSlot beatId idx slotName
                    (\old ->
                        { old
                            | kind = "empty"
                            , from_beat = ""
                            , action_index = 0
                            , slot = ""
                        }
                    )
                    model
                    |> noCmd

            else
                let
                    ( fromBeat, ai, sName ) =
                        parseCandidateKey key
                in
                updateSlot beatId idx slotName
                    (\old ->
                        { old
                            | kind = "ref_slot"
                            , from_beat = fromBeat
                            , action_index = ai
                            , slot = sName
                        }
                    )
                    model
                    |> noCmd

        ToggleLipsClosed beatId val ->
            updateBeat beatId (\b -> { b | lips_closed = val }) model |> noCmd

        ToggleAudioBinding beatId on ->
            updateSelectedShot
                (\shot ->
                    let
                        firstSubject =
                            shot.refs
                                |> List.filter (\( k, _ ) -> not (String.startsWith "audio_" k))
                                |> List.head
                                |> Maybe.map Tuple.first
                                |> Maybe.withDefault ""

                        firstAudio =
                            shot.refs
                                |> List.filter (\( k, _ ) -> String.startsWith "audio_" k)
                                |> List.head
                                |> Maybe.map Tuple.first
                                |> Maybe.withDefault ""
                    in
                    { shot
                        | beats =
                            List.map
                                (\b ->
                                    if b.beat_id == beatId then
                                        { b
                                            | audio_binding =
                                                if on then
                                                    Just { speaker_ref = firstSubject, voice_ref = firstAudio }

                                                else
                                                    Nothing
                                        }

                                    else
                                        b
                                )
                                shot.beats
                    }
                )
                model
                |> noCmd

        UpdateAudioBinding beatId field val ->
            updateBeat beatId
                (\b ->
                    { b
                        | audio_binding =
                            Maybe.map
                                (\ab ->
                                    case field of
                                        "speaker_ref" ->
                                            { ab | speaker_ref = val }

                                        "voice_ref" ->
                                            { ab | voice_ref = val }

                                        _ ->
                                            ab
                                )
                                b.audio_binding
                    }
                )
                model
                |> noCmd

        ToggleOnScreenText beatId on ->
            updateBeat beatId
                (\b ->
                    { b
                        | on_screen_text =
                            if on then
                                Just { text = "", render_mode = "visible on-screen text" }

                            else
                                Nothing
                    }
                )
                model
                |> noCmd

        UpdateOnScreenText beatId field val ->
            updateBeat beatId
                (\b ->
                    { b
                        | on_screen_text =
                            Maybe.map
                                (\ost ->
                                    case field of
                                        "text" ->
                                            { ost | text = val }

                                        "render_mode" ->
                                            { ost | render_mode = val }

                                        _ ->
                                            ost
                                )
                                b.on_screen_text
                    }
                )
                model
                |> noCmd

        AddStateEffect beatId ->
            updateSelectedShot
                (\shot ->
                    let
                        target =
                            shot.refs
                                |> List.filter (\( k, _ ) -> not (String.startsWith "audio_" k))
                                |> List.head
                                |> Maybe.map Tuple.first
                                |> Maybe.withDefault ""

                        addTo b =
                            if b.beat_id == beatId then
                                { b
                                    | state_effects =
                                        b.state_effects ++ [ { target = target, field = "", value = "" } ]
                                }

                            else
                                b
                    in
                    { shot | beats = List.map addTo shot.beats }
                )
                model
                |> noCmd

        UpdateStateEffect beatId idx field val ->
            updateBeat beatId
                (\b ->
                    { b
                        | state_effects =
                            List.indexedMap
                                (\i eff ->
                                    if i == idx then
                                        case field of
                                            "target" ->
                                                { eff | target = val }

                                            "field" ->
                                                { eff | field = val }

                                            "value" ->
                                                { eff | value = val }

                                            _ ->
                                                eff

                                    else
                                        eff
                                )
                                b.state_effects
                    }
                )
                model
                |> noCmd

        DeleteStateEffect beatId idx ->
            updateBeat beatId (\b -> { b | state_effects = removeAt idx b.state_effects }) model |> noCmd

        SetMountPick v ->
            if String.isEmpty v then
                ( { model | mountPick = "" }, Cmd.none )

            else
                mountRef v model |> noCmd

        AddShotRef refId ->
            mountRef refId model |> noCmd

        RemoveShotRef refKey ->
            updateSelectedShot
                (\shot ->
                    { shot
                        | refs = List.filter (\( k, _ ) -> k /= refKey) shot.refs
                        , initial_states = Dict.remove refKey shot.initial_states
                    }
                )
                model
                |> noCmd

        AddInitialStateField refKey ->
            updateSelectedShot
                (\shot ->
                    let
                        states =
                            Dict.get refKey shot.initial_states |> Maybe.withDefault Dict.empty

                        newKey =
                            uniqueId (\k -> Dict.member k states) "state"
                    in
                    { shot
                        | initial_states =
                            Dict.insert refKey (Dict.insert newKey "" states) shot.initial_states
                    }
                )
                model
                |> noCmd

        UpdateInitialStateField refKey oldKey field val ->
            updateSelectedShot
                (\shot ->
                    let
                        states =
                            Dict.get refKey shot.initial_states |> Maybe.withDefault Dict.empty

                        statesNext =
                            case field of
                                "key" ->
                                    if oldKey == val then
                                        states

                                    else
                                        let
                                            existing =
                                                Dict.get oldKey states |> Maybe.withDefault ""
                                        in
                                        Dict.insert val existing (Dict.remove oldKey states)

                                "value" ->
                                    Dict.insert oldKey val states

                                _ ->
                                    states
                    in
                    { shot | initial_states = Dict.insert refKey statesNext shot.initial_states }
                )
                model
                |> noCmd

        DeleteInitialStateField refKey key ->
            updateSelectedShot
                (\shot ->
                    let
                        states =
                            Dict.get refKey shot.initial_states |> Maybe.withDefault Dict.empty
                    in
                    { shot | initial_states = Dict.insert refKey (Dict.remove key states) shot.initial_states }
                )
                model
                |> noCmd

        AddReference ->
            let
                p =
                    model.project

                newId =
                    uniqueId (\id -> List.any (\r -> r.id == id) p.references) ("ref_" ++ String.fromInt (List.length p.references + 1))

                newRef =
                    { id = newId, ref_type = "character", name = "新資產", prompt = "" }
            in
            ( { model | project = { p | references = p.references ++ [ newRef ] } }, Cmd.none )

        UpdateReference idx field val ->
            let
                p =
                    model.project

                updateRef i r =
                    if i == idx then
                        case field of
                            "name" ->
                                { r | name = val }

                            "ref_type" ->
                                { r | ref_type = val }

                            "prompt" ->
                                { r | prompt = val }

                            _ ->
                                r

                    else
                        r
            in
            ( { model | project = { p | references = List.indexedMap updateRef p.references } }, Cmd.none )

        DeleteReference idx ->
            let
                p =
                    model.project
            in
            ( { model | project = { p | references = removeAt idx p.references } }, Cmd.none )


mountRef : String -> Model -> Model
mountRef refId model =
    let
        updated =
            updateSelectedShot
                (\shot ->
                    case List.filter (\r -> r.id == refId) model.project.references |> List.head of
                        Nothing ->
                            shot

                        Just r ->
                            let
                                prefix =
                                    if r.ref_type == "audio" then
                                        "audio_"

                                    else
                                        "subject_"

                                keys =
                                    List.map Tuple.first shot.refs

                                nums =
                                    keys
                                        |> List.filter (String.startsWith prefix)
                                        |> List.filterMap (\k -> String.dropLeft (String.length prefix) k |> String.toInt)

                                n =
                                    (List.maximum nums |> Maybe.withDefault 0) + 1

                                key =
                                    uniqueId (\k -> List.member k keys) (prefix ++ String.fromInt n)
                            in
                            { shot | refs = shot.refs ++ [ ( key, refId ) ] }
                )
                model
    in
    { updated | mountPick = "" }


noCmd : Model -> ( Model, Cmd Msg )
noCmd model =
    ( model, Cmd.none )


uniqueId : (String -> Bool) -> String -> String
uniqueId exists base =
    if not (exists base) then
        base

    else
        let
            go n =
                let
                    candidate =
                        base ++ "_" ++ String.fromInt n
                in
                if exists candidate then
                    go (n + 1)

                else
                    candidate
        in
        go 2


removeAt : Int -> List a -> List a
removeAt idx list =
    List.take idx list ++ List.drop (idx + 1) list


takeWhile : (a -> Bool) -> List a -> List a
takeWhile pred list =
    case list of
        [] ->
            []

        x :: xs ->
            if pred x then
                x :: takeWhile pred xs

            else
                []


splitAttrs : String -> List String
splitAttrs s =
    s
        |> String.split ","
        |> List.map String.trim
        |> List.filter (not << String.isEmpty)


parseCandidateKey : String -> ( String, Int, String )
parseCandidateKey key =
    case String.split "|" key of
        [ b, i, s ] ->
            ( b, String.toInt i |> Maybe.withDefault 0, s )

        _ ->
            ( "", 0, "" )


safeFilename : String -> String
safeFilename s =
    let
        cleaned =
            String.filter (\c -> not (List.member c [ '/', '\\', ':', '*', '?', '"', '<', '>', '|' ])) s
    in
    if String.isEmpty cleaned then
        "project"

    else
        cleaned


formatNum : Float -> String
formatNum n =
    if n == toFloat (floor n) then
        String.fromInt (floor n)

    else
        String.fromFloat n


maybeFromString : String -> Maybe String
maybeFromString s =
    if String.isEmpty s then
        Nothing

    else
        Just s


onSelect : (String -> msg) -> Html.Attribute msg
onSelect tagger =
    HE.on "change" (D.at [ "target", "value" ] D.string |> D.map tagger)



-- ============================================================
-- View helpers
-- ============================================================


activeTab : String -> String -> String
activeTab current target =
    if current == target then
        " active"

    else
        ""


refTypeLabel : String -> String
refTypeLabel rt =
    case rt of
        "character" ->
            "角色"

        "env" ->
            "場景"

        "audio" ->
            "音色"

        _ ->
            rt


withCurrent : String -> List ( String, String ) -> List ( String, String )
withCurrent current opts =
    if String.isEmpty current || List.any (\( v, _ ) -> v == current) opts then
        opts

    else
        ( current, current ) :: opts


selectBox : String -> String -> List ( String, String ) -> (String -> Msg) -> Html Msg
selectBox cls current opts toMsg =
    select [ class ("select " ++ cls), value current, onSelect toMsg ]
        (List.map (\( v, l ) -> option [ value v, selected (v == current) ] [ text l ]) opts)


cameraFramingOptions : List ( String, String )
cameraFramingOptions =
    [ ( "Wide shot", "Wide shot 遠景" )
    , ( "Full shot", "Full shot 全景" )
    , ( "Medium shot", "Medium shot 中景" )
    , ( "Medium close-up", "Medium close-up 中近景" )
    , ( "Close-up", "Close-up 特寫" )
    , ( "Extreme close-up", "Extreme close-up 大特寫" )
    , ( "Insert close-up", "Insert close-up 插入特寫" )
    , ( "Over-the-shoulder shot", "Over-the-shoulder shot 過肩" )
    , ( "Low-angle shot", "Low-angle shot 低角度" )
    , ( "High-angle shot", "High-angle shot 俯角" )
    ]


cameraMovementOptions : List ( String, String )
cameraMovementOptions =
    [ ( "static", "static 固定" )
    , ( "slow push-in", "slow push-in 緩推" )
    , ( "slow pull-out", "slow pull-out 緩拉" )
    , ( "handheld", "handheld 手持" )
    , ( "pan left", "pan left 左搖" )
    , ( "pan right", "pan right 右搖" )
    , ( "tilt up", "tilt up 上搖" )
    , ( "tilt down", "tilt down 下搖" )
    , ( "tracking shot", "tracking shot 跟拍" )
    , ( "rack focus", "rack focus 移焦" )
    ]


connectorOptions : List ( String, String )
connectorOptions =
    [ ( "", "起始 bridi" )
    , ( "gi'e", "gi'e（並列 and，共用主詞）" )
    , ( "ba", "ba（順接 then）" )
    ]


onScreenModes : List ( String, String )
onScreenModes =
    [ ( "visible on-screen text", "visible on-screen text" )
    , ( "stylized title card", "stylized title card" )
    , ( "lower-third caption", "lower-third caption" )
    , ( "neon sign text", "neon sign text" )
    ]


type alias RefSlotCandidate =
    { beatId : String
    , actionIndex : Int
    , slotName : String
    , slotValue : SlotValue
    }


refSlotCandidates : ShotAst -> Beat -> Int -> List RefSlotCandidate
refSlotCandidates shot currentBeat currentActionIdx =
    let
        isCurrent b =
            b.beat_id == currentBeat.beat_id

        before =
            takeWhile (not << isCurrent) shot.beats

        fromBeat beat maxCount =
            List.indexedMap Tuple.pair beat.actions
                |> List.filter (\( ai, _ ) -> ai < maxCount)
                |> List.concatMap
                    (\( ai, act ) ->
                        Dict.toList act.slots
                            |> List.filter (\( _, sv ) -> sv.kind /= "empty")
                            |> List.map
                                (\( sName, sv ) ->
                                    { beatId = beat.beat_id
                                    , actionIndex = ai
                                    , slotName = sName
                                    , slotValue = sv
                                    }
                                )
                    )
    in
    (List.concatMap (\b -> fromBeat b (List.length b.actions)) before
        ++ fromBeat currentBeat currentActionIdx
    )
        |> List.reverse



-- ============================================================
-- View
-- ============================================================


view : Model -> Html Msg
view model =
    let
        selectedShot =
            findShot model.selectedShotId model.project.shots
    in
    div [ class "app" ]
        [ viewHeader model
        , div [ class "workspace" ]
            [ viewLeft model selectedShot
            , viewCenter model selectedShot
            , viewRight model selectedShot
            ]
        , if model.showImport then
            viewImportModal model

          else
            text ""
        ]


viewHeader : Model -> Html Msg
viewHeader model =
    header [ class "topbar" ]
        [ div [ class "brand" ]
            [ div [ class "brand-mark" ] [ text "L" ]
            , div [ class "brand-text" ]
                [ h1 [] [ text "Lojban Prompt Studio" ]
                , span [] [ text "邏輯語分鏡 IR → 影片提示詞編譯器" ]
                ]
            ]
        , div [ class "project-title-wrap" ]
            [ span [ class "mini-label" ] [ text "專案" ]
            , input [ class "title-input", value model.project.title, onInput SetTitle, placeholder "專案名稱" ] []
            ]
        , div [ class "shot-tabs" ]
            (List.map (viewShotTab model) model.project.shots
                ++ [ button [ class "btn ghost small", onClick AddShot ] [ text "＋ 新鏡頭" ] ]
            )
        , div [ class "top-actions" ]
            [ button [ class "btn ghost small", onClick OpenImport ] [ text "匯入 JSON" ]
            , button [ class "btn ghost small", onClick ExportProject ]
                [ text
                    (if model.copyFlash == "export" then
                        "已匯出 ✓"

                     else
                        "匯出 JSON"
                    )
                ]
            , button [ class "btn primary small", onClick CopyPrompt ]
                [ text
                    (if model.copyFlash == "prompt" then
                        "已複製 ✓"

                     else
                        "複製 Prompt"
                    )
                ]
            ]
        ]


viewShotTab : Model -> ShotAst -> Html Msg
viewShotTab model shot =
    button
        [ class ("shot-tab" ++ activeTab model.selectedShotId shot.shot_id)
        , onClick (SelectShot shot.shot_id)
        , title shot.shot_id
        ]
        [ text shot.shot_id ]



-- ============================================================
-- Left panel
-- ============================================================


viewLeft : Model -> Maybe ShotAst -> Html Msg
viewLeft model maybeShot =
    aside [ class "panel left-panel" ]
        [ div [ class "panel-tabs" ]
            [ button [ class ("tab" ++ activeTab model.leftTab "assets"), onClick (SetLeftTab "assets") ] [ text "資產與狀態" ]
            , button [ class ("tab" ++ activeTab model.leftTab "lexicon"), onClick (SetLeftTab "lexicon") ] [ text ("詞庫 " ++ String.fromInt (List.length Lexicon.entries)) ]
            ]
        , case ( model.leftTab, maybeShot ) of
            ( "lexicon", _ ) ->
                viewLexicon

            ( _, Just shot ) ->
                viewAssets model shot

            _ ->
                div [ class "panel-body" ] [ p [ class "empty-hint" ] [ text "尚無鏡頭。" ] ]
        ]


viewAssets : Model -> ShotAst -> Html Msg
viewAssets model shot =
    let
        compiled =
            compileShot model.project.references shot

        subjectTags =
            Dict.fromList (List.map (\i -> ( i.refKey, i.subjectTag )) compiled.registry)
    in
    div [ class "panel-body" ]
        [ section [ class "side-section" ]
            [ h3 [] [ text "本鏡頭資產" ]
            , p [ class "hint" ] [ text "分鏡內以 refKey 引用；編譯器依掛載順序自動分配 <Subject N> / <Picture N> / <Audio N>。" ]
            , div [ class "mounted-list" ] (List.map (viewMountedRef model shot compiled subjectTags) shot.refs)
            , select [ class "select", value model.mountPick, onSelect SetMountPick ]
                (option [ value "", selected (model.mountPick == "") ] [ text "＋ 掛載資產到本鏡頭…" ]
                    :: List.map
                        (\r -> option [ value r.id, selected (model.mountPick == r.id) ] [ text (refTypeLabel r.ref_type ++ "・" ++ r.name) ])
                        model.project.references
                )
            ]
        , section [ class "side-section" ]
            [ h3 [] [ text "狀態時間軸（最終狀態）" ]
            , p [ class "hint" ] [ text "initial_states 起始，依序套用各 beat 的 state_effects；下方為編譯後的 final_states。" ]
            , viewFinalStates compiled.subjectMap compiled.finalStates
            ]
        , details [ class "fold" ]
            [ summary [] [ text ("全域參考庫 references（" ++ String.fromInt (List.length model.project.references) ++ "）") ]
            , div [ class "ref-list" ] (List.indexedMap (viewReferenceEditor model) model.project.references)
            , button [ class "btn ghost small", onClick AddReference ] [ text "＋ 新增資產" ]
            ]
        ]


viewMountedRef : Model -> ShotAst -> CompiledShot -> Dict String String -> ( String, String ) -> Html Msg
viewMountedRef _ shot compiled _ ( refKey, refId ) =
    let
        info =
            Dict.get refKey compiled.subjectMap

        tag =
            info |> Maybe.map .subjectTag |> Maybe.withDefault refKey

        mediaTag =
            info |> Maybe.map .mediaTag |> Maybe.withDefault ""

        meta =
            Maybe.map .meta info

        isAudio =
            info |> Maybe.map .isAudio |> Maybe.withDefault (String.startsWith "audio_" refKey)

        tagClass =
            if String.startsWith "<Subject" tag then
                "tag subject"

            else if String.startsWith "<Picture" tag then
                "tag picture"

            else
                "tag audio"

        initStates =
            Dict.get refKey shot.initial_states |> Maybe.withDefault Dict.empty
    in
    div [ class "asset-card" ]
        [ div [ class "asset-head" ]
            [ span [ class tagClass ] [ text tag ]
            , code [ class "refkey" ] [ text refKey ]
            , if String.isEmpty mediaTag || mediaTag == tag then
                text ""

              else
                span [ class "tag soft" ] [ text mediaTag ]
            , button [ class "icon-btn", title "從本鏡頭移除", onClick (RemoveShotRef refKey) ] [ text "×" ]
            ]
        , div [ class "asset-name" ] [ text (meta |> Maybe.map .name |> Maybe.withDefault refId) ]
        , div [ class "asset-prompt" ] [ text (meta |> Maybe.map .prompt |> Maybe.withDefault "（找不到對應的 reference）") ]
        , if isAudio then
            div [ class "asset-audio-note" ] [ text "音色參考：僅作為 <Audio N> 聲線綁定，不佔用 <Subject N> 編號。" ]

          else
            div [ class "state-editor" ]
                [ div [ class "mini-label" ] [ text "初始狀態 initial_states" ]
                , div [ class "state-rows" ] (List.map (viewInitialStateRow refKey) (Dict.toList initStates))
                , button [ class "btn ghost tiny", onClick (AddInitialStateField refKey) ] [ text "＋ 狀態欄位" ]
                ]
        ]


viewInitialStateRow : String -> ( String, String ) -> Html Msg
viewInitialStateRow refKey ( k, val ) =
    div [ class "state-row" ]
        [ input [ class "input input-xs key-input", placeholder "欄位（如 wardrobe）", value k, onInput (UpdateInitialStateField refKey k "key") ] []
        , input [ class "input input-xs", placeholder "狀態值", value val, onInput (UpdateInitialStateField refKey k "value") ] []
        , button [ class "icon-btn", title "刪除狀態欄位", onClick (DeleteInitialStateField refKey k) ] [ text "×" ]
        ]


viewFinalStates : Dict String SubjectInfo -> Dict String (Dict String String) -> Html Msg
viewFinalStates subjectMap finalStates =
    let
        entries =
            finalStates
                |> Dict.toList
                |> List.filter (\( k, _ ) -> not (String.startsWith "audio_" k))

        viewEntry ( refKey, fields ) =
            let
                tag =
                    Dict.get refKey subjectMap
                        |> Maybe.map (\i -> i.subjectTag ++ " " ++ i.meta.name)
                        |> Maybe.withDefault refKey

                chips =
                    fields
                        |> Dict.toList
                        |> List.filter (\( _, v ) -> not (String.isEmpty v))
                        |> List.map
                            (\( k, v ) ->
                                div [ class "state-chip" ]
                                    [ span [ class "state-chip-key" ] [ text k ]
                                    , text (": " ++ v)
                                    ]
                            )
            in
            div [ class "final-state-group" ]
                [ div [ class "mini-label" ] [ text tag ]
                , if List.isEmpty chips then
                    span [ class "muted" ] [ text "（無狀態）" ]

                  else
                    div [ class "chips" ] chips
                ]
    in
    if List.isEmpty entries then
        p [ class "muted small" ] [ text "尚無狀態資料。" ]

    else
        div [ class "final-states" ] (List.map viewEntry entries)


viewReferenceEditor : Model -> Int -> Reference -> Html Msg
viewReferenceEditor _ idx r =
    div [ class "ref-editor" ]
        [ div [ class "ref-editor-head" ]
            [ code [ class "ref-id" ] [ text r.id ]
            , select [ class "select select-sm", value r.ref_type, onSelect (UpdateReference idx "ref_type") ]
                [ option [ value "character", selected (r.ref_type == "character") ] [ text "character 角色" ]
                , option [ value "env", selected (r.ref_type == "env") ] [ text "env 場景" ]
                , option [ value "audio", selected (r.ref_type == "audio") ] [ text "audio 音色" ]
                ]
            , button [ class "icon-btn", title "刪除資產", onClick (DeleteReference idx) ] [ text "×" ]
            ]
        , input [ class "input input-sm", placeholder "資產名稱", value r.name, onInput (UpdateReference idx "name") ] []
        , textarea [ class "textarea textarea-sm", placeholder "英文視覺描述 prompt（subject_definitions 會取冒號前第一段）", onInput (UpdateReference idx "prompt") ] [ text r.prompt ]
        ]


viewLexicon : Html Msg
viewLexicon =
    div [ class "panel-body" ]
        [ p [ class "hint" ] [ text "28 個高頻視覺 gismu。動作下拉選單依分類分組；槽位會自動依詞條切換，未收錄的動詞可用自訂 selbri。" ]
        , div [ class "lex-list" ] (List.map viewCategory Lexicon.categoryOrder)
        ]


viewCategory : String -> Html Msg
viewCategory cat =
    let
        items =
            List.filter (\e -> e.category == cat) Lexicon.entries
    in
    if List.isEmpty items then
        text ""

    else
        div [ class "lex-cat" ]
            [ h4 [] [ text (Lexicon.categoryLabel cat) ]
            , div [] (List.map viewLexEntry items)
            ]


viewLexEntry : Lexicon.LexiconEntry -> Html Msg
viewLexEntry e =
    div [ class "lex-entry" ]
        [ div [ class "lex-head" ]
            [ code [ class "lex-selbri" ] [ text e.selbri ]
            , span [ class "lex-zh" ] [ text e.zh ]
            ]
        , div [ class "lex-slots" ]
            (List.map (\( k, l ) -> span [ class "slot-chip" ] [ text (k ++ " " ++ l) ]) e.slots)
        , if List.isEmpty e.stateHints then
            text ""

          else
            div [ class "lex-hints" ]
                (List.map (\h -> span [ class "hint-chip" ] [ text ("state: " ++ h) ]) e.stateHints)
        ]



-- ============================================================
-- Center panel
-- ============================================================


viewCenter : Model -> Maybe ShotAst -> Html Msg
viewCenter model maybeShot =
    div [ class "panel center-panel" ]
        (case maybeShot of
            Nothing ->
                [ div [ class "panel-body" ] [ p [ class "empty-hint" ] [ text "沒有可編輯的鏡頭，請新增鏡頭或匯入專案。" ] ] ]

            Just shot ->
                let
                    compiled =
                        compileShot model.project.references shot

                    mounted =
                        List.map
                            (\( k, _ ) ->
                                ( k
                                , Dict.get k compiled.subjectMap
                                    |> Maybe.map (\i -> i.subjectTag ++ " " ++ i.meta.name)
                                    |> Maybe.withDefault k
                                )
                            )
                            shot.refs

                    subjectTags =
                        Dict.fromList
                            (List.map
                                (\( k, _ ) ->
                                    ( k
                                    , Dict.get k compiled.subjectMap
                                        |> Maybe.map .subjectTag
                                        |> Maybe.withDefault k
                                    )
                                )
                                shot.refs
                            )
                in
                [ div [ class "panel-body" ]
                    [ viewShotMeta model shot
                    , div [ class "beats-header" ]
                        [ div []
                            [ h2 [] [ text "時間軸 beats" ]
                            , span [ class "muted small" ]
                                [ text
                                    (String.fromInt (List.length shot.beats)
                                        ++ " 個 beat・"
                                        ++ formatNum shot.duration_sec
                                        ++ " 秒"
                                    )
                                ]
                            ]
                        , button [ class "btn primary small", onClick AddBeat ] [ text "＋ 新增 beat" ]
                        ]
                    , div [ class "beats" ]
                        (List.indexedMap
                            (\i beat -> viewBeatCard model shot compiled mounted subjectTags i beat)
                            shot.beats
                        )
                    , if List.isEmpty shot.beats then
                        p [ class "empty-hint" ] [ text "尚無 beat，點擊「新增 beat」開始建立分鏡。" ]

                      else
                        text ""
                    ]
                ]
        )


viewShotMeta : Model -> ShotAst -> Html Msg
viewShotMeta model shot =
    div [ class "card shot-meta" ]
        [ div [ class "card-head" ]
            [ h2 [] [ text "鏡頭設定" ]
            , if List.length model.project.shots > 1 then
                button [ class "btn danger ghost small", onClick (DeleteShot shot.shot_id) ] [ text "刪除此鏡頭" ]

              else
                text ""
            ]
        , div [ class "form-grid two" ]
            [ label [ class "field" ]
                [ span [] [ text "shot_id" ]
                , input [ class "input", value shot.shot_id, onInput UpdateShotId ] []
                ]
            , label [ class "field" ]
                [ span [] [ text "duration_sec（秒）" ]
                , input [ class "input", type_ "number", step "1", value (formatNum shot.duration_sec), onInput UpdateShotDuration ] []
                ]
            ]
        , details [ class "fold" ]
            [ summary [] [ text "全域約束 global_constraints" ]
            , div [ class "form-grid" ]
                [ label [ class "field" ]
                    [ span [] [ text "clean_frame_prefix" ]
                    , input [ class "input", value shot.global_constraints.clean_frame_prefix, onInput (UpdateConstraint "clean_frame_prefix") ] []
                    ]
                , label [ class "field" ]
                    [ span [] [ text "style" ]
                    , input [ class "input", value shot.global_constraints.style, onInput (UpdateConstraint "style") ] []
                    ]
                , label [ class "field" ]
                    [ span [] [ text "lighting" ]
                    , input [ class "input", value shot.global_constraints.lighting, onInput (UpdateConstraint "lighting") ] []
                    ]
                ]
            ]
        , details [ class "fold" ]
            [ summary [] [ text "聲音軌 audio_track" ]
            , div [ class "form-grid" ]
                [ label [ class "field" ]
                    [ span [] [ text "soundscape" ]
                    , input [ class "input", value shot.audio_track.soundscape, onInput (UpdateAudioTrack "soundscape") ] []
                    ]
                , label [ class "field" ]
                    [ span [] [ text "accent_rule" ]
                    , input [ class "input", value shot.audio_track.accent_rule, onInput (UpdateAudioTrack "accent_rule") ] []
                    ]
                , label [ class "field" ]
                    [ span [] [ text "music_prompt" ]
                    , input [ class "input", value shot.audio_track.music_prompt, onInput (UpdateAudioTrack "music_prompt") ] []
                    ]
                , label [ class "field" ]
                    [ span [] [ text "music_duration（秒）" ]
                    , input [ class "input", type_ "number", step "1", value (formatNum shot.audio_track.music_duration), onInput (UpdateAudioTrack "music_duration") ] []
                    ]
                ]
            ]
        ]


viewBeatCard : Model -> ShotAst -> CompiledShot -> List ( String, String ) -> Dict String String -> Int -> Beat -> Html Msg
viewBeatCard model shot compiled mounted subjectTags beatIndex beat =
    let
        lojbanLine =
            List.drop beatIndex compiled.lojbanBeats |> List.head |> Maybe.withDefault ""

        locationOpts =
            ( "", "（無 location_ref）" ) :: mounted

        locationVal =
            Maybe.withDefault "" beat.location_ref
    in
    div [ class "card beat-card" ]
        [ div [ class "beat-head" ]
            [ div [ class "beat-head-left" ]
                [ span [ class "shot-badge" ] [ text ("[Shot " ++ String.fromInt (beatIndex + 1) ++ "]") ]
                , code [ class "beat-id" ] [ text beat.beat_id ]
                , input [ class "input time-input", placeholder "00:00-00:03", value beat.time_range, onInput (UpdateBeatTime beat.beat_id) ] []
                ]
            , button [ class "icon-btn", title "刪除此 beat", onClick (DeleteBeat beat.beat_id) ] [ text "×" ]
            ]
        , div [ class "form-grid three" ]
            [ label [ class "field" ]
                [ span [] [ text "camera.framing" ]
                , selectBox "" beat.camera.framing (withCurrent beat.camera.framing cameraFramingOptions) (UpdateCamera beat.beat_id "framing")
                ]
            , label [ class "field" ]
                [ span [] [ text "camera.movement" ]
                , selectBox "" beat.camera.movement (withCurrent beat.camera.movement cameraMovementOptions) (UpdateCamera beat.beat_id "movement")
                ]
            , label [ class "field" ]
                [ span [] [ text "location_ref（vi <Subject>）" ]
                , selectBox "" locationVal locationOpts (SetLocationRef beat.beat_id << maybeFromString)
                ]
            ]
        , div [ class "subsection" ]
            [ div [ class "subsection-head" ]
                [ h4 [] [ text "動作鏈 actions" ]
                , button [ class "btn ghost small", onClick (AddAction beat.beat_id) ] [ text "＋ 動作" ]
                ]
            , div [ class "actions-list" ]
                (List.indexedMap
                    (\i act -> viewActionBlock model shot compiled mounted subjectTags beat i act)
                    beat.actions
                )
            , if List.isEmpty beat.actions then
                p [ class "muted small" ] [ text "尚未加入動作。點擊「＋ 動作」新增第一個 bridi。" ]

              else
                text ""
            ]
        , viewAudioBindingSection model shot compiled mounted beat
        , viewOnScreenSection beat
        , div [ class "check-row" ]
            [ label [ class "checkbox" ]
                [ input [ type_ "checkbox", checked beat.lips_closed, onCheck (ToggleLipsClosed beat.beat_id) ] []
                , span [] [ text "lips_closed 閉嘴開關" ]
                ]
            , span [ class "hint inline" ] [ text "旁白／電話音時附加 with closed, completely still lips and no jaw movement" ]
            ]
        , viewStateEffectsSection model shot mounted subjectTags beat
        , if String.isEmpty lojbanLine then
            text ""

          else
            div [ class "lojban-foot" ]
                [ span [ class "mini-label" ] [ text "Lojban" ]
                , code [] [ text lojbanLine ]
                ]
        ]


viewSelbriGroup : String -> String -> Html Msg
viewSelbriGroup currentSel cat =
    let
        items =
            List.filter (\e -> e.category == cat) Lexicon.entries
    in
    if List.isEmpty items then
        text ""

    else
        optgroup [ attribute "label" (Lexicon.categoryLabel cat) ]
            (List.map
                (\e ->
                    option [ value e.selbri, selected (e.selbri == currentSel) ]
                        [ text (e.selbri ++ " — " ++ e.zh) ]
                )
                items
            )


viewActionBlock : Model -> ShotAst -> CompiledShot -> List ( String, String ) -> Dict String String -> Beat -> Int -> Action -> Html Msg
viewActionBlock model shot compiled mounted subjectTags beat actIdx act =
    let
        entry =
            Lexicon.entryFor act.selbri

        slotLabels =
            case entry of
                Just e ->
                    e.slots

                Nothing ->
                    [ ( "x1", "槽位 x1" ), ( "x2", "槽位 x2" ), ( "x3", "槽位 x3" ), ( "x4", "槽位 x4" ) ]

        labelKeys =
            List.map Tuple.first slotLabels

        extraKeys =
            act.slots
                |> Dict.keys
                |> List.filter (\k -> not (List.member k labelKeys))
                |> List.sort

        allSlots =
            slotLabels ++ List.map (\k -> ( k, "（多餘槽位）" )) extraKeys

        currentSel =
            if Lexicon.isKnown act.selbri then
                act.selbri

            else
                "__custom__"

        motionVal =
            Dict.get "x3" act.slots |> Maybe.map .motion |> Maybe.withDefault ""

        opVal =
            Dict.get "x2" act.slots |> Maybe.map .op |> Maybe.withDefault ""
    in
    div [ class "action-block" ]
        [ div [ class "action-head" ]
            [ span [ class "action-index" ] [ text ("動作 " ++ String.fromInt (actIdx + 1)) ]
            , select [ class "select select-sm selbri-select", value currentSel, onSelect (UpdateActionSelbri beat.beat_id actIdx) ]
                (List.map (viewSelbriGroup currentSel) Lexicon.categoryOrder
                    ++ [ option [ value "__custom__", selected (currentSel == "__custom__") ] [ text "自訂 selbri…" ] ]
                )
            , selectBox "select-sm connector-select" act.connector connectorOptions (UpdateActionConnector beat.beat_id actIdx)
            , button [ class "icon-btn", title "刪除此動作", onClick (DeleteAction beat.beat_id actIdx) ] [ text "×" ]
            ]
        , if currentSel == "__custom__" then
            div [ class "custom-selbri-row" ]
                [ span [ class "mini-label" ] [ text "自訂 selbri" ]
                , input
                    [ class "input input-sm mono"
                    , placeholder "輸入 gismu 或自訂述詞（如 tavla）"
                    , value
                        (if act.selbri == "custom" then
                            ""

                         else
                            act.selbri
                        )
                    , onInput (UpdateActionSelbri beat.beat_id actIdx)
                    ]
                    []
                ]

          else
            text ""
        , if act.selbri == "punji" then
            div [ class "action-extra-row" ]
                [ span [ class "mini-label" ] [ text "x3.motion" ]
                , selectBox "select-sm"
                    motionVal
                    [ ( "", "placing（一般放置）" ), ( "slam", "slamming（重放／摔）" ) ]
                    (UpdateSlotField beat.beat_id actIdx "x3" "motion")
                ]

          else
            text ""
        , if act.selbri == "kargau" then
            div [ class "action-extra-row" ]
                [ span [ class "mini-label" ] [ text "x2.op" ]
                , selectBox "select-sm"
                    opVal
                    [ ( "", "operating（一般操控）" ), ( "open", "pulling open（打開）" ), ( "close", "closing（關閉）" ) ]
                    (UpdateSlotField beat.beat_id actIdx "x2" "op")
                ]

          else
            text ""
        , div [ class "slot-list" ]
            (List.map
                (\( slotName, slotLabel ) ->
                    viewSlotEditor model shot compiled mounted subjectTags beat actIdx act slotName slotLabel
                )
                allSlots
            )
        ]


viewSlotEditor : Model -> ShotAst -> CompiledShot -> List ( String, String ) -> Dict String String -> Beat -> Int -> Action -> String -> String -> Html Msg
viewSlotEditor model shot compiled mounted subjectTags beat actIdx act slotName slotLabel =
    let
        current =
            Dict.get slotName act.slots

        kind =
            current |> Maybe.map .kind |> Maybe.withDefault "empty"

        val =
            current |> Maybe.withDefault emptySlot
    in
    div [ class "slot-row" ]
        [ div [ class "slot-label" ]
            [ code [] [ text slotName ]
            , span [] [ text (" " ++ slotLabel) ]
            ]
        , div [ class "slot-controls" ]
            [ select [ class "select select-sm slot-kind", value kind, onSelect (UpdateSlotKind beat.beat_id actIdx slotName) ]
                [ option [ value "empty", selected (kind == "empty") ] [ text "（空槽位，自動省略）" ]
                , option [ value "ref", selected (kind == "ref") ] [ text "引用資產 ref" ]
                , option [ value "ref_slot", selected (kind == "ref_slot") ] [ text "沿用前一步 ref_slot（ri）" ]
                , option [ value "quote", selected (kind == "quote") ] [ text "台詞 quote" ]
                , option [ value "attr", selected (kind == "attr") ] [ text "屬性 attr" ]
                , option [ value "entity", selected (kind == "entity") ] [ text "實體 entity" ]
                ]
            , case kind of
                "ref" ->
                    selectBox "select-sm"
                        val.target
                        (("", "（選擇本鏡頭資產）") :: mounted)
                        (UpdateSlotField beat.beat_id actIdx slotName "target")

                "ref_slot" ->
                    viewRefSlotSelect shot subjectTags beat actIdx slotName val

                "quote" ->
                    div [ class "inline-fields" ]
                        [ input
                            [ class "input input-sm grow"
                            , placeholder "台詞內容"
                            , value val.text
                            , onInput (UpdateSlotField beat.beat_id actIdx slotName "text")
                            ]
                            []
                        , selectBox "select-sm lang-select"
                            val.lang
                            [ ( "zh", "zh 中文" ), ( "ja", "ja 日文" ), ( "en", "en 英文" ) ]
                            (UpdateSlotField beat.beat_id actIdx slotName "lang")
                        ]

                "attr" ->
                    input
                        [ class "input input-sm"
                        , placeholder "英文屬性描述（如 calm, decisive tone）"
                        , value val.en
                        , onInput (UpdateSlotField beat.beat_id actIdx slotName "en")
                        ]
                        []

                "entity" ->
                    div [ class "entity-fields" ]
                        [ input
                            [ class "input input-sm"
                            , placeholder "英文實體描述 en（如 dark grey suit jacket）"
                            , value val.en
                            , onInput (UpdateSlotField beat.beat_id actIdx slotName "en")
                            ]
                            []
                        , input
                            [ class "input input-sm mono"
                            , placeholder "Lojban（可選）"
                            , value val.lojban
                            , onInput (UpdateSlotField beat.beat_id actIdx slotName "lojban")
                            ]
                            []
                        , input
                            [ class "input input-sm"
                            , placeholder "修飾詞 attrs（逗號分隔）"
                            , value (String.join ", " val.attrs)
                            , onInput (UpdateSlotField beat.beat_id actIdx slotName "attrs")
                            ]
                            []
                        ]

                _ ->
                    span [ class "muted small" ] [ text "此槽位將自動省略" ]
            ]
        ]


viewRefSlotSelect : ShotAst -> Dict String String -> Beat -> Int -> String -> SlotValue -> Html Msg
viewRefSlotSelect shot subjectTags beat actIdx slotName val =
    let
        candidates =
            refSlotCandidates shot beat actIdx

        currentKey =
            if String.isEmpty val.from_beat then
                ""

            else
                val.from_beat ++ "|" ++ String.fromInt val.action_index ++ "|" ++ val.slot

        opts =
            List.map
                (\cand ->
                    ( cand.beatId ++ "|" ++ String.fromInt cand.actionIndex ++ "|" ++ cand.slotName
                    , "沿用 "
                        ++ cand.beatId
                        ++ "・動作"
                        ++ String.fromInt (cand.actionIndex + 1)
                        ++ "・"
                        ++ cand.slotName
                        ++ "（"
                        ++ slotSummary subjectTags cand.slotValue
                        ++ "）"
                    )
                )
                candidates

        optsWithCurrent =
            if not (String.isEmpty currentKey) && not (List.any (\( k, _ ) -> k == currentKey) opts) then
                opts ++ [ ( currentKey, "目前引用：" ++ currentKey ) ]

            else
                opts
    in
    selectBox "select-sm grow"
        currentKey
        (("", "（選擇前一步的槽位）") :: optsWithCurrent)
        (PickRefSlot beat.beat_id actIdx slotName)


viewAudioBindingSection : Model -> ShotAst -> CompiledShot -> List ( String, String ) -> Beat -> Html Msg
viewAudioBindingSection _ _ _ mounted beat =
    let
        subjectOpts =
            List.filter (\( k, _ ) -> not (String.startsWith "audio_" k)) mounted

        audioOpts =
            List.filter (\( k, _ ) -> String.startsWith "audio_" k) mounted

        audioOptsFinal =
            if List.isEmpty audioOpts then
                mounted

            else
                audioOpts

        quoteInfo =
            beat.actions
                |> List.filterMap (\a -> Dict.get "x2" a.slots)
                |> List.filter (\sv -> sv.kind == "quote")
                |> List.head
    in
    div [ class "subsection" ]
        [ div [ class "subsection-head" ]
            [ label [ class "checkbox" ]
                [ input [ type_ "checkbox", checked (beat.audio_binding /= Nothing), onCheck (ToggleAudioBinding beat.beat_id) ] []
                , span [] [ text "Dialogue / audio_binding" ]
                ]
            , span [ class "hint inline" ] [ text "自動包裝成 Dialogue: ... <d>[lang]...</d>" ]
            ]
        , case beat.audio_binding of
            Just ab ->
                div [ class "audio-binding-box" ]
                    [ div [ class "form-grid two" ]
                        [ label [ class "field" ]
                            [ span [] [ text "speaker_ref（說話者）" ]
                            , selectBox "select-sm" ab.speaker_ref subjectOpts (UpdateAudioBinding beat.beat_id "speaker_ref")
                            ]
                        , label [ class "field" ]
                            [ span [] [ text "voice_ref（聲線 <Audio>）" ]
                            , selectBox "select-sm" ab.voice_ref audioOptsFinal (UpdateAudioBinding beat.beat_id "voice_ref")
                            ]
                        ]
                    , case quoteInfo of
                        Just q ->
                            div [ class "quote-hint" ]
                                [ span [ class "tag soft" ] [ text "quote" ]
                                , text (" 台詞：" ++ q.text ++ " [" ++ q.lang ++ "]")
                                ]

                        Nothing ->
                            div [ class "quote-hint warn" ] [ text "提示：在任一動作的 x2 槽位選擇「台詞 quote」，才會填入 <d> 區塊內容。" ]
                    ]

            Nothing ->
                text ""
        ]


viewOnScreenSection : Beat -> Html Msg
viewOnScreenSection beat =
    div [ class "subsection" ]
        [ div [ class "subsection-head" ]
            [ label [ class "checkbox" ]
                [ input [ type_ "checkbox", checked (beat.on_screen_text /= Nothing), onCheck (ToggleOnScreenText beat.beat_id) ] []
                , span [] [ text "畫面文字 on_screen_text" ]
                ]
            , span [ class "hint inline" ] [ text "會把前綴 overlays. 自動改為 captions." ]
            ]
        , case beat.on_screen_text of
            Just ost ->
                div [ class "form-grid two" ]
                    [ label [ class "field" ]
                        [ span [] [ text "text" ]
                        , input [ class "input input-sm", placeholder "畫面文字內容", value ost.text, onInput (UpdateOnScreenText beat.beat_id "text") ] []
                        ]
                    , label [ class "field" ]
                        [ span [] [ text "render_mode" ]
                        , selectBox "select-sm" ost.render_mode (withCurrent ost.render_mode onScreenModes) (UpdateOnScreenText beat.beat_id "render_mode")
                        ]
                    ]

            Nothing ->
                text ""
        ]


viewStateEffectsSection : Model -> ShotAst -> List ( String, String ) -> Dict String String -> Beat -> Html Msg
viewStateEffectsSection _ _ mounted _ beat =
    div [ class "subsection" ]
        [ div [ class "subsection-head" ]
            [ h4 [] [ text "狀態變更 state_effects" ]
            , button [ class "btn ghost small", onClick (AddStateEffect beat.beat_id) ] [ text "＋ 狀態變更" ]
            ]
        , if List.isEmpty beat.state_effects then
            p [ class "muted small" ] [ text "此 beat 結束後不更新狀態。" ]

          else
            div [ class "effects-list" ]
                (List.indexedMap (\i eff -> viewStateEffectRow mounted beat.beat_id i eff) beat.state_effects)
        ]


viewStateEffectRow : List ( String, String ) -> String -> Int -> StateEffect -> Html Msg
viewStateEffectRow mounted beatId idx eff =
    div [ class "state-row effect-row" ]
        [ selectBox "select-sm" eff.target (("", "（目標 refKey）") :: mounted) (UpdateStateEffect beatId idx "target")
        , input [ class "input input-xs", placeholder "field（如 wardrobe）", value eff.field, onInput (UpdateStateEffect beatId idx "field") ] []
        , input [ class "input input-xs", placeholder "value（新狀態描述）", value eff.value, onInput (UpdateStateEffect beatId idx "value") ] []
        , button [ class "icon-btn", title "刪除狀態變更", onClick (DeleteStateEffect beatId idx) ] [ text "×" ]
        ]



-- ============================================================
-- Right panel
-- ============================================================


viewRight : Model -> Maybe ShotAst -> Html Msg
viewRight model maybeShot =
    aside [ class "panel right-panel" ]
        [ div [ class "panel-tabs" ]
            [ viewRightTab model "prompt" "編譯 Prompt"
            , viewRightTab model "lojban" "Lojban 骨架"
            , viewRightTab model "ast" "AST JSON"
            , viewRightTab model "batch" "批次編譯"
            ]
        , div [ class "panel-body right-body" ]
            [ case model.rightTab of
                "lojban" ->
                    viewRightLojban model maybeShot

                "ast" ->
                    viewRightAst model maybeShot

                "batch" ->
                    viewRightBatch model

                _ ->
                    viewRightPrompt model maybeShot
            ]
        ]


viewRightTab : Model -> String -> String -> Html Msg
viewRightTab model tabId labelText =
    button
        [ class ("tab" ++ activeTab model.rightTab tabId)
        , onClick (SetRightTab tabId)
        ]
        [ text labelText ]


viewRightPrompt : Model -> Maybe ShotAst -> Html Msg
viewRightPrompt model maybeShot =
    case maybeShot of
        Nothing ->
            p [ class "empty-hint" ] [ text "尚無可編譯的鏡頭。" ]

        Just shot ->
            let
                compiled =
                    compileShot model.project.references shot
            in
            div []
                [ div [ class "preview-head" ]
                    [ div []
                        [ strong [] [ text compiled.shotId ]
                        , span [ class "muted" ]
                            [ text
                                (" · "
                                    ++ formatNum shot.duration_sec
                                    ++ "s · "
                                    ++ String.fromInt (String.length compiled.prompt)
                                    ++ " 字元"
                                )
                            ]
                        ]
                    , button [ class "btn primary small", onClick CopyPrompt ]
                        [ text
                            (if model.copyFlash == "prompt" then
                                "已複製 ✓"

                             else
                                "複製 Prompt"
                            )
                        ]
                    ]
                , pre [ class "prompt-block" ] [ code [] [ text compiled.prompt ] ]
                , div [ class "info-grid" ]
                    [ div [ class "info-card" ]
                        [ span [ class "mini-label" ] [ text "dialog" ]
                        , div [ class "info-val" ]
                            [ text
                                (if String.isEmpty compiled.dialog then
                                    "（無台詞）"

                                 else
                                    compiled.dialog
                                )
                            ]
                        ]
                    , div [ class "info-card" ]
                        [ span [ class "mini-label" ] [ text "ref_ids" ]
                        , div [ class "info-val mono" ] [ text (String.join ", " compiled.refIds) ]
                        ]
                    , div [ class "info-card" ]
                        [ span [ class "mini-label" ] [ text "music_prompt" ]
                        , div [ class "info-val" ]
                            [ text
                                (if String.isEmpty compiled.musicPrompt then
                                    "（無）"

                                 else
                                    compiled.musicPrompt ++ " · " ++ formatNum compiled.musicDuration ++ "s"
                                )
                            ]
                        ]
                    ]
                , div [ class "state-summary" ]
                    [ h4 [] [ text "最終狀態 final_states" ]
                    , viewFinalStates compiled.subjectMap compiled.finalStates
                    ]
                ]


viewRightLojban : Model -> Maybe ShotAst -> Html Msg
viewRightLojban model maybeShot =
    case maybeShot of
        Nothing ->
            p [ class "empty-hint" ] [ text "尚無可編譯的鏡頭。" ]

        Just shot ->
            let
                compiled =
                    compileShot model.project.references shot
            in
            div []
                [ div [ class "preview-head" ]
                    [ div []
                        [ strong [] [ text "Lojban 骨架" ]
                        , span [ class "muted" ] [ text "（供檢核結構與除錯）" ]
                        ]
                    , button [ class "btn primary small", onClick CopyLojban ]
                        [ text
                            (if model.copyFlash == "lojban" then
                                "已複製 ✓"

                             else
                                "複製 Lojban"
                            )
                        ]
                    ]
                , pre [ class "lojban-block" ]
                    [ code []
                        (List.map (\l -> div [ class "lojban-line" ] [ text l ]) compiled.lojbanBeats)
                    ]
                , div [ class "info-card" ]
                    [ span [ class "mini-label" ] [ text "subject_definitions 骨架" ]
                    , pre [ class "mini-pre" ] [ code [] [ text compiled.subjectDefs ] ]
                    ]
                ]


viewRightAst : Model -> Maybe ShotAst -> Html Msg
viewRightAst model maybeShot =
    case maybeShot of
        Nothing ->
            p [ class "empty-hint" ] [ text "尚無可匯出的 AST。" ]

        Just shot ->
            div []
                [ div [ class "preview-head" ]
                    [ div []
                        [ strong [] [ text "AST JSON" ]
                        , span [ class "muted" ] [ text "（當前鏡頭）" ]
                        ]
                    , button [ class "btn primary small", onClick CopyAst ]
                        [ text
                            (if model.copyFlash == "ast" then
                                "已複製 ✓"

                             else
                                "複製 AST"
                            )
                        ]
                    ]
                , pre [ class "json-block" ] [ code [] [ text (pretty (encodeShotJ shot)) ] ]
                ]


viewRightBatch : Model -> Html Msg
viewRightBatch model =
    let
        compiledShots =
            compileAll model.project
    in
    div []
        [ div [ class "preview-head" ]
            [ div []
                [ strong [] [ text "批次編譯" ]
                , span [ class "muted" ] [ text (" · " ++ String.fromInt (List.length compiledShots) ++ " 顆鏡頭") ]
                ]
            , div [ class "btn-row" ]
                [ button [ class "btn ghost small", onClick CopyBatch ]
                    [ text
                        (if model.copyFlash == "batch" then
                            "已複製 ✓"

                         else
                            "複製全部"
                        )
                    ]
                , button [ class "btn primary small", onClick DownloadBatch ]
                    [ text
                        (if model.copyFlash == "batchdl" then
                            "已下載 ✓"

                         else
                            "下載批次 JSON"
                        )
                    ]
                ]
            ]
        , if List.isEmpty compiledShots then
            p [ class "empty-hint" ] [ text "專案中沒有鏡頭。" ]

          else
            div [ class "batch-list" ] (List.indexedMap viewBatchCard compiledShots)
        ]


viewBatchCard : Int -> ( String, CompiledShot ) -> Html Msg
viewBatchCard idx ( sid, c ) =
    div [ class "batch-card" ]
        [ div [ class "batch-head" ]
            [ strong [] [ text (String.fromInt (idx + 1) ++ ". " ++ sid) ]
            , span [ class "muted small" ]
                [ text (formatNum c.duration ++ "s · " ++ String.fromInt (String.length c.prompt) ++ " 字元") ]
            ]
        , pre [ class "prompt-block small" ] [ code [] [ text c.prompt ] ]
        , div [ class "btn-row" ]
            [ button [ class "btn ghost tiny", onClick (CopyText c.prompt "batch") ] [ text "複製此鏡頭" ] ]
        ]



-- ============================================================
-- Import modal
-- ============================================================


viewImportModal : Model -> Html Msg
viewImportModal model =
    div [ class "modal-overlay" ]
        [ div [ class "modal" ]
            [ div [ class "modal-head" ]
                [ h3 [] [ text "匯入專案 JSON" ]
                , button [ class "icon-btn", title "關閉", onClick CloseImport ] [ text "×" ]
                ]
            , p [ class "hint" ] [ text "貼上專案 JSON（包含 references 與 shots），或從檔案載入。套用後將取代目前專案並自動儲存。" ]
            , div [ class "modal-actions-top" ]
                [ button [ class "btn ghost small", onClick PickFile ] [ text "從檔案載入…" ]
                , button [ class "btn ghost small", onClick LoadSample ] [ text "載入內建範例" ]
                ]
            , textarea
                [ class "json-input"
                , placeholder "{ \"title\": ... }"
                , onInput ImportDraftChanged
                ]
                [ text model.importDraft ]
            , if String.isEmpty model.importError then
                text ""

              else
                div [ class "error-box" ] [ text model.importError ]
            , div [ class "modal-actions" ]
                [ button [ class "btn ghost", onClick CloseImport ] [ text "取消" ]
                , button [ class "btn primary", onClick ApplyImport ] [ text "套用匯入" ]
                ]
            ]
        ]
