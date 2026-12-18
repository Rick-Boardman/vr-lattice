// SPDX-License-Identifier: Apache-2.0
import { selectPreferredGraphHit } from "./picking.js";

function index(graph) {
  const nodes = new Map();
  for (const node of graph.nodes) {
    if (typeof node.id !== "string" || !node.id.trim() || nodes.has(node.id))
      throw new Error("lattice: duplicate or invalid node ID");
    nodes.set(node.id, node);
  }
  return nodes;
}

function topology(graph) {
  const adjacency = new Map(Array.from(index(graph).keys(), id => [id, []]));
  const dangling = [];
  graph.edges.forEach(({from,to}, i) => {
    if (!adjacency.has(from) || !adjacency.has(to)) dangling.push(i);
    else {
      adjacency.get(from).push(to);
      adjacency.get(to).push(from);
    }
  });
  const seen = new Set(), components = [];
  for (const id of adjacency.keys()) {
    if (seen.has(id)) continue;
    const group = [id];
    seen.add(id);
    for (const current of group) {
      for (const next of adjacency.get(current)) {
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

function crosses(a, b, box) {
  let near = 0, far = 1;
  for (const axis of ["x","y"]) {
    const radius = (axis === "x" ? box.width : box.height) / 2;
    const offset = box[axis] - a[axis], delta = b[axis] - a[axis];
    if (delta === 0) {
      if (Math.abs(offset) >= radius) return false;
    } else {
      const first = (offset - radius) / delta, last = (offset + radius) / delta;
      near = Math.max(near, Math.min(first,last));
      far = Math.min(far, Math.max(first,last));
    }
  }
  return near < far;
}

function describe(hit) {
  return hit ? { kind:hit.kind, id:hit.id ?? hit.edge?.id, from:hit.edge?.from, to:hit.edge?.to,
    portKey:hit.portKey, side:hit.side, role:hit.role } : null;
}

function projectCard(mesh, camera, id) {
  const geometry = mesh.geometry;
  if (!geometry) return null;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const {min,max} = geometry.boundingBox;
  const point = mesh.position.clone();
  let left = Infinity, right = -Infinity, top = -Infinity, bottom = Infinity;
  for (const x of [min.x,max.x]) for (const y of [min.y,max.y]) for (const z of [min.z,max.z]) {
    point.set(x,y,z).applyMatrix4(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
    if (point.z >= -camera.near) return null;
    point.applyMatrix4(camera.projectionMatrix);
    left = Math.min(left,point.x);
    right = Math.max(right,point.x);
    top = Math.max(top,point.y);
    bottom = Math.min(bottom,point.y);
  }
  if (right <= left || top <= bottom) return null;
  return {id, x:(left+right)/2, y:(top+bottom)/2, width:right-left, height:top-bottom};
}

// Rectangles are projected centers and extents in one coordinate system.
// Straight-line crossings are candidates, not evidence about a routed mesh.
export function inspectGraph(graph, {scene, rectangles, hits = [], picking, camera} = {}) {
  const result = topology(graph);
  const targets = scene?.nodeHitTargets ?? [];
  const rendered = new Set(targets.map(t => t.userData.graphHit.id));
  const source = index(graph);
  const behind = [], hidden = [], offscreen = [], projected = [];
  if (camera) camera.updateWorldMatrix(true, false);
  for (const mesh of targets) {
    const id = mesh.userData.graphHit.id;
    let visible = true;
    for (let parent = mesh; parent; parent = parent.parent) {
      if (parent.visible === false) { hidden.push(id); visible = false; break; }
    }
    if (camera) {
      const position = mesh.getWorldPosition(mesh.position.clone());
      if (position.applyMatrix4(camera.matrixWorldInverse).z >= 0) behind.push(id);
      else if (visible && !rectangles) {
        const box = projectCard(mesh,camera,id);
        if (!box) continue;
        if (Math.abs(box.x)>1+box.width/2 || Math.abs(box.y)>1+box.height/2 ||
            position.z < -camera.far) offscreen.push(id);
        else projected.push(box);
      }
    }
  }
  rectangles ??= projected;
  const bounds = new Map(), overlaps = [], crossings = [];
  for (const rect of rectangles) {
    const {id,x,y,width,height} = rect;
    if (![x,y,width,height].every(Number.isFinite) || width <= 0 || height <= 0 || bounds.has(id))
      throw new Error("lattice: invalid rectangle " + id);
    for (const other of bounds.values()) {
      if (Math.abs(other.x-x)*2 < width+other.width && Math.abs(other.y-y)*2 < height+other.height)
        overlaps.push([other.id,id]);
    }
    bounds.set(id,rect);
  }
  graph.edges.forEach(({from,to}, i) => {
    if (!bounds.has(from) || !bounds.has(to)) return;
    for (const box of rectangles) {
      if (box.id !== from && box.id !== to && crosses(bounds.get(from),bounds.get(to),box))
        crossings.push({edge:i, id:box.id});
    }
  });
  return {...result, overlaps, crossings, behind, hidden, offscreen, projected,
    missing: scene ? [...source.keys()].filter(id => !rendered.has(id)) : [],
    extra: [...rendered].filter(id => !source.has(id)),
    preferred: describe(selectPreferredGraphHit(hits, picking)),
    intersections: hits.map(({object,distance}) => ({distance, hit:describe(object.userData?.graphHit)}))
  };
}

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
    if (topology(graph).dangling.length) throw new Error("lattice: dangling edge");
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
