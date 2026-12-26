# Mermaid flowcharts in 3D

Lattice turns a supported subset of Mermaid flowchart text into a graph of
labeled 3D cards. Use it to explore software architecture, processing pipelines,
dependencies, and decision flows. A developer or AI agent can supply the text;
the same parsed graph can be displayed on a flat panel or a spherical surface.
Halo provides the surrounding scene, navigation, HUD, and WebXR plumbing.

The adapter implements its own parser and layout. You do not need the Mermaid
JavaScript package. This is a flowchart importer and spatial renderer, rather
than an embedded Mermaid SVG renderer or a workflow execution engine.

## Start with a flowchart

```mermaid
flowchart LR
  Start((Start)) --> Upload[Upload document]
  Upload --> Check{Readable?}
  Check -->|Yes| Process[Process document]
  Check -->|No| Review(Manual review)
  Process --> Done[Result]
  Store[("Artifacts")] --- Process
  Review -.->|Retry| Upload
```

This produces seven nodes and seven edge records. The `-->` connections drive
the main flow layout. The store is linked by a non-flow connection, so it is
placed in a side band. The dashed retry link is displayed without determining
the main flow's layer order.

## Supported syntax

Put a `flowchart` header on the first non-empty line that is not a `%%` comment.
A comment before the header is ignored and does not hide the direction. Write
statements on their own lines, or separate several statements on one line with
semicolons. Keep IDs to letters, digits, underscores, and hyphens. Labels are
plain text; one layer of matching quotes is removed.

| Source | Parsed behavior |
| --- | --- |
| `flowchart TB` or `flowchart TD` | Top-to-bottom; `TD` normalizes to `TB` |
| `flowchart BT` | Bottom-to-top |
| `flowchart LR` | Left-to-right |
| `flowchart RL` | Right-to-left |
| `flowchart` | No direction; defaults to `TB` and reports a warning |
| `A` | Node with ID and default label `A` |
| `A[Task]`, `A["Task"]` | Label with shape metadata `rect` |
| `A(Review)` | Label with shape metadata `round` |
| `A([Stadium])` | Label with shape metadata `stadium` |
| `A[[Subroutine]]` | Label with shape metadata `subroutine` |
| `A((Start))` | Label with shape metadata `circle` |
| `A(((Double)))` | Label with shape metadata `double-circle` |
| `A{Ready?}` | Label with shape metadata `diamond` |
| `A{{Hexagon}}` | Label with shape metadata `hexagon` |
| `A[(Database)]`, `A[("Artifacts")]` | Database shorthand, shape metadata `db` |
| `A[/Review/]` | Label with shape metadata `parallelogram` |
| `A[\Review\]` | Label with shape metadata `parallelogram-alt` |
| `A[/Review\]` | Label with shape metadata `trapezoid` |
| `A[\Review/]` | Label with shape metadata `trapezoid-alt` |
| `A>Flag]` | Label with shape metadata `asymmetric` |
| `A --> B` | Arrow, participates in main flow layout |
| `A -->\|Approved\| B` | Arrow with a label |
| `A -- Approved --> B` | Alternate arrow-label syntax |
| `A --- B`, `A -- note --- B` | Plain line, excluded from main flow layering |
| `A -.-> B`, `A -. note .-> B` | Dashed connection, excluded from main flow layering |
| `A <--> B` | Two opposite `line` records, excluded from main flow layering |
| `A --> B --> C` | Chain, including a label on any step |
| `A & B --> C`, `A --> B & C` | Fan-in or fan-out; every left node connects to every right node |
| `subgraph id[Label]` … `end` | Cluster `id` with that label; nodes inside get `clusterPath` |
| `direction BT` inside a subgraph | That cluster's layout direction |
| `classDef name fill:#fff,stroke:#333` | Class colors; `fill` and `stroke` map onto the node |
| `class A,B name`, `A:::name` | Apply a class; `classDef default` applies to every node |
| `style A fill:#fff,stroke:#333` | Inline colors; these override classes |
| `%% explanation` | Whole-line comment |

Pipe labels also work with `---`, `-.->`, and `<-->`. A bare reference reuses a
previously declared node's label and shape. The first explicit label stays; a
later explicit shape replaces the shape. A node belongs to the subgraph that
first mentions it. `fill` and `stroke` accept `#rgb`, `#rrggbb`, `rgb()`,
`hsl()`, and common color names. Any other style property, such as
`stroke-width` or text `color`, is skipped and reported.

Subgraph ids and node ids are separate. Nest subgraphs by putting one `subgraph`
block inside another; `clusterPath` lists ids from the outside in. `direction`
on its own line applies only inside a subgraph. The card renderer uses cluster
membership for layout and does not draw a box around the cluster.

The shape column describes **parser metadata**. The convenience renderer draws
all these nodes as cards, using the shape name as a subtitle and a different
accent color: rectangle gray-blue, rounded and stadium blue, circle and double
circle green, diamond and hexagon gold, database purple, subroutine teal, and
parallelogram, trapezoid, and asymmetric shapes copper. A `fill` color replaces
the card accent and body; a `stroke` color replaces the border. The renderer
does not draw Mermaid's circle, cylinder, or diamond silhouettes. A
bidirectional source link becomes two plain render connections; it is not a
promise of Mermaid-style arrowheads at both ends.

## Render in a scene

Install the packages and import maps described in the [quick start](quick-start.md).
For a browser running this checkout, the following can replace
[`examples/graph/main.js`](../examples/graph/main.js); it uses that example's
existing HTML and import map. In a consuming application, replace the two relative
Lattice imports with `@rb/lattice` and `@rb/lattice/mermaid` respectively, and
provide their browser import-map entries if you are not using a bundler.

```js
import * as THREE from "three";
import { createGraphSceneContext } from "../../src/graph/index.js";
import { parseMermaidFlowchart, renderMermaidFlowchart3d } from "../../src/mermaid/index.js";
import { renderHudFrame, startAnimationLoop } from "@rb/halo";

const source = `flowchart LR
  Input[Source data] --> Check{Valid?}
  Check -->|Yes| Output[Result]
  Check -->|No| Review(Review)
`;
const parsed = parseMermaidFlowchart(source);
const ctx = createGraphSceneContext({
  THREE,
  canvas: document.getElementById("c"),
  hud: {
    uiPreset: "minimal", visibleWindowKeys: [],
    ensureHelpWindow: false, ensureSelectionWindow: false,
    applyStandardLayout: false, hideDemoWindows: false,
  },
});
const diagram = renderMermaidFlowchart3d({ THREE, parent: ctx.scene, parsed });

// The diagram starts in the XY plane. Frame it from the front; its root and
// parent scene have no transforms in this example.
function frameFlatDiagram() {
  const bounds = diagram.getFlatBounds(new THREE.Box3());
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  const tan = Math.tan(THREE.MathUtils.degToRad(ctx.camera.fov / 2));
  const distance = Math.max(size.y / 2, size.x / (2 * ctx.camera.aspect)) / tan;
  ctx.look.setYaw(0);
  ctx.look.setPitch(0);
  ctx.look.state.roll = 0;
  ctx.look.applyLook();
  ctx.rig.player.position.set(center.x, center.y, bounds.max.z + distance * 1.2);
}
frameFlatDiagram();
window.addEventListener("resize", frameFlatDiagram);
startAnimationLoop({
  renderer: ctx.renderer, THREE, maxDelta: 0.05,
  onFrame: ({ dt }) => {
    diagram.update(dt);
    renderHudFrame({ ...ctx, dt });
  },
});

// On application teardown, stop the frame loop, remove the resize listener,
// and call diagram.dispose(). Dispose the scene context/Halo resources you own.
```

![The scene example renders Source data, Valid, Result, and Review as connected cards.](assets/Mermaid_Flow.png)

The screenshot shows the scene example above rendered by Lattice, including
decision labels and the adapter's shape-based card accents.

This example has no HUD panels. Drag to look around and use Halo's movement
keys. Your application can add Help, selection details, and view controls as in
the graph demo. Sharing the same Three.js instance with Halo is required.

## Load from a file or Markdown

`fetchMermaidSourceText` returns text; it does not parse it or detect its format.
The default fetch cache mode is `no-store`; unsuccessful HTTP responses throw.
Normal browser origin/CORS rules apply. Pass only a URL that your application
intends to fetch; the helper adds no authentication or URL allowlist.

````js
import {
  fetchMermaidSourceText,
  extractFirstMermaidBlock,
  parseMermaidFlowchart,
} from "@rb/lattice/mermaid";

// Plain Mermaid text, for example a .mmd file served by your application:
const text = await fetchMermaidSourceText("/diagrams/review.mmd");
const parsed = parseMermaidFlowchart(text);

// Or a Markdown file containing a fenced ```mermaid block:
const markdown = await fetchMermaidSourceText("/docs/architecture.md", { cache: "default" });
const source = extractFirstMermaidBlock(markdown);
if (source === null) throw new Error("No Mermaid block found");
const fromMarkdown = parseMermaidFlowchart(source);
````

The extractor returns the **first** triple-backtick Mermaid block or `null`.
Fence markers start their own lines; inline backticks in prose or diagram
comments do not mark the start or end of a block. The contents retain their
original line endings. This is a small fence scanner, not a full Markdown
parser. Multiple diagrams, alternative fence styles, and document navigation
belong in the host application.

## API and lifecycle

All four functions below are exported by `@rb/lattice/mermaid`.

| Function | Result |
| --- | --- |
| `parseMermaidFlowchart(source)` | `{ direction, nodes, edges, clusters, diagnostics }`; synchronous, no rendering or network |
| `renderMermaidFlowchart3d({ THREE, parent, parsed })` | Adds a diagram group to `parent`; returns the controller below |
| `extractFirstMermaidBlock(markdownText)` | First Mermaid code block's contents, or `null` |
| `fetchMermaidSourceText(url, { cache = "no-store" } = {})` | Promise of fetched text |

`direction` is `TB`, `BT`, `LR`, or `RL` (`TD` is returned as `TB`). Parsed nodes
have `{ id, label, shape, clusterPath }` plus `fillColor` and `strokeColor`
when a class or style set them. Those colors are numbers such as `0xff8800`.
`clusterPath` is the subgraph ids from the outside in, or `[]` at the root.
Parsed edges have `{ from, to, label, style, layoutIgnore }`, where `style` is
`arrow`, `line`, or `dash`. Clusters have `{ id, label, parentId, direction }`.
`parentId` and `direction` are `null` when the diagram does not set them.

Each diagnostic is `{ line, column, message, severity }`. `line` and `column`
are 1-based positions in the source. `severity` is `error` when that statement
was not imported, and `warning` when Lattice imported it without one part or
recognized a feature it does not apply. A successful return can still contain
diagnostics. Parsing throws the historical "No nodes parsed" error only when
the source produces no nodes; that error object also has a `diagnostics` array.

```js
const parsed = parseMermaidFlowchart(source);
for (const diagnostic of parsed.diagnostics) {
  console.warn(`${diagnostic.severity} ${diagnostic.line}:${diagnostic.column} ${diagnostic.message}`);
}
```

The Mermaid parsed model differs from the generic canonical graph model; pass
it directly to the Mermaid renderer. Existing callers that read `direction`,
`nodes`, and `edges` keep working. `clusters` and `diagnostics` are added
fields, and node records gain `clusterPath` plus optional colors.

| Controller member | Use |
| --- | --- |
| `group` | Diagram root object; position/scale it as a unit |
| `nodeMeshes` | Map of node ID to its Three.js node object, for application-owned picking |
| `getFlatBounds(targetBox?)` | Bounds of the flat layout in diagram-local coordinates; not spherical/world bounds |
| `setLayoutMode("flat")` | Arrange cards in a flat XY panel; initial mode |
| `setLayoutMode("sphere")` | Place the same graph on the configured spherical surface |
| `update(dt)` | Refresh placement, connections, and highlights in the frame loop |
| `dispose()` | Remove the group and release its graphics resources |

`setLayoutMode` is immediate; the adapter does not supply an animated transition,
a mode-switch button, camera framing, or a selection HUD. Wire controls and
raycasting in the host application, using Halo's shared input helpers where
appropriate. Raycast recursively against `nodeMeshes` values to reach their
child geometry. The returned adapter does not expose all the editing and
selection methods of the underlying card scene.

The spherical preset has center `(0, 7.5, -6)`, radius `22`, yaw span `1.08π`,
and pitch span `0.56π`, in diagram-local coordinates. The spans are the widest arcs the layout may use: the board
keeps its proportions and true scale (a flat distance is the same arc around the viewer, so cards apart on the flat
board stay apart), up stays up and right stays right as seen from the centre, and a graph larger than the spans sits
farther out instead of being squeezed; `getSphereRadius()` reports the radius cards sit at. The convenience function
does not accept a sphere-configuration argument. Camera placement for the
spherical view belongs to the host; the flat framing example is only for flat
mode. Use lower-level graph helpers when you need custom presentation or layout.

## Layout behavior and limits

- Arrow edges determine layers; ordering within a layer attempts to reduce
  crossings. Non-arrow connections do not drive the main layer order.
- Nodes connected only by non-flow links are placed in a side band near their
  neighbors. Disconnected nodes and cycles are accepted; cyclic nodes left
  unlayered fall back to layer zero, so inspect dense or cyclic layouts.
- `BT` and `RL` use the same layering as `TB` and `LR`, then mirror the flow
  so the first rank sits at the bottom or on the right. A `direction` inside a
  subgraph mirrors that cluster only.
- Subgraphs are Lattice clusters. Nodes in a cluster are packed together, and a
  nested cluster keeps its own direction. The rendered cards do not include a
  cluster frame or cluster title.
- Diagrams without clusters are positioned by `layoutFlow`. Diagrams with
  clusters are positioned by `layoutFlowWithClusters`. Positions need not match
  a Mermaid preview.
- There is no fixed graph-size limit in this adapter. Rendering and label costs
  grow with the diagram; measure on your target browser/headset. No maximum
  comfortable diagram size or physical-headset performance is established here.

Not supported as Mermaid features: sequence, class, state, ER, Gantt, pie, and
other diagram families; `graph` headers; `click` callbacks; `linkStyle`;
`accTitle` and `accDescr`; init directives and themes; rich HTML or Markdown
labels; style properties other than `fill` and `stroke`; the newer
`A@{ shape: rect }` shape syntax; and edge operators outside the table above,
such as `==>`, `o-->`, and `<--`.

A `graph` header does not set the direction. The following flowchart statements
are still imported, and the header is reported. A line that is some other
diagram type stops the import at that line, so its text is not turned into
nodes. HTML and Markdown in a label are kept as plain text and reported.
`click`, `linkStyle`, `accTitle`, `accDescr`, and init directives are reported
and do not create nodes.

Every line that is skipped or only partly applied adds a diagnostic, as
described above. Check `diagnostics` when importing an existing diagram or
accepting AI-generated text. Parsing still throws if it finds no nodes.

For Mermaid's broader language, see its
[official flowchart syntax](https://github.com/mermaid-js/mermaid/blob/develop/packages/mermaid/src/docs/syntax/flowchart.md).
Lattice's supported subset is the matrix above. Implementation references:
[parser](../src/mermaid-flow-parser.js), [layout](../src/mermaid-flow-layout.js),
[cluster layout](../src/mermaid-flow-cluster-layout.js),
[renderer](../src/mermaid-flow-3d.js), and [source helpers](../src/mermaid/source.js).
