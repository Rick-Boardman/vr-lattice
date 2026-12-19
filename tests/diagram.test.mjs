// SPDX-License-Identifier: Apache-2.0
import test from "node:test";
import assert from "node:assert/strict";
import {layoutDiagram,cardLines} from "../src/graph/diagram.js";

test("wrap labels on words while bounding unbroken identifiers",()=>{
  assert.deepEqual(cardLines("Planning Cutover Program"),["Planning Cutover","Program"]);
  assert.ok(cardLines("x".repeat(65)).every(line=>line.length<=20));
});

test("diagram routes parallel edges and cycles without touching documents",()=>{
  const nodes=[{id:"__proto__"},{id:2}];
  const link={from:"__proto__",to:"2",label:"check"};
  const result=layoutDiagram({nodes,edges:[link,link,{from:2,to:2}]});
  assert.equal(result.edges.length,3);
  assert.ok(result.edges.every(e=>e.points.length>=2));
  assert.notDeepEqual(result.edges[0].points,result.edges[1].points);
  assert.equal(nodes[0].x,undefined);
  assert.throws(()=>layoutDiagram({nodes,edges:[{from:1,to:2}]}),/endpoint/);
  assert.ok(layoutDiagram({nodes:[],edges:[]}).width>0);
});
