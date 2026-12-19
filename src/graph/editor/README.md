# Lattice Editor

Install the release archive and import from `@rb/lattice-editor`. The integrated
entry is `@rb/lattice/editor` or `@rb/lattice/src/graph/editor/index.js` with
a browser prefix map. No renderer, DOM or storage is required.

```js
import { parseStructuredValue, hasInspectorSelection } from "@rb/lattice-editor";
const value = parseStructuredValue('{"count":2}', {});
const visible = hasInspectorSelection("node-a");
```

Pass client coordinates and an array of targets bearing `userData.graphHit`
with kind `edge` to `pickClosestEdgeGraphHitByClientPoint`. Supply
`projectLocalPointToClient(target, point)` for polylines or
`projectWorldPointToClient(point)` for point targets. Return client x and y
in CSS pixels or null for a hidden point. The nearest hit within
`maxDistancePx` (default 12) wins, with input order breaking ties.

Blank structured fields return the supplied fallback. Malformed JSON remains
editable text. Hosts own validation, persistence and panel content.

Use `sanitizePortKey` and `ensureUniquePortKey` before adding a port. Pass
the current port index when renaming to keep its existing key available.
`isInputPortBound` checks the target ID and port and requires a named source port.
`resolveNodePosition` reads explicit X/Z, nested coordinates, flat coordinates
or the default lane grid, in that order. Positive screen Y becomes negative Z.
