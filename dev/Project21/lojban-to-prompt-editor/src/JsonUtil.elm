module JsonUtil exposing (JVal(..), toValue, encodeCompact, pretty)

import Json.Encode as E


type JVal
    = JStr String
    | JNum Float
    | JBool Bool
    | JNull
    | JArr (List JVal)
    | JObj (List (String, JVal))


toValue : JVal -> E.Value
toValue j =
    case j of
        JStr s ->
            E.string s

        JNum n ->
            E.float n

        JBool b ->
            E.bool b

        JNull ->
            E.null

        JArr xs ->
            E.list toValue xs

        JObj pairs ->
            E.object (List.map (\( k, v ) -> ( k, toValue v )) pairs)


encodeCompact : JVal -> String
encodeCompact =
    E.encode 0 << toValue


pretty : JVal -> String
pretty =
    prettyHelp 0


prettyHelp : Int -> JVal -> String
prettyHelp indent j =
    case j of
        JStr s ->
            E.encode 0 (E.string s)

        JNum n ->
            if n == toFloat (floor n) then
                String.fromInt (floor n)

            else
                String.fromFloat n

        JBool True ->
            "true"

        JBool False ->
            "false"

        JNull ->
            "null"

        JArr [] ->
            "[]"

        JArr items ->
            "[\n"
                ++ String.join ",\n" (List.map (\x -> pad (indent + 2) ++ prettyHelp (indent + 2) x) items)
                ++ "\n"
                ++ pad indent
                ++ "]"

        JObj [] ->
            "{}"

        JObj pairs ->
            "{\n"
                ++ String.join ",\n"
                    (List.map
                        (\( k, v ) ->
                            pad (indent + 2) ++ E.encode 0 (E.string k) ++ ": " ++ prettyHelp (indent + 2) v
                        )
                        pairs
                    )
                ++ "\n"
                ++ pad indent
                ++ "}"


pad : Int -> String
pad n =
    String.repeat n " "
