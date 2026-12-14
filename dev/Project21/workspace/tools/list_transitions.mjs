/**
 * Print the transition registry as JSON.
 *
 *   node workspace/tools/list_transitions.mjs
 *   { "transitions": [ { "id": "none", "label": "...", "defaultDuration": 0, "overlapSec": 0 }, ... ] }
 *
 * The editor UI builds its dropdown from this instead of keeping a hardcoded copy, so
 * adding an effect to workspace/lib/transitions.mjs is enough for it to show up there.
 */
import { TRANSITIONS } from "../lib/transitions.mjs";

// Two 10s clips is enough to ask "does this cut cost running time?".
const SAMPLE = [10, 10];

const transitions = Object.values(TRANSITIONS).map((effect) => ({
  id: effect.id,
  label: effect.label,
  defaultDuration: Number(effect.defaultDuration) || 0,
  // 0 = film length unchanged, positive = each cut eats that many seconds (crossfade).
  overlapSec: Number(effect.overlapSec(0, SAMPLE, Number(effect.defaultDuration) || 0)) || 0,
}));

console.log(JSON.stringify({ transitions }, null, 2));
