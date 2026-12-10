import test from "node:test";
import assert from "node:assert/strict";
import { parseMermaidFlowchart } from "../src/mermaid/index.js";
import { layoutFlow } from "../src/mermaid-flow-layout.js";
import { layoutFlowWithClusters } from "../src/mermaid-flow-cluster-layout.js";

const INSIGHT_SAMPLE = `flowchart TD
  subgraph Intake[Request Intake]
    Start([Start])
    Capture[Capture Request]
  end
  subgraph Automation[Automation Lane]
    Route{Route Work}
    Worker[[Dispatch Worker]]
  end
  subgraph Review[Review and Close]
    SignOff[/Human Review/]
    Done((Done))
  end
  Start --> Capture --> Route
  Route --> Worker
  Worker -.->|sign-off| SignOff
  SignOff --> Done
  SignOff -.->|rework| Capture
`;

function byId(parsed, id) {
  const node = parsed.nodes.find((entry) => entry.id === id);
  assert.ok(node, `missing node ${id}`);
  return node;
}

function messages(parsed, severity) {
  return parsed.diagnostics
    .filter((diagnostic) => !severity || diagnostic.severity === severity)
    .map((diagnostic) => diagnostic.message);
}

test("documented flowchart example keeps its nodes, shapes, and edges", () => {
  const parsed = parseMermaidFlowchart(`flowchart LR
  Start((Start)) --> Upload[Upload document]
  Upload --> Check{Readable?}
  Check -->|Yes| Process[Process document]
  Check -->|No| Review(Manual review)
  Process --> Done[Result]
  Store[("Artifacts")] --- Process
  Review -.->|Retry| Upload
`);
  assert.equal(parsed.direction, "LR");
  assert.deepEqual(parsed.diagnostics, []);
  assert.equal(parsed.nodes.length, 7);
  assert.equal(byId(parsed, "Start").shape, "circle");
  assert.equal(byId(parsed, "Upload").label, "Upload document");
  assert.equal(byId(parsed, "Check").shape, "diamond");
  assert.equal(byId(parsed, "Review").shape, "round");
  assert.equal(byId(parsed, "Store").shape, "db");
  assert.equal(byId(parsed, "Store").label, "Artifacts");
  assert.equal(parsed.edges.length, 7);
  const yes = parsed.edges.find((edge) => edge.label === "Yes");
  assert.equal(yes.from, "Check");
  assert.equal(yes.to, "Process");
  assert.equal(yes.style, "arrow");
  assert.equal(yes.layoutIgnore, false);
  const store = parsed.edges.find((edge) => edge.from === "Store");
  assert.equal(store.style, "line");
  assert.equal(store.layoutIgnore, true);
  const retry = parsed.edges.find((edge) => edge.label === "Retry");
  assert.equal(retry.style, "dash");
  assert.equal(retry.layoutIgnore, true);
});

test("a leading comment does not hide the flowchart direction", () => {
  const parsed = parseMermaidFlowchart("%% intro\nflowchart LR\nA --> B\n");
  assert.equal(parsed.direction, "LR");
  assert.deepEqual(parsed.diagnostics, []);
});

test("TD normalizes to TB and BT/RL are preserved", () => {
  assert.equal(parseMermaidFlowchart("flowchart TD\nA-->B").direction, "TB");
  assert.equal(parseMermaidFlowchart("flowchart bt\nA-->B").direction, "BT");
  assert.equal(parseMermaidFlowchart("flowchart RL\nA-->B").direction, "RL");
});

test("layout places BT below-to-above and RL right-to-left", () => {
  const tb = layoutFlow(parseMermaidFlowchart("flowchart TB\nA --> B"));
  const bt = layoutFlow(parseMermaidFlowchart("flowchart BT\nA --> B"));
  const lr = layoutFlow(parseMermaidFlowchart("flowchart LR\nA --> B"));
  const rl = layoutFlow(parseMermaidFlowchart("flowchart RL\nA --> B"));
  assert.ok(tb.get("A").z < tb.get("B").z);
  assert.ok(bt.get("A").z > bt.get("B").z);
  assert.ok(lr.get("A").x < lr.get("B").x);
  assert.ok(rl.get("A").x > rl.get("B").x);
});

test("unquoted and quoted node shapes keep their labels", () => {
  const parsed = parseMermaidFlowchart(`flowchart LR
    R[Rect]
    Q["Quoted"]
    O(Round)
    S([Stadium])
    U[[Subroutine]]
    D[(Database)]
    Qd[("Quoted db")]
    C((Circle))
    W(((Double)))
    G{Diamond}
    H{{Hexagon}}
    P[/Para/]
    Pa[\\Para alt\\]
    T[/Trap\\]
    Ta[\\Trap alt/]
    F>Flag]
  `);
  assert.deepEqual(parsed.diagnostics, []);
  const shapes = Object.fromEntries(parsed.nodes.map((node) => [node.id, [node.shape, node.label]]));
  assert.deepEqual(shapes, {
    R: ["rect", "Rect"],
    Q: ["rect", "Quoted"],
    O: ["round", "Round"],
    S: ["stadium", "Stadium"],
    U: ["subroutine", "Subroutine"],
    D: ["db", "Database"],
    Qd: ["db", "Quoted db"],
    C: ["circle", "Circle"],
    W: ["double-circle", "Double"],
    G: ["diamond", "Diamond"],
    H: ["hexagon", "Hexagon"],
    P: ["parallelogram", "Para"],
    Pa: ["parallelogram-alt", "Para alt"],
    T: ["trapezoid", "Trap"],
    Ta: ["trapezoid-alt", "Trap alt"],
    F: ["asymmetric", "Flag"],
  });
});

test("a later bare reference does not overwrite a declared shape", () => {
  const parsed = parseMermaidFlowchart("flowchart LR\nC{Decision}\nA[One]\nA((Two))\nA --> C\n");
  assert.equal(byId(parsed, "C").shape, "diamond");
  assert.equal(byId(parsed, "C").label, "Decision");
  assert.equal(byId(parsed, "A").label, "One");
  assert.equal(byId(parsed, "A").shape, "circle");
});

test("fan-in, fan-out, and labeled chains create one edge per pair", () => {
  const parsed = parseMermaidFlowchart(`flowchart LR
    A & B -->|Yes| C & D
    A --> E & F --> G
    P -- Approved --> Q
    P -. Retry .-> Q
    M <--> N
  `);
  assert.deepEqual(parsed.diagnostics, []);
  const cross = parsed.edges.filter((edge) => edge.label === "Yes").map((edge) => `${edge.from}->${edge.to}`);
  assert.deepEqual(cross, ["A->C", "A->D", "B->C", "B->D"]);
  const chain = parsed.edges
    .filter((edge) => ["A", "E", "F"].includes(edge.from) && edge.label === "")
    .map((edge) => `${edge.from}->${edge.to}`);
  assert.deepEqual(chain, ["A->E", "A->F", "E->G", "F->G"]);
  const approved = parsed.edges.find((edge) => edge.label === "Approved");
  assert.equal(approved.style, "arrow");
  const retry = parsed.edges.find((edge) => edge.label === "Retry");
  assert.equal(retry.style, "dash");
  assert.equal(retry.layoutIgnore, true);
  const bidirectional = parsed.edges.filter((edge) => edge.from === "M" || edge.from === "N");
  assert.equal(bidirectional.length, 2);
  assert.ok(bidirectional.every((edge) => edge.layoutIgnore && edge.style === "line"));
});

test("Insight's sample diagram imports subgraphs, shapes, and edges with no diagnostics", () => {
  const parsed = parseMermaidFlowchart(INSIGHT_SAMPLE);
  assert.deepEqual(parsed.diagnostics, []);
  assert.equal(parsed.direction, "TB");
  assert.deepEqual(parsed.clusters.map((cluster) => [cluster.id, cluster.label, cluster.parentId, cluster.direction]), [
    ["Intake", "Request Intake", null, null],
    ["Automation", "Automation Lane", null, null],
    ["Review", "Review and Close", null, null],
  ]);
  assert.deepEqual(byId(parsed, "Start").clusterPath, ["Intake"]);
  assert.equal(byId(parsed, "Start").shape, "stadium");
  assert.deepEqual(byId(parsed, "Capture").clusterPath, ["Intake"]);
  assert.equal(byId(parsed, "Route").shape, "diamond");
  assert.deepEqual(byId(parsed, "Route").clusterPath, ["Automation"]);
  assert.equal(byId(parsed, "Worker").shape, "subroutine");
  assert.equal(byId(parsed, "Worker").label, "Dispatch Worker");
  assert.equal(byId(parsed, "SignOff").shape, "parallelogram");
  assert.equal(byId(parsed, "SignOff").label, "Human Review");
  assert.deepEqual(byId(parsed, "Done").clusterPath, ["Review"]);
  assert.equal(byId(parsed, "Done").shape, "circle");
  assert.deepEqual(parsed.nodes.map((node) => node.id), ["Start", "Capture", "Route", "Worker", "SignOff", "Done"]);
  const arrows = parsed.edges.filter((edge) => edge.style === "arrow").map((edge) => `${edge.from}->${edge.to}`);
  assert.deepEqual(arrows, ["Start->Capture", "Capture->Route", "Route->Worker", "SignOff->Done"]);
  const dashed = parsed.edges.filter((edge) => edge.style === "dash");
  assert.deepEqual(dashed.map((edge) => [edge.from, edge.to, edge.label, edge.layoutIgnore]), [
    ["Worker", "SignOff", "sign-off", true],
    ["SignOff", "Capture", "rework", true],
  ]);
  const positions = layoutFlowWithClusters(parsed);
  assert.equal(positions.size, parsed.nodes.length);
  for (const position of positions.values()) {
    assert.ok(Number.isFinite(position.x));
    assert.ok(Number.isFinite(position.z));
  }
});

test("nested subgraphs record the cluster path and a reversed inner direction", () => {
  const parsed = parseMermaidFlowchart(`flowchart TB
    subgraph outer[Outer]
      subgraph inner[Inner]
        direction RL
        A --> B
      end
      C[Outside inner]
    end
    A --> C
  `);
  assert.deepEqual(parsed.diagnostics, []);
  assert.equal(parsed.clusters.find((cluster) => cluster.id === "inner").parentId, "outer");
  assert.equal(parsed.clusters.find((cluster) => cluster.id === "inner").direction, "RL");
  assert.deepEqual(byId(parsed, "A").clusterPath, ["outer", "inner"]);
  assert.deepEqual(byId(parsed, "C").clusterPath, ["outer"]);
  const positions = layoutFlowWithClusters(parsed);
  assert.ok(positions.get("A").x > positions.get("B").x);
});

test("a subgraph direction replaces an earlier one and lays out RL", () => {
  const source = `flowchart TB
    subgraph lane
      direction LR
      direction RL
      A --> B
    end
  `;
  const parsed = parseMermaidFlowchart(source);
  assert.equal(parsed.clusters[0].direction, "RL");
  assert.deepEqual(messages(parsed, "warning"), ["direction replaces the previous direction of subgraph lane"]);
  const positions = layoutFlowWithClusters(parsed);
  assert.ok(positions.get("A").x > positions.get("B").x);
});

test("classDef, class, style, and ::: map fill and stroke", () => {
  const source = `flowchart LR
    classDef warn fill:#ff8800,stroke:#333333,stroke-width:2px
    classDef default fill:#112233
    A[Task]:::warn
    class B warn
    B[Other]
    style C fill:#00ff00,color:#ffffff,stroke:rgb(1, 2, 3)
    C[Third]
    D[Fourth]
  `;
  const parsed = parseMermaidFlowchart(source);
  assert.equal(byId(parsed, "A").fillColor, 0xff8800);
  assert.equal(byId(parsed, "A").strokeColor, 0x333333);
  assert.equal(byId(parsed, "B").fillColor, 0xff8800);
  assert.equal(byId(parsed, "C").fillColor, 0x00ff00);
  assert.equal(byId(parsed, "C").strokeColor, 0x010203);
  assert.equal(byId(parsed, "D").fillColor, 0x112233);
  assert.equal(byId(parsed, "D").strokeColor, undefined);
  const warnings = messages(parsed, "warning");
  assert.ok(warnings.includes("stroke-width is not supported and was ignored"));
  assert.ok(warnings.includes("color is not supported and was ignored"));
  const strokeWidth = parsed.diagnostics.find((diagnostic) => diagnostic.message.startsWith("stroke-width"));
  const line = source.split("\n").findIndex((entry) => entry.includes("stroke-width")) + 1;
  assert.equal(strokeWidth.line, line);
  assert.equal(strokeWidth.column, source.split("\n")[line - 1].indexOf("stroke-width") + 1);
  assert.equal(strokeWidth.severity, "warning");
  assert.deepEqual(parsed.nodes.map((node) => node.id), ["A", "B", "C", "D"]);
});

test("style colors accept short hex, rgb, hsl, and names", () => {
  const parsed = parseMermaidFlowchart(`flowchart LR
    A[A]
    style A fill:#f80,stroke:red
    B[B]
    style B fill:rgb(255, 128, 0),stroke:hsl(120, 100%, 50%)
  `);
  assert.deepEqual(parsed.diagnostics, []);
  assert.equal(byId(parsed, "A").fillColor, 0xff8800);
  assert.equal(byId(parsed, "A").strokeColor, 0xff0000);
  assert.equal(byId(parsed, "B").fillColor, 0xff8000);
  assert.equal(byId(parsed, "B").strokeColor, 0x00ff00);
});

test("every skipped or partial line returns line, column, message, and severity", () => {
  const unrecognized = parseMermaidFlowchart("flowchart LR\n   ???\nA --> B\n");
  const unknown = unrecognized.diagnostics.find((diagnostic) => diagnostic.message === "unrecognized statement");
  assert.equal(unknown.line, 2);
  assert.equal(unknown.column, 4);
  assert.equal(unknown.severity, "error");
  assert.deepEqual(unrecognized.nodes.map((node) => node.id), ["A", "B"]);

  const graph = parseMermaidFlowchart("graph LR\nA --> B\n");
  assert.equal(graph.direction, "TB");
  assert.deepEqual(messages(graph, "warning"), ["graph headers are not supported; the direction was ignored"]);

  const click = parseMermaidFlowchart("flowchart LR\nA --> B\nclick A \"https://example.com\"\n");
  assert.deepEqual(click.nodes.map((node) => node.id), ["A", "B"]);
  assert.ok(messages(click).includes("click callbacks are not supported and were ignored"));

  const linkStyle = parseMermaidFlowchart("flowchart LR\nlinkStyle 0 stroke:#f00\nA --> B\n");
  assert.deepEqual(linkStyle.nodes.map((node) => node.id), ["A", "B"]);
  assert.ok(messages(linkStyle).includes("linkStyle is not supported and was ignored"));

  const title = parseMermaidFlowchart("flowchart LR\naccTitle: Hello\nA --> B\n");
  assert.ok(messages(title).includes("accTitle is not supported and was ignored"));
  assert.deepEqual(title.nodes.map((node) => node.id), ["A", "B"]);

  const init = parseMermaidFlowchart("%%{init: {\"theme\":\"dark\"}}%%\nflowchart LR\nA --> B\n");
  assert.equal(init.diagnostics[0].message, "Mermaid init directives are not supported and were ignored");
  assert.equal(init.diagnostics[0].severity, "warning");
  assert.equal(init.diagnostics[0].line, 1);
  assert.equal(init.diagnostics[0].column, 1);

  const open = parseMermaidFlowchart("flowchart LR\nA[Hello\nB --> C\n");
  assert.deepEqual(open.nodes.map((node) => node.id), ["B", "C"]);
  assert.ok(messages(open, "error").includes("unclosed rectangle shape"));

  const missingEnd = parseMermaidFlowchart("flowchart TB\nsubgraph Box\nA[A]\n");
  assert.deepEqual(byId(missingEnd, "A").clusterPath, ["Box"]);
  assert.ok(messages(missingEnd, "warning").includes("subgraph Box has no matching end"));

  const strayEnd = parseMermaidFlowchart("flowchart LR\nend\nA --> B\n");
  assert.ok(messages(strayEnd, "error").includes("end does not close a subgraph"));

  const outside = parseMermaidFlowchart("flowchart LR\ndirection TB\nA --> B\n");
  assert.equal(outside.direction, "LR");
  assert.ok(messages(outside, "warning").includes("direction outside a subgraph is ignored"));

  const badColor = parseMermaidFlowchart("flowchart LR\nA[A]\nstyle A fill:not-a-color\n");
  assert.equal(byId(badColor, "A").fillColor, undefined);
  assert.ok(messages(badColor, "warning").some((message) => message.includes("could not be read")));

  const missingClass = parseMermaidFlowchart("flowchart LR\nA:::missing\n");
  assert.equal(byId(missingClass, "A").fillColor, undefined);
  assert.ok(messages(missingClass, "warning").includes("class missing is not defined and was not applied to A"));

  const missingNode = parseMermaidFlowchart("flowchart LR\nstyle Missing fill:#ff0000\nA --> B\n");
  assert.deepEqual(missingNode.nodes.map((node) => node.id), ["A", "B"]);
  assert.ok(messages(missingNode, "warning").includes("style names unknown node Missing and was ignored"));

  const unknownClassNode = parseMermaidFlowchart("flowchart LR\nclassDef warn fill:#ff0000\nclass Ghost warn\nA --> B\n");
  assert.ok(messages(unknownClassNode, "warning").includes("class names unknown node Ghost and was ignored"));
  assert.deepEqual(unknownClassNode.nodes.map((node) => node.id), ["A", "B"]);

  const html = parseMermaidFlowchart("flowchart LR\nA[\"<b>Hi</b>\"]\n");
  assert.equal(byId(html, "A").label, "<b>Hi</b>");
  assert.ok(messages(html, "warning").includes("HTML in the label is kept as plain text"));

  const markdown = parseMermaidFlowchart("flowchart LR\nA[\"`**bold**`\"]\n");
  assert.ok(messages(markdown, "warning").includes("Markdown label formatting is kept as plain text"));

  const operator = parseMermaidFlowchart("flowchart LR\nA ==> B\nC --> D\n");
  assert.deepEqual(operator.nodes.map((node) => node.id).sort(), ["A", "C", "D"]);
  assert.ok(messages(operator, "error").includes("edge operator is not supported and was ignored"));
  assert.equal(operator.edges.length, 1);

  const dangling = parseMermaidFlowchart("flowchart LR\nA -->\nB --> C\n");
  assert.ok(messages(dangling, "warning").includes("edge is missing a target"));
  assert.deepEqual(dangling.edges.map((edge) => `${edge.from}->${edge.to}`), ["B->C"]);

  const header = parseMermaidFlowchart("A --> B\n");
  assert.equal(header.direction, "TB");
  assert.ok(messages(header, "warning").includes("expected a flowchart header"));

  const bare = parseMermaidFlowchart("flowchart\nA --> B\n");
  assert.equal(bare.direction, "TB");
  assert.ok(messages(bare, "warning").includes("flowchart header has no direction; using TB"));

  for (const diagnostic of unrecognized.diagnostics) {
    assert.equal(typeof diagnostic.line, "number");
    assert.equal(typeof diagnostic.column, "number");
    assert.equal(typeof diagnostic.message, "string");
    assert.ok(diagnostic.severity === "warning" || diagnostic.severity === "error");
  }
});

test("unsupported diagram text is not turned into nodes", () => {
  assert.throws(() => parseMermaidFlowchart("sequenceDiagram\nAlice->>Bob: Hello\n"), (error) => {
    assert.match(error.message, /No nodes parsed/);
    assert.ok(error.diagnostics.some((diagnostic) => diagnostic.message.includes("sequenceDiagram")));
    assert.equal(error.diagnostics.some((diagnostic) => diagnostic.message.includes("Alice")), false);
    return true;
  });

  const parsed = parseMermaidFlowchart("flowchart LR\nA --> B\nsequenceDiagram\nC --> D\n");
  assert.deepEqual(parsed.nodes.map((node) => node.id), ["A", "B"]);
  assert.equal(parsed.edges.length, 1);
  assert.ok(messages(parsed, "error").some((message) => message.includes("sequenceDiagram")));

  const keywords = parseMermaidFlowchart("flowchart LR\nsubgraph\nclassDef blue fill:#0000ff\nA[Ok]\n");
  assert.deepEqual(keywords.nodes.map((node) => node.id), ["A"]);
  assert.ok(messages(keywords, "error").includes("subgraph is missing an id"));
  assert.equal(byId(keywords, "A").fillColor, undefined);
});

test("semicolon-separated statements and a node named like a shape still import", () => {
  const parsed = parseMermaidFlowchart("flowchart LR\nA-->B; C-->D\npie[Slice]\n");
  assert.deepEqual(parsed.diagnostics, []);
  assert.deepEqual(parsed.edges.map((edge) => `${edge.from}->${edge.to}`), ["A->B", "C->D"]);
  assert.equal(byId(parsed, "pie").label, "Slice");
});

test("clustered layout keeps a top-to-bottom chain of subgraphs ordered on z", () => {
  const parsed = parseMermaidFlowchart(`flowchart TB
    subgraph top[Top]
      A --> B
    end
    subgraph bottom[Bottom]
      C --> D
    end
    B --> C
  `);
  assert.deepEqual(parsed.diagnostics, []);
  const positions = layoutFlowWithClusters(parsed);
  const top = (positions.get("A").z + positions.get("B").z) / 2;
  const bottom = (positions.get("C").z + positions.get("D").z) / 2;
  assert.ok(top < bottom);
});

test("a flowchart with no nodes throws and still carries diagnostics", () => {
  assert.throws(() => parseMermaidFlowchart("%% only a comment\n"), (error) => {
    assert.ok(Array.isArray(error.diagnostics));
    assert.ok(error.diagnostics.some((diagnostic) => diagnostic.message === "no flowchart nodes were found"));
    assert.ok(error.diagnostics.every((diagnostic) => diagnostic.line >= 1 && diagnostic.column >= 1));
    return true;
  });
});

test("remaining partial and skipped statements each produce a diagnostic", () => {
  const parsed = parseMermaidFlowchart(`flowchart LR extra
    flowchart TB
    A[/open
    A::: 
    A -->|yes
    subgraph A --> B
    end extra
    direction sideways
    direction LR extra
    classDef
    classDef empty
    classDef empty fill:#fff
    class
    style
    A & 
    A --> B leftover
    accDescr: details
  `);
  const found = messages(parsed);
  for (const message of [
    "extra text after the flowchart header was ignored",
    "additional flowchart header was ignored",
    "unclosed slanted shape",
    "incomplete class shorthand",
    "edge label is missing its closing |",
    "subgraph statement could not be read",
    "extra text after end was ignored",
    "direction statement could not be read",
    "extra text after direction was ignored",
    "classDef statement could not be read",
    "classDef empty has no styles",
    "classDef empty replaces an earlier definition",
    "class statement could not be read",
    "style statement could not be read",
    "& is missing a node",
    "accDescr is not supported and was ignored",
  ]) {
    assert.ok(found.includes(message), message);
  }
  assert.ok(found.some((message) => message.startsWith("unexpected text")));
  const openDiamond = parseMermaidFlowchart("flowchart LR\nA{Hello\nB-->C\n");
  assert.ok(messages(openDiamond, "error").includes("unclosed diamond shape"));
});
