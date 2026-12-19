// SPDX-License-Identifier: Apache-2.0
/**
 * Purpose: Validate that an arbitrary value conforms to the shared runtime graph JSON document contract.
 * @param {unknown} graph Candidate graph document.
 * @param {object} [options] Validation options.
 * @param {number | null} [options.schemaVersion=null] Optional schema version that the graph must match.
 * @returns {{ ok: boolean, errors: string[] }} Validation result containing a success flag and any accumulated validation errors.
 * Side effects: none; pure validation helper.
 */
export function validateGraphJsonDocument(graph, { schemaVersion = null } = {}) {
  const errors = [];
  const g = /** @type {any} */ (graph && typeof graph === "object" ? graph : null);
  if (!g) errors.push("graph must be an object");

  if (schemaVersion !== null && g?.schemaVersion !== schemaVersion) {
    errors.push(`schemaVersion must be ${schemaVersion}`);
  }

  if (!Array.isArray(g?.nodes)) errors.push("nodes must be an array");
  if (!Array.isArray(g?.edges)) errors.push("edges must be an array");

  const nodeIds = new Set();
  for (const node of Array.isArray(g?.nodes) ? g.nodes : []) {
    if (!node || typeof node !== "object") {
      errors.push("node must be an object");
      continue;
    }
    if (typeof node.id !== "string" || !node.id.trim()) errors.push("node.id must be a non-empty string");
    if (typeof node.type !== "string" || !node.type.trim()) errors.push("node.type must be a non-empty string");
    if (typeof node.displayName !== "string") errors.push("node.displayName must be a string");
    if (typeof node.id === "string" && node.id.trim()) nodeIds.add(node.id);
  }

  for (const edge of Array.isArray(g?.edges) ? g.edges : []) {
    if (!edge || typeof edge !== "object") {
      errors.push("edge must be an object");
      continue;
    }
    if (typeof edge.fromId !== "string" || !edge.fromId.trim()) errors.push("edge.fromId must be a non-empty string");
    if (typeof edge.toId !== "string" || !edge.toId.trim()) errors.push("edge.toId must be a non-empty string");
    if (typeof edge.type !== "string" || !edge.type.trim()) errors.push("edge.type must be a non-empty string");
    if (typeof edge.fromId === "string" && edge.fromId && !nodeIds.has(edge.fromId)) {
      errors.push(`edge.fromId '${edge.fromId}' not found in nodes`);
    }
    if (typeof edge.toId === "string" && edge.toId && !nodeIds.has(edge.toId)) {
      errors.push(`edge.toId '${edge.toId}' not found in nodes`);
    }
  }

  return { ok: errors.length === 0, errors };
}
