// SPDX-License-Identifier: Apache-2.0
import { selectPreferredGraphHit } from "./picking.js";

import { index, graphTopology } from "./core/topology.js";
export { compareGraphs, createGraphHistory } from "./core/history.js";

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
  const result = graphTopology(graph);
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
