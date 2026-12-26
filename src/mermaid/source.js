// SPDX-License-Identifier: Apache-2.0
const DEFAULT_FETCH_CACHE_MODE = "no-store";
const MERMAID_FENCE = "```";
const MERMAID_LANGUAGE = "mermaid";

/**
 * Purpose: Fetch Mermaid source text from a URL using the shared runtime cache policy for the Mermaid 3D tooling.
 * @param {string} url URL to fetch. Must resolve to a text response.
 * @param {object} [options] Fetch options.
 * @param {RequestCache} [options.cache="no-store"] Request cache mode forwarded to `fetch`.
 * @returns {Promise<string>} Resolved Mermaid source text.
 * Side effects: performs a network request. Throws when the URL is missing or when the HTTP response is not successful.
 */
export async function fetchMermaidSourceText(
  url,
  { cache = DEFAULT_FETCH_CACHE_MODE } = {}
) {
  if (!url) {
    throw new Error("fetchMermaidSourceText: missing url");
  }

  const res = await fetch(url, { cache });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }

  return await res.text();
}

/**
 * Purpose: Extract the first fenced Mermaid code block from a Markdown document so the shared Mermaid runtime can parse only the flowchart source.
 * @param {string} markdownText Markdown text that may contain fenced code blocks.
 * @returns {string | null} The contents of the first fenced `mermaid` block, or `null` when none is present.
 * Side effects: none; pure string-parsing helper.
 */
export function extractFirstMermaidBlock(markdownText) {
  const source = String(markdownText ?? "");
  // A delimiter is a line, not an occurrence of three backticks in prose or a label.
  const fenceLines = /^ {0,3}(`{3,})([^`\r\n]*)\r?(?:\n|$)/gm;
  let opening = null;

  for (const match of source.matchAll(fenceLines)) {
    const [, marker, info] = match;
    if (!opening) {
      opening = {
        length: marker.length,
        contentStart: match.index + match[0].length,
        mermaid: marker === MERMAID_FENCE && info.trim().toLowerCase() === MERMAID_LANGUAGE,
      };
    } else if (marker.length >= opening.length && !info.trim()) {
      if (opening.mermaid) return source.slice(opening.contentStart, match.index);
      opening = null;
    }
  }

  return null;
}
