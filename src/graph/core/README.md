# Lattice Core

Install the rb-lattice-core archive from the Lattice release or run
`npm pack ./src/graph/core` in the repository. This ES module has no
dependencies, browser globals, network calls or renderer. In a full
Lattice app import the same functions from `@rb/lattice/core`.

```js
import { findGraphPath, graphTopology } from "@rb/lattice-core";

const graph = {
  nodes: ["trolley", "vision", "wildlife"].map(id => ({ id, kind: "topic" })),
  edges: [
    { from: "trolley", to: "vision", kind: "uses" },
    { from: "wildlife", to: "vision", kind: "observed with" }
  ]
};

const path = findGraphPath(graph, "trolley", "wildlife");
// path.nodeIds is ["trolley", "vision", "wildlife"].
// path.edgeIndices is [0, 1]. Use graph.edges[i] for direction and labels.
console.log(graphTopology(graph).components);
```

Traversal requires unique nonempty string node IDs. Supply from/to or
legacy fromId/toId endpoints. The shortest path counts hops, ignores
weights and follows either direction unless you pass `{ directed: true }`.
Input order breaks ties. Disconnected nodes return null. Unknown IDs
throw. Dangling edges are skipped and reported by index in
`graphTopology(graph).dangling`. Components ignore edge direction.

For typed data, `toCanonicalGraph` normalizes legacy and canonical records.
It drops records without an ID or endpoints and kind/type. Use
`deriveGraphStats`, `deriveAdjacency`, `getTopConnections` and
`mapCountsToObject` for relationship summaries. The separate
`validateGraphJsonDocument` checks the legacy type/displayName and
fromId/toId JSON format.

`compareGraphs` reports node and edge changes. `createGraphHistory` provides
revision-checked preview, commit, undo and redo for plain graph documents.
Persistence and visual inspection remain with the host.
