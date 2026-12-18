import test from "node:test";
import assert from "node:assert/strict";
import { inspectGraph, createGraphHistory } from "@rb/lattice/graph";
import { Object3D, PerspectiveCamera, Mesh, PlaneGeometry } from "three";

const graph = {nodes:["a","b","c"].map(id=>({id})), edges:[{from:"a",to:"b"}]};
test("graph and ray diagnostics distinguish source from rendered nodes",()=>{
  const mesh = new Object3D();
  mesh.userData.graphHit={kind:"node",id:"a"};
  mesh.position.z=1;
  const report = inspectGraph(graph,{
    scene:{nodeHitTargets:[mesh]},camera:new PerspectiveCamera(),
    hits:[{object:mesh,distance:2}],
    rectangles:graph.nodes.map(({id},i)=>({id,x:[0,10,1][i],y:0,width:2,height:2}))
  });
  assert.deepEqual(report.behind,["a"]);
  assert.deepEqual(report.isolated,["c"]);
  assert.deepEqual(report.missing,["b","c"]);
  assert.deepEqual(report.overlaps,[["a","c"]]);
  assert.deepEqual(report.crossings,[{edge:0,id:"c"}]);
  assert.equal(report.preferred.id,"a");
});
test("automatic projection checks drawn cards in camera coordinates",()=>{
  const nodeHitTargets = graph.nodes.map(({id},i)=>{
    const mesh = new Mesh(new PlaneGeometry(2,1));
    mesh.userData.graphHit = {kind:"node",id};
    mesh.position.set([0,1,50][i],0,-6);
    return mesh;
  });
  const result = inspectGraph(graph,{scene:{nodeHitTargets},camera:new PerspectiveCamera()});
  assert.deepEqual(result.overlaps,[["a","b"]]);
  assert.deepEqual(result.offscreen,["c"]);
  assert.equal(result.projected.length,2);
  for (const mesh of nodeHitTargets) {
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
});

test("parallel edge changes survive preview and bounded history",()=>{
  const h=createGraphHistory(graph,{limit:1});
  const duplicate=h.preview(0,draft=>draft.edges.push({...draft.edges[0]}));
  assert.deepEqual(duplicate.diff.addedEdges,graph.edges);
  h.commit(duplicate);
  const remove=h.preview(1,draft=>draft.edges.pop());
  assert.deepEqual(remove.diff.removedEdges,graph.edges);
  h.commit(remove);
  assert.equal(h.undo(2).graph.edges.length,2);
  assert.throws(()=>h.undo(3),/exhausted/);
});

test("atomic preview, rejection, isolation, undo, redo, branch",()=>{
  const h=createGraphHistory(graph);
  const candidate=h.preview(0,g=>g.nodes.forEach(n=>n.x=3));
  assert.deepEqual(candidate.diff.modified,["a","b","c"]);
  assert.deepEqual(h.snapshot().graph,graph);
  h.commit(candidate);
  candidate.graph.nodes[0].x=5;
  assert.throws(()=>h.commit(candidate),/stale/);
  assert.throws(()=>h.preview(1,g=>g.nodes.shift()),/dangling/);
  assert.throws(()=>h.preview(1,g=>g.nodes[0].x=NaN),/plain graph/);
  assert.deepEqual(h.undo(1).graph,graph);
  assert.equal(h.redo(2).graph.nodes[0].x,3);
  h.undo(3);
  h.commit(h.preview(4,g=>g.nodes.pop()));
  assert.throws(()=>h.redo(5),/exhausted/);
});
