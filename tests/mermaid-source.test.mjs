import test from "node:test";
import assert from "node:assert/strict";
import { extractFirstMermaidBlock } from "../src/mermaid/source.js";

test("inline fence text in prose does not swallow the real diagram", () => {
  const markdown = "Use ```mermaid for a diagram.\n\n```mermaid\nflowchart LR\nA-->B\n```";
  assert.equal(extractFirstMermaidBlock(markdown), "flowchart LR\nA-->B\n");
  assert.equal(extractFirstMermaidBlock("Prose says ```mermaid\nA-->B\n```"), null);
});

test("inline backticks in a Mermaid comment do not truncate the graph", () => {
  const source = "flowchart LR\r\n%% the ``` marker\r\nA-->B\r\n";
  const markdown = "  ```Mermaid\r\n" + source + "  ```  \r\n```mermaid\nsecond\n```";
  assert.equal(extractFirstMermaidBlock(markdown), source);
});

test("a demonstrated fence inside a longer Markdown example is not a diagram", () => {
  const example = "````markdown\n```mermaid\nflowchart RL\nExampleOnly-->Ignored\n```\n````\n";
  assert.equal(extractFirstMermaidBlock(example), null);
  assert.equal(extractFirstMermaidBlock(example + "```mermaid\nflowchart LR\nA-->B\n```"), "flowchart LR\nA-->B\n");
});

test("an unfinished block stays absent and an empty closed block stays empty", () => {
  assert.equal(extractFirstMermaidBlock("```mermaid\nA-->B\n"), null);
  assert.equal(extractFirstMermaidBlock("```mermaid\n```"), "");
});
