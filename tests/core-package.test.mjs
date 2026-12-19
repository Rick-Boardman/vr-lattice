// SPDX-License-Identifier: Apache-2.0
import test from "node:test";
import assert from "node:assert/strict";
import * as core from "@rb/lattice/core";

const graph = {
  nodes: ["a", "b", "c", "d", "e"].map(id => ({id, type:"topic", displayName:id})),
  edges: [["a","b"],["a","b"],["b","c"],["c","a"],["d","b"],["a","a"]]
    .map(([fromId,toId]) => ({fromId,toId,type:"link"}))
};

test("directed and undirected routes retain original parallel edge indices", () => {
  assert.deepEqual(core.findGraphPath(graph,"a","d"), {nodeIds:["a","b","d"],edgeIndices:[0,4]});
  const directed = {directed:true};
  assert.equal(core.findGraphPath(graph,"a","d",directed), null);
  assert.deepEqual(core.findGraphPath(graph,"a","c",directed), {nodeIds:["a","b","c"],edgeIndices:[0,2]});
  assert.deepEqual(core.findGraphPath(graph,"a","a"), {nodeIds:["a"],edgeIndices:[]});
  assert.equal(core.findGraphPath(graph,"a","e"), null);
  assert.throws(() => core.findGraphPath(graph,"a","unknown"), RangeError);
  assert.throws(() => core.graphTopology({nodes:[{id:"x"},{id:"x"}],edges:[]}), /duplicate/);
});

test("normalization, topology, validation and history share relationship semantics", () => {
  assert.equal(core.validateGraphJsonDocument(graph).ok,true);
  assert.equal(core.validateGraphJsonDocument({nodes:{},edges:1}).ok,false);
  const canonical = core.toCanonicalGraph(graph);
  assert.deepEqual(core.graphTopology(canonical), core.graphTopology(graph));
  const broken = {...graph,edges:[...graph.edges,{fromId:"e",toId:"missing",type:"link"}]};
  assert.deepEqual(core.graphTopology(broken), {components:[["a","b","c","d"],["e"]],isolated:["e"],dangling:[6]});
  assert.equal(core.validateGraphJsonDocument(broken).ok,false);
  assert.throws(() => core.createGraphHistory(broken), /dangling/);
  assert.equal(core.deriveAdjacency(graph).neighborsById.get("a").get("b").outCount,2);
  const history = core.createGraphHistory(graph);
  const change = history.preview(0, draft => draft.edges.pop());
  assert.equal(change.diff.removedEdges.length,1);
  assert.equal(history.commit(change).revision,1);
  assert.deepEqual(history.undo(1).graph,graph);
});

test("existing graph entry points forward to the core implementations", async () => {
  const visual = await import("@rb/lattice/graph");
  for (const key of ["toCanonicalGraph","deriveAdjacency","deriveGraphStats","getTopConnections",
    "mapCountsToObject","createGraphHistory","compareGraphs"]) assert.equal(visual[key],core[key],key);
  const io = await import("../src/graph/json-io.js");
  assert.equal(io.validateGraphJsonDocument,core.validateGraphJsonDocument);
});
