// SPDX-License-Identifier: Apache-2.0
export function index(graph) {
  const nodes = new Map();
  for (const node of graph.nodes) {
    if (typeof node.id !== "string" || !node.id.trim() || nodes.has(node.id))
      throw new Error("lattice: duplicate or invalid node ID");
    nodes.set(node.id, node);
  }
  return nodes;
}

function connections(graph, directed) {
  const adjacency = new Map(Array.from(index(graph).keys(), id => [id, []]));
  const dangling = [];
  graph.edges.forEach(({from, to, fromId, toId}, i) => {
    from ??= fromId;
    to ??= toId;
    if (!adjacency.has(from) || !adjacency.has(to)) dangling.push(i);
    else {
      adjacency.get(from).push({id:to, edge:i});
      if (!directed) adjacency.get(to).push({id:from, edge:i});
    }
  });
  return {adjacency, dangling};
}

// Weak components in document order. Dangling entries are original edge indices.
export function graphTopology(graph) {
  const {adjacency, dangling} = connections(graph, false);
  const seen = new Set(), components = [];
  for (const id of adjacency.keys()) {
    if (seen.has(id)) continue;
    const group = [id];
    seen.add(id);
    for (const current of group) {
      for (const {id: next} of adjacency.get(current)) {
        if (!seen.has(next)) {
          group.push(next);
          seen.add(next);
        }
      }
    }
    components.push(group);
  }
  return {components, dangling, isolated: [...adjacency.keys()].filter(id => !adjacency.get(id).length)};
}

// Breadth-first search keeps the first shortest path in input order. Store
// original indices so callers can recover labels and distinguish parallel edges.
export function findGraphPath(graph, start, end, { directed = false } = {}) {
  const { adjacency } = connections(graph, directed);
  if (!adjacency.has(start) || !adjacency.has(end)) throw new RangeError("lattice: unknown endpoint");
  const previous = new Map([[start, null]]);
  const queue = [start];
  for (const current of queue) {
    if (current === end) break;
    for (const { id, edge } of adjacency.get(current)) {
      if (previous.has(id)) continue;
      previous.set(id, { current, edge });
      queue.push(id);
    }
  }
  if (!previous.has(end)) return null;
  const nodeIds = [end], edgeIndices = [];
  for (let id = end; id !== start;) {
    const step = previous.get(id);
    edgeIndices.push(step.edge);
    id = step.current;
    nodeIds.push(id);
  }
  return { nodeIds: nodeIds.reverse(), edgeIndices: edgeIndices.reverse() };
}
