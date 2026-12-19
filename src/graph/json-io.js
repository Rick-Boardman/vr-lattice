// SPDX-License-Identifier: Apache-2.0
import { validateGraphJsonDocument } from "./core/validation.js";
export { validateGraphJsonDocument };
// Shared JSON IO helpers for runtime graph scenes.
// Purpose: consistent fetch+timeout+errors across scenes (Quest-safe).

function formatError(e) {
  try {
    if (!e) return String(e);
    if (typeof e === "string") return e;
    if (typeof e === "object" && e.message) return String(e.message);
    return String(e);
  } catch {
    return "(unknown error)";
  }
}

/**
 * Purpose: Export the canonical timeout budget for shared graph JSON fetches.
 * Return value: the default graph JSON fetch timeout in milliseconds.
 * Side effects: none; constant export.
 */
export const DEFAULT_GRAPH_JSON_TIMEOUT_MS = 15000;
const GRAPH_JSON_ERROR_PREVIEW_LIMIT = 6;

/**
 * @param {{ timeoutMs?: number, signal?: AbortSignal | null }} [options]
 */
function createTimedAbortController({
  timeoutMs = DEFAULT_GRAPH_JSON_TIMEOUT_MS,
  signal = null,
} = {}) {
  const controller = new AbortController();
  const timeout = Math.max(0, Number(timeoutMs) || 0);
  const timerId = setTimeout(() => controller.abort(), timeout);

  let cleanupExternal = null;
  if (signal && typeof signal === "object") {
    const onAbort = () => {
      try {
        controller.abort();
      } catch {
        // no-op
      }
    };
    try {
      signal.addEventListener?.("abort", onAbort, { once: true });
      cleanupExternal = () => signal.removeEventListener?.("abort", onAbort);
    } catch {
      // no-op
    }
  }

  return {
    controller,
    timeout,
    dispose() {
      clearTimeout(timerId);
      try {
        cleanupExternal?.();
      } catch {
        // no-op
      }
    },
  };
}

/**
 * @param {{
 *   url?: string,
 *   timeoutMs?: number,
 *   cache?: RequestCache,
 *   signal?: AbortSignal | null,
 *   resourceLabel?: string,
 *   wrapNetworkError?: boolean,
 * }} [options]
 */
async function fetchResponseWithTimeout({
  url,
  timeoutMs = DEFAULT_GRAPH_JSON_TIMEOUT_MS,
  cache = "no-store",
  signal = null,
  resourceLabel = "JSON",
  wrapNetworkError = true,
} = {}) {
  if (!url) throw new Error("fetchResponseWithTimeout: missing url");
  if (typeof globalThis.fetch !== "function") {
    throw new Error(`fetch unavailable (cannot load ${resourceLabel})`);
  }

  const timeoutController = createTimedAbortController({ timeoutMs, signal });

  let res;
  try {
    res = await fetch(url, { cache, signal: timeoutController.controller.signal });
  } catch (e) {
    if (e && typeof e === "object" && e.name === "AbortError") {
      throw new Error(`Timed out loading ${resourceLabel} '${url}' after ${timeoutController.timeout}ms`);
    }
    if (wrapNetworkError) {
      throw new Error(`Failed to fetch '${url}': ${formatError(e)}`);
    }
    throw e;
  } finally {
    timeoutController.dispose();
  }

  if (!res?.ok) {
    throw new Error(`Failed to load ${resourceLabel} '${url}' (HTTP ${res?.status ?? "?"})`);
  }

  return res;
}

/**
 * Purpose: Fetch a JSON document with the shared timeout and error-wrapping policy used by runtime graph scenes.
 * @param {object} [options] JSON fetch options.
 * @param {string} [options.url] URL to fetch.
 * @param {number} [options.timeoutMs=DEFAULT_GRAPH_JSON_TIMEOUT_MS] Timeout budget in milliseconds.
 * @param {RequestCache} [options.cache="no-store"] Request cache mode forwarded to `fetch`.
 * @param {AbortSignal | null} [options.signal=null] Optional external abort signal chained into the timeout controller.
 * @returns {Promise<unknown>} Parsed JSON payload.
 * Side effects: performs a network request and allocates a timeout-backed abort controller. Throws when the URL is missing, the fetch fails, the request times out, or the response body is not valid JSON.
 */
export async function fetchJsonWithTimeout({
  url,
  timeoutMs = DEFAULT_GRAPH_JSON_TIMEOUT_MS,
  cache = "no-store",
  signal = null,
} = {}) {
  if (!url) throw new Error("fetchJsonWithTimeout: missing url");
  const res = await fetchResponseWithTimeout({
    url,
    timeoutMs,
    cache,
    signal,
    resourceLabel: "JSON",
    wrapNetworkError: true,
  });

  try {
    return await res.json();
  } catch (e) {
    throw new Error(`Invalid JSON from '${url}': ${formatError(e)}`);
  }
}

/**
 * Purpose: Fetch a graph JSON document, validate it against the shared graph contract, and return the parsed document when validation succeeds.
 * @param {object} [options] Graph-load options.
 * @param {string} [options.url] URL to fetch.
 * @param {number} [options.timeoutMs=DEFAULT_GRAPH_JSON_TIMEOUT_MS] Timeout budget in milliseconds.
 * @param {RequestCache} [options.cache="no-store"] Request cache mode forwarded to `fetch`.
 * @param {AbortSignal | null} [options.signal=null] Optional external abort signal chained into the timeout controller.
 * @param {number | null} [options.schemaVersion=null] Optional schema version that the loaded graph must match.
 * @param {string} [options.resourceLabel="graph"] Resource label used in wrapped fetch errors.
 * @param {string} [options.invalidGraphLabel="Invalid graph JSON"] Prefix used when validation fails.
 * @returns {Promise<unknown>} Parsed graph JSON document after validation succeeds.
 * Side effects: performs a network request and validation pass. Throws when the URL is missing, the fetch fails, the response JSON is invalid, or the graph schema check fails.
 */
export async function loadValidatedGraphJson({
  url,
  timeoutMs = DEFAULT_GRAPH_JSON_TIMEOUT_MS,
  cache = "no-store",
  signal = null,
  schemaVersion = null,
  resourceLabel = "graph",
  invalidGraphLabel = "Invalid graph JSON",
} = {}) {
  if (!url) throw new Error("loadValidatedGraphJson: missing url");

  const res = await fetchResponseWithTimeout({
    url,
    timeoutMs,
    cache,
    signal,
    resourceLabel,
    wrapNetworkError: false,
  });

  const json = await res.json();
  const validation = validateGraphJsonDocument(json, { schemaVersion });
  if (!validation.ok) {
    throw new Error(`${invalidGraphLabel}: ${validation.errors.slice(0, GRAPH_JSON_ERROR_PREVIEW_LIMIT).join("; ")}`);
  }
  return json;
}
