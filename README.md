# Lattice

## Capability families

Choose a family and a module, for example `@rb/lattice/model/core`. Each package export resolves to the same implementation as its short path. Existing imports remain valid. For native browser modules map the chosen entry to its file in package.json or retain the existing import map.

| Family | Modules |
| --- | --- |
| model | core, mermaid |
| workspace | editor, graph |

## HTML and SVG diagrams

Import `startDiagram` from `@rb/lattice/src/graph/diagram.js` with a title,
a lazy scene callback and an async source returning list() and load(id).
Use `?renderer=svg` for a canvas-free, searchable diagram of saved data.
Return nodes with id, label, kind and description, and edges with from, to
and optional label. The host owns edits and persistence. The ordinary
3D view opens the saved diagram in a separate tab to preserve active work.
Embedded editors confirm before switching in place to keep their host connection.
Right-drag anywhere to pan, including over a card. Middle drag and touch on
empty space also pan. Right-click opens diagram actions. Left-drag cards to
move them or drag empty space to select a group. Shift extends selection.
Wheel zoom anchors at the pointer. W/S zoom, X toggles auto-zoom, A/D and T/G
pan, Home fits, Escape cancels or clears. Arrows move a focused card or pan
a focused diagram. Pinch to zoom around the midpoint or slide two fingers
to pan. Undo and Redo cover the current layout until refresh or document
switch. With the diagram focused use Ctrl/Cmd+Z and Shift+Ctrl/Cmd+Z,
or Ctrl/Cmd+C to copy selected labels as plain text.
Manual layout stays in the open view per document. Reset layout restores the
automatic placement. These adjustments do not write to host documents.

![Lattice: turn data into understanding](docs/assets/Lattice_Hero.png)

Lattice turns graphs, networks, and Mermaid flowcharts into interactive spatial
visualizations. It builds on [Halo](https://github.com/Rick-Boardman/vr-halo)
for the scene rig, WebGL HUD, navigation, input, and WebXR runtime.

**Apache-2.0. Developers and AI coding agents are welcome to use, modify,
distribute, and contribute.** Third-party components retain their own licenses.

## Try the included example

Install Node.js 24 and npm 11, then:

```sh
git clone https://github.com/Rick-Boardman/vr-lattice.git
cd vr-lattice
npm ci
npm start
```

Open http://127.0.0.1:8080/examples/graph/. No account, API key, private
repository, neighboring checkout, or cloud deployment is required. WebXR needs
HTTPS outside localhost and a compatible browser/device.

## Graph analysis without a renderer

Install the standalone [Lattice Core](src/graph/core/README.md) release
archive for agents, servers and browser workers. It has no dependencies.
In a Lattice app, use `@rb/lattice/core` or map the browser prefix to
`@rb/lattice/src/graph/core/index.js`. Existing graph imports remain valid.

## Graph editing without a renderer

[Lattice Editor](src/graph/editor/README.md) provides screen-space edge picking, inspector visibility, port editing, node coordinates and structured fields. Use the standalone archive or `@rb/lattice/editor` from the full package.

Graph hosts share text, icon and spacer slots, button sizing and manual scroll state through `@rb/lattice/src/graph/business-board.js`. Hosts supply their own commands, textures and palette.

## What it provides

- Graph normalization, adjacency, metrics, and scene runners.
- Shared node/edge meshes, labels, card scenes, picking, and graph HUD helpers.
- Force-directed, clustered, and Mermaid flow layout.
- Configurable visual presets for workflow diagrams, topology, and relationships.

Applications own execution, persistence, integrations, and domain rules. Lattice
visualizes workflow structures; it does not execute workflows or connect databases.

## Rows on cards

Pass `getNodeItems(node)` to `createCardGraphScene` to draw host records on a
card. Return rows with stable `id` values and optional `label`, `text`, `detail`,
`color`, `highlight` and `dim` fields. Return an empty list for an empty card.
After the records change, call `syncNode(nodeId)` to repaint the card.

Use `getNodeItemAt(nodeId, hit.uv)` to resolve a pointer or controller hit.
`getNodeItemsView(nodeId)` reports the visible range. Use
`scrollNodeItems(nodeId, rowCount)` to page through overflow or
`revealNodeItem(nodeId, itemId)` to bring a search result into view.
The host owns permissions, actions and persistence.

## Mermaid diagrams

Turn Mermaid flowchart text into a navigable 3D diagram. Lattice can parse a
supported flowchart subset, extract the first Mermaid block from Markdown, lay out
the connections, and render labeled cards on a flat or spherical surface. Halo
supplies desktop, touch, and WebXR navigation; your application supplies controls
and selection behavior. This is useful for exploring architecture diagrams,
process flows, and diagrams written by developers or AI agents.

```js
import { parseMermaidFlowchart, renderMermaidFlowchart3d } from "@rb/lattice/mermaid";

const parsed = parseMermaidFlowchart(`flowchart LR
  Input[Source data] --> Check{Valid?}
  Check -->|Yes| Output[Result]
  Check -->|No| Review(Review)
`);
// Use your application's Three.js instance and scene.
const diagram = renderMermaidFlowchart3d({ THREE, parent: scene, parsed });
diagram.setLayoutMode("sphere"); // or "flat"
// In your frame loop: diagram.update(dt).
// When removing the diagram: diagram.dispose().
```

Support covers `flowchart` directions `TB`, `TD`, `BT`, `LR`, and `RL`, the
common node shapes, labeled links, chains, fan-in and fan-out, subgraphs, and
`fill` / `stroke` styling. The parser reports a diagnostic for each line it
skips or only partly applies. The renderer uses Lattice's card presentation
and shape-based accent colors. Mermaid themes, other diagram families, and
exact Mermaid shape silhouettes are not provided by this adapter.

See the **[Mermaid guide](docs/mermaid.md)** for the syntax matrix, Markdown
loading, complete scene integration, layout behavior, picking, and limitations.
The included three-sphere demo demonstrates graph primitives; the guide's
Mermaid example uses the separate card-based renderer.

## Installation and releases

Download the versioned package and checksum from
[Releases](https://github.com/Rick-Boardman/vr-lattice/releases).
See [the quick start](docs/quick-start.md) for exact installation commands,
browser import maps, and a runnable example. Browser-native modules need an
import map; bundlers resolve package imports normally. Keep one Three.js instance.

The package entry point is `@rb/lattice`; `/graph`, `/mermaid`, and documented
`/src/` subpaths are also available. Halo, Three.js 0.185.1, and Troika
are application-provided peers. Lattice 0.3.21 is tested with Halo 0.3.47 and
requires WebGL 2. Graph scenes draw at the device pixel ratio (capped at 2) with Halo's graphics
calibration off; pass `renderer.qualityCalibration` to `createGraphSceneContext` to turn it on. The Halo peer range remains `^0.3.29`. Browser applications consume the installed source
package through an import map; see [Browser distribution](docs/browser-distribution.md).

## Develop and contribute

```sh
npm run build
npx playwright install chromium
npm run test:browser
npm run audit:release
npm run pack:deliverable
```

Read [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md).
AI-assisted contributions use the same licensing, testing, and review standards.
Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).

## Test a card graph in a headset

`@rb/lattice/testing/sphere-view.mjs` checks a card graph as a person in a headset sees it (with Halo's
`@rb/halo/testing/emulated-headset.mjs` for the session): `viewerCardBoxes` gives each card's angular box from the
viewer, `cardOverlaps` lists pairs that overlap, and `orientationAgreement` counts card pairs whose left/right and
up/down match the desktop. `npm run test:browser` runs that check on a three-card sphere
(`scripts/test-emulated-headset.mjs`). Add `iwer` as a devDependency in an application that runs the helper itself.

## Documentation

- [Quick start](docs/quick-start.md)
- [Mermaid flowcharts in 3D](docs/mermaid.md)
- [Graph layout](src/graph/application-style-layout.md)
- [Scene effects](src/graph/scene-effects.md)
- [Browser distribution](docs/browser-distribution.md)
- [Third-party components and asset provenance](THIRD_PARTY.md)
- [Public release audit](docs/release-audit.md)
- [LICENSE](LICENSE) and [NOTICE](NOTICE)


### Desktop editing of authored graph text

Opt in at the host's existing graph/DOM input boundary. The graph scene provides
`editHitTargets` and, with `enableSavedBodyScroll: true`, `getBodyScrollTarget`.
Initialize the ordinary pick ray as usual, then call
`pickGraphDesktopTextField(scene, raycaster, preferredHit)` for authored
`title`, `body`, or `label` surfaces. Keep ports and HUD controls ahead of
graph editing in the host's hit arbitration. Return no edit target for derived
captions, forecast projections, or documents the current person cannot edit.

Create one `createInlineSceneEditor({ host: canvas, project, getMode, onCommit })`
per mounted graph. Enrich the resolved target with a host-specific unique `key`,
current document identity in `document`, and (for Notes) `multiline: true`.
Use `createSceneEditGesture()` to qualify the browser's double-click against the
same two stationary primary clicks; optionally defer normal single-click
inspector reveal with `deferInspect`. A normal selection should reveal the
Inspector **without activating a text field**. A desktop double-click can
arrive after that reveal; keep the Inspector away from the selected pointer
location and preserve that position through the second press. Still block
inline authoring during an intentional Inspector text edit or modal. For
products whose graphs overlap, honor the ordinary topmost hit rather than
editing an obscured card.

Call `editor.open(target, currentText)`,
`editor.update()` on frames, and `editor.dispose()` on unmount. Hosts validate
permissions and document identity again in `onCommit` and run their existing
domain mutation, undo and persistence path; Lattice never writes a document.

For saved Notes, call `pickGraphSavedBodyScroll({ scene, raycaster, winner, project })`
with the same ordinary node ray, and supply it to `attachGraphSavedBodyInput`
before wiring the board's desktop handlers. The returned teardown must be called
on unmount. Provide `isBlocked` so HUD, placement and XR gestures keep ownership.
No-drag clicks outside the author's active overlay still reach the host after
saving. Escape cancels; multiline Notes stay native, with Enter for a newline and
Ctrl/Command+Enter or click-away to save. A restrictive CSP host can supply
`styleNonce` to the editor (on the first use per document).

Reusable graph hosts can call `createGraphAuthoringAdapter` to map hit fields
to host names and centralize canonical entity lookup, document identity checks,
editor lifecycle, and saved-body picking. Provide `resolveField`, a canonical
`resolveEdge`, host `allowWrite`/mode checks, and `writeField` for the existing
mutation command. A host whose HUD draws over the scene passes
`getEditRenderOrder` (for example its HUD's render order + 1): the card being
edited in place is drawn above the HUD until the edit ends (the scene's
`setRaisedNode`, source `edit`). A host can also place a card among its HUD
windows with `setRaisedNode(id, renderOrder, { groupOrder, source })`: the
card's groups take `groupOrder` and its meshes order from `renderOrder`; each
source holds one raise and the highest wins. In the sphere layout (a headset),
`setNodeFocus(id, { distance, scale })` brings a card toward the sphere's center
along its own direction and keeps it there, drags included, until
`setNodeFocus(id, null)`; `getNodeFocus(id)` reads it and the flat layout ignores it.
Controller rays select world objects on the ordinary scene path (`wireSceneSelection`
with `pickHitFromRay`). From Halo 0.3.19 the headset HUD stays on its own sphere and
in front of the world, and a ray that hits a panel stays with that panel.
Use `createPassiveGraphInspector` with the same gesture and
current-selection checks. `resolveGraphInspectorFrame` shares physical docking;
choose explicitly whether the anchor itself should be avoided if no pointer
coordinate is provided. Spherical anchors remain unclamped horizontally.

In the inline card editor, Mic dictates into the current draft when the browser supports speech recognition. Speech may be processed by the browser's provider. Stop and review the text before Save. This editor requires Halo 0.3.29 or later.

## Graph review and editing

Import inspectGraph, compareGraphs and createGraphHistory from @rb/lattice/graph.
Use plain JSON graph documents with unique string node IDs and from/to edges.

```js
const history = createGraphHistory(graph, { limit: 50 });
const proposal = history.preview(0, draft => {
  for (const node of draft.nodes) node.x += 10;
});
const result = history.commit(proposal);
history.undo(result.revision);
history.redo(history.snapshot().revision);
```

Preview runs a synchronous edit on an isolated copy. Check proposal.diff before
committing. Each commit or history step requires the current revision and
increments it. compareGraphs(before, after) reports node changes by ID and
added and removed edges including duplicates. edgesChanged also detects a
reordered edge array. Hosts persist and redraw results.

For on-demand diagnostics call inspectGraph(graph, { scene, camera, hits,
picking, rectangles }) with an optional card scene, camera, ordered ray
intersections and selectPreferredGraphHit options. With a scene and camera,
visible card bounds project automatically into normalized device coordinates.
Boxes straddling the near plane are omitted. To override, supply rectangles
{id,x,y,width,height} centered in common units for overlap and straight edge
crossing checks. These checks are quadratic. Run on demand, outside the loop.
With Halo diagnostics register a provider such as
diagnostics.provide("graph", () => inspectGraph(graph, {scene, camera})).
