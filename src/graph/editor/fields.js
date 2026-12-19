export function isPortTypeStructured(type) {
  const normalized = String(type ?? "").trim().toLowerCase();
  return normalized === "object" || normalized === "list" || normalized === "file" || normalized === "file_ref";
}

export function buildPortEditorTitle(activePortEdit) {
  if (!activePortEdit) return "PORT EDITOR";
  const action = activePortEdit.isNew ? "ADD" : "EDIT";
  const direction = activePortEdit.direction === "input" ? "INPUT" : "OUTPUT";
  return `${action} ${direction} PORT`;
}

export function suggestPortLabel(direction, count) {
  return `${direction === "input" ? "Input" : "Output"} ${count}`;
}

export function suggestPortKey(direction, count) {
  return sanitizePortKey(`${direction}_${count}`, `${direction}_${count}`);
}

export function sanitizePortKey(value, fallback = "port") {
  const normalized = String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return normalized || String(fallback ?? "port");
}

export function ensureUniquePortKey(ports, candidateKey, currentIndex = null) {
  const taken = new Set(
    (Array.isArray(ports) ? ports : [])
      .map((port, index) => (index === currentIndex ? "" : String(port?.key ?? "").trim()))
      .filter(Boolean),
  );
  if (!taken.has(candidateKey)) {
    return candidateKey;
  }

  let suffix = 2;
  let nextKey = `${candidateKey}_${suffix}`;
  while (taken.has(nextKey)) {
    suffix += 1;
    nextKey = `${candidateKey}_${suffix}`;
  }
  return nextKey;
}

export function clonePortValue(value) {
  if (value == null) return value ?? null;
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return value;
  }
}

export function isInputPortBound(graph, nodeId, portKey) {
  const edges = Array.isArray(graph?.edges) ? graph.edges : [];
  return edges.some((edge) => {
    return String(edge?.toId ?? "") === String(nodeId ?? "")
      && String(edge?.toPort ?? "") === String(portKey ?? "")
      && String(edge?.fromPort ?? "").trim() !== "";
  });
}

export function isMultilinePortEditor(port) {
  return isPortTypeStructured(port?.type);
}

export function getEdgeInspectorTitle(edge) {
  const source = formatEdgeEndpoint(edge?.fromId, edge?.fromPort);
  const target = formatEdgeEndpoint(edge?.toId, edge?.toPort);
  return `${source} -> ${target}`;
}

export function formatEdgeEndpoint(nodeId, portKey) {
  const nodeText = String(nodeId ?? "").trim() || "(none)";
  const portText = String(portKey ?? "").trim();
  return portText ? `${nodeText}.${portText}` : nodeText;
}

export function resolveNodePosition(node) {
  if (Number.isFinite(node?.positionX) || Number.isFinite(node?.positionZ)) {
    return {
      x: Number(node?.positionX ?? 0),
      z: Number(node?.positionZ ?? 0),
    };
  }
  if (node?.position && typeof node.position === "object") {
    return {
      x: Number(node.position.x ?? 0),
      z: Number(node.position.z ?? -(node.position.y ?? 0)),
    };
  }
  if (Number.isFinite(node?.x) || Number.isFinite(node?.y)) {
    return {
      x: Number(node?.x ?? 0),
      z: Number.isFinite(node?.z) ? Number(node.z) : -Number(node?.y ?? 0),
    };
  }

  const laneColumn = Number(node?.laneColumn ?? 0);
  const laneRow = Number(node?.laneRow ?? 0);
  return {
    x: laneColumn * 10 - 15,
    z: laneRow * 6 - 1.5,
  };
}
