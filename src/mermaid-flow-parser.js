// SPDX-License-Identifier: Apache-2.0
// Mermaid flowchart importer.
//
// The parser keeps the historical return fields (`direction`, `nodes`, `edges`)
// and adds `clusters` and `diagnostics`. A line that is skipped or only partly
// applied produces a diagnostic; it is not turned into a node.

const NAMED_COLORS = {
  aliceblue: 0xf0f8ff,
  antiquewhite: 0xfaebd7,
  aqua: 0x00ffff,
  azure: 0xf0ffff,
  beige: 0xf5f5dc,
  bisque: 0xffe4c4,
  black: 0x000000,
  blanchedalmond: 0xffebcd,
  blue: 0x0000ff,
  brown: 0xa52a2a,
  chocolate: 0xd2691e,
  coral: 0xff7f50,
  cornsilk: 0xfff8dc,
  crimson: 0xdc143c,
  cyan: 0x00ffff,
  darkblue: 0x00008b,
  darkgray: 0xa9a9a9,
  darkgreen: 0x006400,
  darkgrey: 0xa9a9a9,
  darkred: 0x8b0000,
  deeppink: 0xff1493,
  deepskyblue: 0x00bfff,
  dimgray: 0x696969,
  dimgrey: 0x696969,
  dodgerblue: 0x1e90ff,
  firebrick: 0xb22222,
  floralwhite: 0xfffaf0,
  forestgreen: 0x228b22,
  fuchsia: 0xff00ff,
  ghostwhite: 0xf8f8ff,
  gold: 0xffd700,
  gray: 0x808080,
  green: 0x008000,
  grey: 0x808080,
  honeydew: 0xf0fff0,
  hotpink: 0xff69b4,
  indigo: 0x4b0082,
  ivory: 0xfffff0,
  khaki: 0xf0e68c,
  lavender: 0xe6e6fa,
  lemonchiffon: 0xfffacd,
  lightblue: 0xadd8e6,
  lightcyan: 0xe0ffff,
  lightgray: 0xd3d3d3,
  lightgreen: 0x90ee90,
  lightgrey: 0xd3d3d3,
  lightpink: 0xffb6c1,
  lightsalmon: 0xffa07a,
  lightyellow: 0xffffe0,
  lime: 0x00ff00,
  linen: 0xfaf0e6,
  magenta: 0xff00ff,
  maroon: 0x800000,
  mediumpurple: 0x9370db,
  mediumseagreen: 0x3cb371,
  midnightblue: 0x191970,
  mintcream: 0xf5fffa,
  navy: 0x000080,
  oldlace: 0xfdf5e6,
  olive: 0x808000,
  olivedrab: 0x6b8e23,
  orange: 0xffa500,
  orangered: 0xff4500,
  peru: 0xcd853f,
  pink: 0xffc0cb,
  plum: 0xdda0dd,
  purple: 0x800080,
  rebeccapurple: 0x663399,
  red: 0xff0000,
  royalblue: 0x4169e1,
  saddlebrown: 0x8b4513,
  salmon: 0xfa8072,
  sandybrown: 0xf4a460,
  seagreen: 0x2e8b57,
  silver: 0xc0c0c0,
  skyblue: 0x87ceeb,
  slategray: 0x708090,
  slategrey: 0x708090,
  snow: 0xfffafa,
  springgreen: 0x00ff7f,
  steelblue: 0x4682b4,
  tan: 0xd2b48c,
  teal: 0x008080,
  tomato: 0xff6347,
  turquoise: 0x40e0d0,
  violet: 0xee82ee,
  wheat: 0xf5deb3,
  white: 0xffffff,
  whitesmoke: 0xf5f5f5,
  yellow: 0xffff00,
  yellowgreen: 0x9acd32,
};

const FOREIGN_DIAGRAM = /^(sequenceDiagram|classDiagram|stateDiagram(?:-v2)?|erDiagram|journey|gantt|pie|gitGraph|mindmap|timeline|quadrantChart|requirementDiagram|sankey-beta|xychart-beta|block-beta|packet-beta|kanban|architecture-beta|radar-beta|C4Context|C4Container|C4Component|info)\b/i;
const KEYWORD = /^(flowchart|graph|subgraph|end|direction|classDef|class|style|linkStyle|click|accTitle|accDescr)\b/i;
const EDGE_OPERATOR = /-->|<-->|-\.->|---|==>|===|==|o--|x--|<--/;

function cleanId(value) {
  return String(value ?? "").trim();
}

function normalizeDirection(value) {
  const direction = String(value ?? "").trim().toUpperCase();
  if (direction === "TD") return "TB";
  if (direction === "TB" || direction === "BT" || direction === "LR" || direction === "RL") return direction;
  return null;
}

function keywordIsNode(body, keywordLength) {
  return /^\s*(-->|<-->|-\.->|---|==>|===|&)/.test(body.slice(keywordLength));
}

function splitStatements(line) {
  const parts = [];
  let start = 0;
  let quote = null;
  let depth = 0;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (quote) {
      if (character === quote) quote = null;
      continue;
    }
    if (character === "\"" || character === "'") {
      quote = character;
      continue;
    }
    if (character === "[" || character === "(" || character === "{") depth += 1;
    else if ((character === "]" || character === ")" || character === "}") && depth > 0) depth -= 1;
    else if (character === ";" && depth === 0) {
      parts.push({ text: line.slice(start, index), column: start + 1 });
      start = index + 1;
    }
  }
  parts.push({ text: line.slice(start), column: start + 1 });
  return parts;
}

function indexOfClosing(source, start, closer) {
  let quote = null;
  for (let index = start; index < source.length; index += 1) {
    const character = source[index];
    if (quote) {
      if (character === quote) quote = null;
      continue;
    }
    if (character === "\"" || character === "'") {
      quote = character;
      continue;
    }
    if (source.startsWith(closer, index)) return index;
  }
  return -1;
}

function unquoteLabel(raw) {
  const trimmed = String(raw ?? "").trim();
  const quoted = /^(["'])([\s\S]*)\1$/.exec(trimmed);
  const text = quoted ? quoted[2] : trimmed;
  return {
    text,
    markdown: quoted ? /^`[\s\S]*`$/.test(text.trim()) : false,
    html: /<\/?[a-z][^>\n]*>/i.test(text),
  };
}

function parseColor(value) {
  const text = String(value ?? "").trim();
  const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(text);
  if (hex) {
    let digits = hex[1];
    if (digits.length <= 4) digits = digits.slice(0, 3).split("").map((digit) => digit + digit).join("");
    if (digits.length === 8) digits = digits.slice(0, 6);
    return Number.parseInt(digits, 16);
  }
  const rgb = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/i.exec(text);
  if (rgb) {
    const channels = rgb.slice(1, 4).map((channel) => Math.max(0, Math.min(255, Number(channel))));
    return (channels[0] << 16) | (channels[1] << 8) | channels[2];
  }
  const hsl = /^hsla?\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)%\s*,\s*(\d+(?:\.\d+)?)%/i.exec(text);
  if (hsl) return hslToHex(Number(hsl[1]), Number(hsl[2]), Number(hsl[3]));
  const named = NAMED_COLORS[text.toLowerCase()];
  return named == null ? null : named;
}

function hslToHex(hue, saturationPercent, lightnessPercent) {
  const saturation = saturationPercent / 100;
  const lightness = lightnessPercent / 100;
  const chroma = saturation * Math.min(lightness, 1 - lightness);
  const channel = (offset) => {
    const k = (offset + hue / 30) % 12;
    const value = lightness - chroma * Math.max(-1, Math.min(k - 3, Math.min(9 - k, 1)));
    return Math.round(255 * Math.max(0, Math.min(1, value)));
  };
  return (channel(0) << 16) | (channel(8) << 8) | channel(4);
}

function splitStyleProperties(text) {
  const properties = [];
  let current = "";
  let currentStart = 0;
  let depth = 0;
  let quote = null;
  let started = false;
  for (let index = 0; index <= text.length; index += 1) {
    const character = index === text.length ? "," : text[index];
    if (quote && index < text.length) {
      current += character;
      if (character === quote) quote = null;
      continue;
    }
    if ((character === "\"" || character === "'") && index < text.length) {
      quote = character;
      current += character;
      started = true;
      continue;
    }
    if (character === "(") depth += 1;
    if (character === ")" && depth > 0) depth -= 1;
    if (character === "," && depth === 0) {
      if (current.trim()) properties.push({ text: current.trim(), offset: currentStart });
      current = "";
      started = false;
      currentStart = index + 1;
      continue;
    }
    if (!started && /\s/.test(character)) {
      currentStart = index + 1;
      continue;
    }
    started = true;
    current += character;
  }
  return properties;
}

function readShapeAt(source, cursor) {
  if (source.startsWith("[/", cursor) || source.startsWith("[\\", cursor)) {
    const kind = source[cursor + 1];
    let quote = null;
    for (let index = cursor + 2; index < source.length - 1; index += 1) {
      const character = source[index];
      if (quote) {
        if (character === quote) quote = null;
        continue;
      }
      if (character === "\"" || character === "'") {
        quote = character;
        continue;
      }
      if ((character === "/" || character === "\\") && source[index + 1] === "]") {
        const label = unquoteLabel(source.slice(cursor + 2, index));
        let shape = "trapezoid-alt";
        if (kind === "/" && character === "/") shape = "parallelogram";
        else if (kind === "\\" && character === "\\") shape = "parallelogram-alt";
        else if (kind === "/" && character === "\\") shape = "trapezoid";
        return { shape, label, end: index + 2 };
      }
    }
    return { error: "unclosed slanted shape", index: cursor };
  }

  const patterns = [
    ["(((", ")))", "double-circle"],
    ["((", "))", "circle"],
    ["([", "])", "stadium"],
    ["(", ")", "round"],
    ["[[", "]]", "subroutine"],
    ["[(", ")]", "db"],
    ["{{", "}}", "hexagon"],
    ["{", "}", "diamond"],
    [">", "]", "asymmetric"],
  ];
  for (const [open, close, shape] of patterns) {
    if (!source.startsWith(open, cursor)) continue;
    const contentStart = cursor + open.length;
    const closeAt = indexOfClosing(source, contentStart, close);
    if (closeAt < 0) return { error: `unclosed ${shape} shape`, index: cursor };
    return {
      shape,
      label: unquoteLabel(source.slice(contentStart, closeAt)),
      end: closeAt + close.length,
    };
  }
  if (source.startsWith("[", cursor)) {
    const closeAt = indexOfClosing(source, cursor + 1, "]");
    if (closeAt < 0) return { error: "unclosed rectangle shape", index: cursor };
    return {
      shape: "rect",
      label: unquoteLabel(source.slice(cursor + 1, closeAt)),
      end: closeAt + 1,
    };
  }
  return null;
}

function readIdAt(source, index) {
  const idMatch = /^[A-Za-z0-9_-]+/.exec(source.slice(index));
  if (!idMatch) return null;
  let id = idMatch[0];
  // Hyphens are legal in ids, but `A-->B` must not swallow the arrow into the id.
  const trailing = /-+$/.exec(id);
  if (trailing) {
    const stem = id.slice(0, -trailing[0].length);
    const rest = source.slice(index + stem.length);
    if (stem && /^(?:-->|---|-\.->|==>|===|--)/.test(rest)) id = stem;
  }
  if (!id || !/^[A-Za-z0-9_]/.test(id)) return null;
  return { id, end: index + id.length };
}

function readNodeAt(source, index) {
  const identity = readIdAt(source, index);
  if (!identity) return null;
  const id = identity.id;
  let cursor = identity.end;
  let shape = null;
  let label = null;
  let explicit = false;
  const shaped = readShapeAt(source, cursor);
  if (shaped?.error) return { error: shaped.error, index: shaped.index ?? cursor };
  if (shaped) {
    shape = shaped.shape;
    label = shaped.label;
    explicit = true;
    cursor = shaped.end;
  }
  const classes = [];
  while (source.startsWith(":::", cursor)) {
    const classMatch = /^:::([A-Za-z0-9_-]+)/.exec(source.slice(cursor));
    if (!classMatch) return { error: "incomplete class shorthand", index: cursor };
    classes.push({ name: classMatch[1], index: cursor });
    cursor += classMatch[0].length;
  }
  return { id, shape, label, explicit, classes, index, end: cursor };
}

function readPipeLabel(source, index) {
  let cursor = index;
  while (source[cursor] === " " || source[cursor] === "\t") cursor += 1;
  if (source[cursor] !== "|") return null;
  const closeAt = indexOfClosing(source, cursor + 1, "|");
  if (closeAt < 0) return { error: "edge label is missing its closing |", index: cursor };
  return { label: source.slice(cursor + 1, closeAt).trim(), end: closeAt + 1 };
}

function finishEdge(source, edge) {
  if (edge.label) return edge;
  const piped = readPipeLabel(source, edge.end);
  if (!piped) return edge;
  if (piped.error) return { ...edge, error: piped.error, index: piped.index };
  return { ...edge, label: piped.label, end: piped.end };
}

function readEdgeAt(source, index) {
  if (source.startsWith("-.", index) && !source.startsWith("-.->", index)) {
    const end = indexOfClosing(source, index + 2, ".->");
    if (end >= 0) {
      return finishEdge(source, {
        token: "-.->",
        style: "dash",
        label: source.slice(index + 2, end).trim(),
        bidirectional: false,
        end: end + 3,
      });
    }
  }
  if (source.startsWith("--", index) && !source.startsWith("---", index) && !source.startsWith("-->", index)) {
    const arrow = indexOfClosing(source, index + 2, "-->");
    const line = indexOfClosing(source, index + 2, "---");
    if (arrow >= 0 && (line < 0 || arrow <= line)) {
      return finishEdge(source, {
        token: "-->",
        style: "arrow",
        label: source.slice(index + 2, arrow).trim(),
        bidirectional: false,
        end: arrow + 3,
      });
    }
    if (line >= 0) {
      return finishEdge(source, {
        token: "---",
        style: "line",
        label: source.slice(index + 2, line).trim(),
        bidirectional: false,
        end: line + 3,
      });
    }
  }
  const tokens = [
    ["<-->", "line", true],
    ["-.->", "dash", false],
    ["-->", "arrow", false],
    ["---", "line", false],
  ];
  for (const [token, style, bidirectional] of tokens) {
    if (!source.startsWith(token, index)) continue;
    return finishEdge(source, { token, style, label: null, bidirectional, end: index + token.length });
  }
  if (/^(==>|===|==|o--|x--|<--|--o|--x)/.test(source.slice(index))) {
    return { error: "edge operator is not supported and was ignored", index };
  }
  return null;
}

/**
 * Purpose: Parse a Mermaid flowchart into Lattice's graph model, including subgraph clusters and import diagnostics.
 * @param {string} source Mermaid flowchart text.
 * @returns {{
 *   direction: "TB" | "BT" | "LR" | "RL",
 *   nodes: Array<{ id: string, label: string, shape: string, clusterPath: string[], fillColor?: number, strokeColor?: number }>,
 *   edges: Array<{ from: string, to: string, label: string, style: string, layoutIgnore: boolean }>,
 *   clusters: Array<{ id: string, label: string, parentId: string | null, direction: string | null }>,
 *   diagnostics: Array<{ line: number, column: number, message: string, severity: "warning" | "error" }>
 * }} Parsed flowchart. Throws when the source produces no nodes; `error.diagnostics` still lists what was found.
 * Side effects: none. Parsing does not render or fetch anything.
 */
export function parseMermaidFlowchart(source) {
  const diagnostics = [];
  const nodes = new Map();
  const edges = [];
  const clusters = [];
  const clusterStack = [];
  const classDefs = new Map();
  const classUses = [];
  const inlineStyles = [];
  let direction = "TB";
  let headerSeen = false;
  let missingHeaderReported = false;
  let halt = false;

  function report(severity, line, column, message) {
    diagnostics.push({
      line,
      column: Math.max(1, column || 1),
      message,
      severity,
    });
  }

  function currentPath() {
    return clusterStack.map((cluster) => cluster.id);
  }

  function ensureNode(id, { label = null, shape = null } = {}) {
    const key = cleanId(id);
    if (!key) return null;
    if (!nodes.has(key)) {
      nodes.set(key, {
        id: key,
        label: label ? String(label) : key,
        shape: shape || "rect",
        clusterPath: currentPath(),
      });
    }
    const node = nodes.get(key);
    if (label && (!node.label || node.label === node.id)) node.label = String(label);
    if (shape) node.shape = shape;
    return node;
  }

  function noteLabelIssues(token, line, column) {
    if (!token.explicit || !token.label) return;
    const at = column + token.index;
    if (token.label.html) report("warning", line, at, "HTML in the label is kept as plain text");
    if (token.label.markdown) report("warning", line, at, "Markdown label formatting is kept as plain text");
  }

  function declareToken(token, line, column) {
    ensureNode(token.id, {
      label: token.explicit ? token.label?.text ?? "" : null,
      shape: token.shape,
    });
    noteLabelIssues(token, line, column);
    for (const className of token.classes) {
      classUses.push({
        nodeId: token.id,
        className: className.name,
        line,
        column: column + className.index,
      });
    }
  }

  function pushEdge(sourceToken, targetToken, link) {
    const style = link.style;
    const layoutIgnore = style !== "arrow";
    const label = link.label || "";
    edges.push({ from: sourceToken.id, to: targetToken.id, label, style, layoutIgnore });
    if (link.bidirectional) {
      edges.push({ from: targetToken.id, to: sourceToken.id, label, style, layoutIgnore: true });
    }
  }

  function commit(parts) {
    const groups = [];
    const links = [];
    for (const part of parts) {
      if (part.kind === "nodes") groups.push(part);
      else links.push(part);
    }
    for (const group of groups) {
      for (const token of group.nodes) declareToken(token, group.line, group.column);
    }
    const pairCount = Math.min(links.length, Math.max(0, groups.length - 1));
    for (let index = 0; index < pairCount; index += 1) {
      for (const sourceToken of groups[index].nodes) {
        for (const targetToken of groups[index + 1].nodes) pushEdge(sourceToken, targetToken, links[index]);
      }
    }
    return pairCount > 0 || groups.length > 0;
  }

  function readStyleMap(text, baseColumn, line) {
    const colors = {};
    if (!String(text ?? "").trim()) return colors;
    for (const property of splitStyleProperties(text)) {
      const separator = property.text.indexOf(":");
      const key = (separator < 0 ? property.text : property.text.slice(0, separator)).trim().toLowerCase();
      const rawValue = separator < 0 ? "" : property.text.slice(separator + 1).trim();
      const column = baseColumn + property.offset;
      if (key === "fill" || key === "stroke") {
        const color = parseColor(rawValue);
        if (color == null) {
          report("warning", line, column, `${key} color "${rawValue}" could not be read and was ignored`);
          continue;
        }
        if (key === "fill") colors.fillColor = color;
        else colors.strokeColor = color;
        continue;
      }
      report("warning", line, column, `${key || "style property"} is not supported and was ignored`);
    }
    return colors;
  }

  function applyColors(node, colors) {
    if (!node || !colors) return;
    if (Number.isFinite(colors.fillColor)) node.fillColor = colors.fillColor;
    if (Number.isFinite(colors.strokeColor)) node.strokeColor = colors.strokeColor;
  }

  function handleFlowchart(body, line, column) {
    const match = /^flowchart(?:\s+(TB|TD|BT|LR|RL))?\b(.*)$/i.exec(body);
    if (!match) {
      report("error", line, column, "flowchart header could not be read");
      return;
    }
    if (headerSeen) {
      report("warning", line, column, "additional flowchart header was ignored");
      return;
    }
    headerSeen = true;
    const nextDirection = normalizeDirection(match[1] || "TB");
    direction = nextDirection || "TB";
    if (!match[1]) report("warning", line, column, "flowchart header has no direction; using TB");
    if (match[2].trim()) report("warning", line, column + match[0].length - match[2].length, "extra text after the flowchart header was ignored");
  }

  function handleSubgraph(body, line, column) {
    const rest = body.replace(/^subgraph\b/i, "").trim();
    if (!rest) {
      report("error", line, column, "subgraph is missing an id");
      return;
    }
    if (EDGE_OPERATOR.test(rest)) {
      report("error", line, column, "subgraph statement could not be read");
      return;
    }
    const shaped = /^([A-Za-z0-9_-]+)\s*\[([\s\S]*)\]$/.exec(rest);
    let id;
    let label;
    if (shaped) {
      id = shaped[1];
      label = unquoteLabel(shaped[2]).text || id;
    } else if (/^[A-Za-z0-9_-]+$/.test(rest)) {
      id = rest;
      label = rest;
    } else {
      id = rest;
      label = rest;
    }
    const parent = clusterStack.at(-1);
    const cluster = {
      id,
      label,
      parentId: parent ? parent.id : null,
      direction: null,
      line,
      column,
    };
    clusters.push(cluster);
    clusterStack.push(cluster);
  }

  function handleEnd(body, line, column) {
    const rest = body.replace(/^end\b/i, "").trim();
    if (rest) report("warning", line, column, "extra text after end was ignored");
    if (!clusterStack.length) {
      report("error", line, column, "end does not close a subgraph");
      return;
    }
    clusterStack.pop();
  }

  function handleDirection(body, line, column) {
    const match = /^direction\s+(TB|TD|BT|LR|RL)\b\s*(.*)$/i.exec(body);
    if (!match) {
      report("error", line, column, "direction statement could not be read");
      return;
    }
    if (match[2].trim()) report("warning", line, column, "extra text after direction was ignored");
    const cluster = clusterStack.at(-1);
    if (!cluster) {
      report("warning", line, column, "direction outside a subgraph is ignored");
      return;
    }
    const nextDirection = normalizeDirection(match[1]);
    if (cluster.direction) {
      report("warning", line, column, `direction replaces the previous direction of subgraph ${cluster.id}`);
    }
    cluster.direction = nextDirection;
  }

  function handleClassDef(body, line, column) {
    const match = /^classDef\s+([A-Za-z0-9_-]+)(?:\s+([\s\S]*))?$/i.exec(body);
    if (!match) {
      report("error", line, column, "classDef statement could not be read");
      return;
    }
    const className = match[1];
    const styleText = match[2] ?? "";
    if (!styleText.trim()) report("warning", line, column, `classDef ${className} has no styles`);
    if (classDefs.has(className)) {
      report("warning", line, column, `classDef ${className} replaces an earlier definition`);
    }
    const styleColumn = column + body.indexOf(styleText);
    classDefs.set(className, readStyleMap(styleText, styleColumn, line));
  }

  function handleClass(body, line, column) {
    const match = /^class\s+([A-Za-z0-9_-]+(?:\s*,\s*[A-Za-z0-9_-]+)*)\s+([A-Za-z0-9_-]+)$/i.exec(body);
    if (!match) {
      report("error", line, column, "class statement could not be read");
      return;
    }
    const className = match[2];
    const idList = match[1];
    const listColumn = column + body.indexOf(idList);
    const ids = [];
    const idPattern = /[A-Za-z0-9_-]+/g;
    let idMatch = idPattern.exec(idList);
    while (idMatch) {
      ids.push({ id: idMatch[0], column: listColumn + idMatch.index });
      idMatch = idPattern.exec(idList);
    }
    for (const entry of ids) {
      classUses.push({ nodeId: entry.id, className, line, column: entry.column });
    }
  }

  function handleStyle(body, line, column) {
    const match = /^style\s+([A-Za-z0-9_-]+)\s+([\s\S]+)$/i.exec(body);
    if (!match) {
      report("error", line, column, "style statement could not be read");
      return;
    }
    const styleText = match[2];
    const styleColumn = column + body.indexOf(styleText);
    inlineStyles.push({
      nodeId: match[1],
      colors: readStyleMap(styleText, styleColumn, line),
      line,
      column,
    });
  }

  function parseLinkOrNode(body, line, column) {
    const parts = [];
    let index = 0;
    let expectNode = true;

    const fail = (at, message) => {
      const applied = commit(parts);
      report(applied ? "warning" : "error", line, column + at, message);
    };

    while (index < body.length) {
      while (index < body.length && /\s/.test(body[index])) index += 1;
      if (index >= body.length) break;
      if (!expectNode) {
        const edge = readEdgeAt(body, index);
        if (!edge) {
          fail(index, `unexpected text "${body.slice(index).trim()}"`);
          return;
        }
        if (edge.error) {
          commit(parts);
          report("error", line, column + (edge.index ?? index), edge.error);
          return;
        }
        parts.push({ kind: "edge", ...edge });
        index = edge.end;
        expectNode = true;
        continue;
      }

      const group = [];
      while (index < body.length) {
        while (index < body.length && /\s/.test(body[index])) index += 1;
        if (index >= body.length) break;
        if (body[index] === "&") {
          if (group.length) parts.push({ kind: "nodes", nodes: group, line, column });
          const applied = commit(parts);
          report(applied ? "warning" : "error", line, column + index, "& is missing a node");
          return;
        }
        const node = readNodeAt(body, index);
        if (!node) {
          if (group.length) parts.push({ kind: "nodes", nodes: group, line, column });
          if (!group.length && !parts.length) {
            report("error", line, column + index, "unrecognized statement");
            return;
          }
          fail(index, `unexpected text "${body.slice(index).trim()}"`);
          return;
        }
        if (node.error) {
          if (group.length) parts.push({ kind: "nodes", nodes: group, line, column });
          commit(parts);
          report("error", line, column + (node.index ?? index), node.error);
          return;
        }
        group.push(node);
        index = node.end;
        while (index < body.length && /\s/.test(body[index])) index += 1;
        if (body[index] === "&") {
          let look = index + 1;
          while (look < body.length && /\s/.test(body[look])) look += 1;
          if (look >= body.length || body[look] === "&") {
            parts.push({ kind: "nodes", nodes: group, line, column });
            const applied = commit(parts);
            report(applied ? "warning" : "error", line, column + index, "& is missing a node");
            return;
          }
          index += 1;
          continue;
        }
        break;
      }
      if (!group.length) {
        fail(index, "edge is missing a target");
        return;
      }
      parts.push({ kind: "nodes", nodes: group, line, column });
      expectNode = false;
    }

    if (expectNode && parts.at(-1)?.kind === "edge") {
      parts.pop();
      commit(parts);
      report("warning", line, column + Math.max(0, index - 1), "edge is missing a target");
      return;
    }
    commit(parts);
  }

  function parseStatement(statementText, line, startColumn) {
    const lead = statementText.match(/^\s*/)[0].length;
    const body = statementText.slice(lead);
    const column = startColumn + lead;
    if (!body) return;

    const foreign = isForeignDiagram(body);
    if (foreign) {
      report("error", line, column, `${foreign} diagrams are not supported and were not imported`);
      halt = true;
      return;
    }

    const keyword = KEYWORD.exec(body);
    if (keyword && !keywordIsNode(body, keyword[0].length)) {
      const name = keyword[1].toLowerCase();
      if (name === "flowchart") {
        handleFlowchart(body, line, column);
        return;
      }
      if (name === "graph") {
        headerSeen = true;
        missingHeaderReported = true;
        report("warning", line, column, "graph headers are not supported; the direction was ignored");
        return;
      }
      if (!headerSeen && !missingHeaderReported) {
        report("warning", line, column, "expected a flowchart header");
        missingHeaderReported = true;
      }
      if (name === "linkstyle") {
        report("warning", line, column, "linkStyle is not supported and was ignored");
        return;
      }
      if (name === "click") {
        report("warning", line, column, "click callbacks are not supported and were ignored");
        return;
      }
      if (name === "acctitle") {
        report("warning", line, column, "accTitle is not supported and was ignored");
        return;
      }
      if (name === "accdescr") {
        report("warning", line, column, "accDescr is not supported and was ignored");
        return;
      }
      if (name === "subgraph") {
        handleSubgraph(body, line, column);
        return;
      }
      if (name === "end") {
        handleEnd(body, line, column);
        return;
      }
      if (name === "direction") {
        handleDirection(body, line, column);
        return;
      }
      if (name === "classdef") {
        handleClassDef(body, line, column);
        return;
      }
      if (name === "class") {
        handleClass(body, line, column);
        return;
      }
      if (name === "style") {
        handleStyle(body, line, column);
        return;
      }
    }

    if (!headerSeen && !missingHeaderReported) {
      report("warning", line, column, "expected a flowchart header");
      missingHeaderReported = true;
    }
    parseLinkOrNode(body, line, column);
  }

  function isForeignDiagram(body) {
    const match = FOREIGN_DIAGRAM.exec(body);
    if (!match) return null;
    const rest = body.slice(match[0].length);
    if (/^\s*[\[\(\{>]/.test(rest)) return null;
    if (/^\s*(-->|<-->|-\.->|---|==|&|:::)/.test(rest)) return null;
    return match[1];
  }

  const rawLines = String(source ?? "").split(/\r?\n/);
  for (let lineIndex = 0; lineIndex < rawLines.length; lineIndex += 1) {
    if (halt) break;
    const rawLine = rawLines[lineIndex];
    const lineNumber = lineIndex + 1;
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith("%%")) {
      if (/^%%\s*\{/.test(trimmed)) {
        const column = rawLine.match(/^\s*/)[0].length + 1;
        report("warning", lineNumber, column, "Mermaid init directives are not supported and were ignored");
      }
      continue;
    }
    for (const statement of splitStatements(rawLine)) {
      if (halt) break;
      parseStatement(statement.text, lineNumber, statement.column);
    }
  }

  while (clusterStack.length) {
    const cluster = clusterStack.pop();
    report("warning", cluster.line, cluster.column, `subgraph ${cluster.id} has no matching end`);
  }

  const defaultClass = classDefs.get("default");
  if (defaultClass) {
    for (const node of nodes.values()) applyColors(node, defaultClass);
  }
  for (const use of classUses) {
    const node = nodes.get(use.nodeId);
    if (!node) {
      report("warning", use.line, use.column, `class names unknown node ${use.nodeId} and was ignored`);
      continue;
    }
    const definition = classDefs.get(use.className);
    if (!definition) {
      report("warning", use.line, use.column, `class ${use.className} is not defined and was not applied to ${use.nodeId}`);
      continue;
    }
    if (use.className === "default") continue;
    applyColors(node, definition);
  }
  for (const use of inlineStyles) {
    const node = nodes.get(use.nodeId);
    if (!node) {
      report("warning", use.line, use.column, `style names unknown node ${use.nodeId} and was ignored`);
      continue;
    }
    applyColors(node, use.colors);
  }

  diagnostics.sort((left, right) => left.line - right.line || left.column - right.column || left.message.localeCompare(right.message));

  if (!nodes.size) {
    if (!diagnostics.length) {
      report("error", 1, 1, "no flowchart nodes were found");
    }
    const error = new Error("No nodes parsed (expected flowchart TB/LR with edges)");
    error.diagnostics = diagnostics;
    throw error;
  }

  return {
    direction,
    nodes: Array.from(nodes.values()),
    edges,
    clusters: clusters.map((cluster) => ({
      id: cluster.id,
      label: cluster.label,
      parentId: cluster.parentId,
      direction: cluster.direction,
    })),
    diagnostics,
  };
}
