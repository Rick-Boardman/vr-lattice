// SPDX-License-Identifier: Apache-2.0
import { index, graphTopology } from "./topology.js";

// Preserve multiplicity for parallel edges even when documents omit edge IDs.
function subtractEdges(left,right) {
  const counts = new Map();
  for (const edge of right) {
    const key = JSON.stringify(edge);
    counts.set(key,(counts.get(key) ?? 0)+1);
  }
  return left.filter(edge => {
    const key = JSON.stringify(edge);
    if (!counts.get(key)) return true;
    counts.set(key,counts.get(key)-1);
    return false;
  }).map(edge => structuredClone(edge));
}

export function compareGraphs(before, after) {
  const a = index(before), b = index(after);
  const changed = (left,right) => JSON.stringify(left) !== JSON.stringify(right);
  return {
    added: [...b.keys()].filter(id => !a.has(id)),
    removed: [...a.keys()].filter(id => !b.has(id)),
    modified: [...b.keys()].filter(id => a.has(id) && changed(a.get(id),b.get(id))),
    edgesChanged: changed(before.edges,after.edges),
    addedEdges: subtractEdges(after.edges,before.edges),
    removedEdges: subtractEdges(before.edges,after.edges)
  };
}

// History owns plain graph documents. The host owns commits to external storage.
export function createGraphHistory(initial, {limit = 50} = {}) {
  if (!Number.isSafeInteger(limit) || limit < 1) throw new RangeError("lattice: invalid history limit");
  function validate(graph) {
    if (graphTopology(graph).dangling.length) throw new Error("lattice: dangling edge");
    const detached = structuredClone(graph);
    JSON.stringify(detached, (_, value) => {
      if ((typeof value === "number" && !Number.isFinite(value)) ||
          (value && typeof value === "object" && !Array.isArray(value) &&
            Object.getPrototypeOf(value) !== Object.prototype))
        throw new Error("lattice: expected plain graph data");
      return value;
    });
    return detached;
  }
  let graph = validate(initial), revision = 0;
  const past = [], future = [];
  function check(expected) {
    if (expected !== revision) throw new Error("lattice: stale revision");
  }
  const snapshot = () => ({revision, graph:structuredClone(graph)});
  function preview(expected, edit) {
    check(expected);
    const draft = structuredClone(graph);
    if (edit(draft)?.then) throw new Error("lattice: edit must be synchronous");
    check(expected);
    return {revision, graph:validate(draft), diff:compareGraphs(graph,draft)};
  }
  function commit(candidate) {
    check(candidate.revision);
    const next = validate(candidate.graph);
    past.push(graph);
    if (past.length > limit) past.shift();
    future.length = 0;
    graph = next;
    revision++;
    return snapshot();
  }
  function move(expected, from, to) {
    check(expected);
    if (!from.length) throw new Error("lattice: history exhausted");
    to.push(graph);
    graph = from.pop();
    revision++;
    return snapshot();
  }
  return {snapshot, preview, commit, undo:r=>move(r,past,future), redo:r=>move(r,future,past)};
}
