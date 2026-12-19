export * from "./fields.js";

/** Distance in CSS pixels, treating a nearly collapsed segment as a point. */
export function getClientDistanceToSegment({clientX, clientY, ax, ay, bx, by}) {
  const dx = bx - ax, dy = by - ay;
  const length2 = dx * dx + dy * dy;
  const projection = (clientX - ax) * dx + (clientY - ay) * dy;
  const t = length2 > 1e-6 ? Math.min(1, Math.max(0, projection / length2)) : 0;
  return Math.hypot(clientX - (ax + t * dx), clientY - (ay + t * dy));
}

/** Resolve graph metadata by projected distance. Never join across a hidden vertex. */
export function pickClosestEdgeGraphHitByClientPoint({
  edgeTargets, clientX, clientY, maxDistancePx = 12,
  projectLocalPointToClient, projectWorldPointToClient
} = {}) {
  if (!Array.isArray(edgeTargets) || !Number.isFinite(clientX) || !Number.isFinite(clientY)) return null;
  let nearest = null, distance = Infinity;
  const scratch = {x: 0, y: 0, z: 0};
  for (const target of edgeTargets) {
    const hit = target?.userData?.graphHit;
    if (hit?.kind !== "edge") continue;
    const geometry = target.geometry;
    const position = geometry?.attributes?.position ?? geometry?.getAttribute?.("position");
    if (position?.count > 1 && typeof projectLocalPointToClient === "function") {
      let ax, ay;
      for (let i = 0; i < position.count; i++) {
        scratch.x = position.getX(i);
        scratch.y = position.getY(i);
        scratch.z = position.getZ(i);
        const point = projectLocalPointToClient(target, scratch);
        if (point && Number.isFinite(ax) && Number.isFinite(ay)) {
          const d = getClientDistanceToSegment({clientX, clientY, ax, ay, bx: point.x, by: point.y});
          if (d < distance) { nearest = hit; distance = d; }
        }
        // Projectors may reuse the same output object.
        ax = point?.x;
        ay = point?.y;
      }
    } else if (typeof target.getWorldPosition === "function" && typeof projectWorldPointToClient === "function") {
      const point = projectWorldPointToClient(target.getWorldPosition(scratch) ?? scratch);
      if (!point) continue;
      const d = Math.hypot(clientX - point.x, clientY - point.y);
      if (d < distance) { nearest = hit; distance = d; }
    }
  }
  return distance <= Math.max(0, Number(maxDistancePx) || 0) ? nearest : null;
}

const hasId = id => String(id ?? "").trim() !== "";
export function hasInspectorSelection(nodeId, edge, clusterId) {
  return hasId(nodeId) || Boolean(edge) || hasId(clusterId);
}

export function isEditorPanelVisible(open) {
  return open === true;
}

export function isConnectorInspectorVisible(open, connectorId) {
  return open === true && hasId(connectorId);
}

export function stringifyStructuredValue(value) {
  if (value == null) return "";
  if (typeof value === "string") return value;
  try { return JSON.stringify(value, null, 2); }
  catch { return String(value); }
}

export function parseStructuredValue(value, fallback) {
  const text = String(value ?? "").trim();
  if (!text) return fallback;
  if (!/^(?:true|false|null|-?\d+(?:\.\d+)?|\{.*\}|\[.*\]|".*")$/s.test(text)) return text;
  try { return JSON.parse(text); }
  catch { return text; }
}

export function createStructuredEditorOptions({language = "json", showLineNumbers = true} = {}) {
  return {displayMode: "structured", language, showLineNumbers: showLineNumbers !== false};
}
