// SPDX-License-Identifier: Apache-2.0
export * from "./core/derived.js";

/**
 * Assign each node to a group id based on a layout-grouping mode.
 * Supported modes: "nodeField", "applicationEnvInfer"; default puts all nodes in "GROUP".
 * @param {{ nodes?: any[], edges?: any[] }} graph
 * @param {string} mode
 * @param {{ field?: string, fallback?: string }} [opts]
 * @returns {Map<string, string>}
 */
export function makeGroupByIdForLayoutMode(graph, mode, opts = {}) {
  const nodes = graph?.nodes || [];
  const edges = graph?.edges || [];

  if (mode === "nodeField") {
    const field = String(opts?.field || "organization");
    const fallback = String(opts?.fallback || "SHARED");
    const groupById = new Map();
    for (const n of nodes) {
      const override = opts?.fallbackFieldByType?.[n?.type];
      const v = n?.[field] ?? (override ? n?.[override] : null);
      groupById.set(n.id, v != null && String(v).trim() ? String(v) : fallback);
    }
    return groupById;
  }

  // Built-in application grouping (env + resource inference), formerly per-scene code.
  // This is generic algorithmic behavior selected by config.
  if (mode === "applicationEnvInfer") {
    const envByAppId = new Map();
    for (const n of nodes) {
      if (n?.type === "application" && n.environment) envByAppId.set(n.id, n.environment);
    }

    const explicitEnvById = new Map(nodes.filter(n => n?.environment).map(n => [n.id,n.environment]));
    const inferEdgeTypes = new Set(["APP_USES_SERVER", "APP_USES_FILESHARE"]);
    const resourceEnvCounts = new Map();
    for (const e of edges) {
      const t = e?.type;
      if (!inferEdgeTypes.has(t)) continue;
      const env = envByAppId.get(e.fromId);
      if (!env) continue;
      if (!resourceEnvCounts.has(e.toId)) resourceEnvCounts.set(e.toId, new Map());
      const m = resourceEnvCounts.get(e.toId);
      m.set(env, (m.get(env) || 0) + 1);
    }

    const inheritedTypes = new Set(opts?.inheritEdgeTypes ?? []);
    const shared = String(opts?.shared || "SHARED");
    const unknown = String(opts?.unknown || shared);
    // Inherit from declared/inferred host environments without allowing an
    // unclassified host to hide a genuinely unknown resource.
    const inheritedCounts = new Map();
    for (const e of edges) {
      if (!inheritedTypes.has(e?.type)) continue;
      const envs = explicitEnvById.has(e.fromId) ? [explicitEnvById.get(e.fromId)]
        : resourceEnvCounts.get(e.fromId)?.keys() ?? [];
      const candidates = inheritedCounts.get(e.toId) ?? new Set();
      for (const env of envs) candidates.add(env);
      inheritedCounts.set(e.toId,candidates);
    }
    const groupById = new Map();
    for (const n of nodes) {
      if (n?.environment) {
        groupById.set(n.id, n.environment);
        continue;
      }
      const envs = new Set([...(resourceEnvCounts.get(n.id)?.keys() ?? []), ...(inheritedCounts.get(n.id) ?? [])]);
      groupById.set(n.id, envs.size === 0 ? unknown : envs.size >= 2 ? shared : envs.values().next().value);
    }
    return groupById;
  }

  // Default: single group.
  const groupById = new Map();
  for (const n of nodes) groupById.set(n.id, "GROUP");
  return groupById;
}
