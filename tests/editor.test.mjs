import test from "node:test";
import assert from "node:assert/strict";
import * as editor from "@rb/lattice/editor";
import * as standalone from "../src/graph/editor/index.js";

test("projected edges respect hidden points, shared projection buffers and ties", () => {
  assert.deepEqual(editor, standalone);
  const line = {userData:{graphHit:{kind:"edge"}}, geometry:{attributes:{position:{
    count:3, getX:i=>i*10, getY:()=>0, getZ:()=>0
  }}}};
  const dot = {userData:{graphHit:{kind:"edge"}}, getWorldPosition:()=>({x:4,y:0})};
  const pick = options => editor.pickClosestEdgeGraphHitByClientPoint({
    edgeTargets:[line,dot], clientX:4, clientY:2, maxDistancePx:2,
    projectLocalPointToClient:(_,p)=>p, projectWorldPointToClient:p=>p, ...options
  });
  assert.equal(pick({}),line.userData.graphHit);
  assert.equal(pick({projectLocalPointToClient:(_,p)=>p.x===10?null:p}),dot.userData.graphHit);
  assert.equal(pick({projectWorldPointToClient:null,clientY:3}),null);
  assert.equal(pick({clientX:NaN}),null);
  assert.equal(editor.getClientDistanceToSegment({clientX:3,clientY:4,ax:0,ay:0,bx:0,by:0}),5);
});

test("inspector visibility respects selection and explicit toggles", () => {
  assert.equal(editor.hasInspectorSelection(" "),false);
  assert.equal(editor.hasInspectorSelection(null,{}),true);
  assert.equal(editor.hasInspectorSelection(null,null,0),true);
  assert.equal(editor.isEditorPanelVisible("true"),false);
  assert.equal(editor.isConnectorInspectorVisible(true," "),false);
  assert.equal(editor.isConnectorInspectorVisible(true,"port"),true);
});

test("structured fields round trip and preserve partial edits", () => {
  const v = {items:[1,false]};
  assert.deepEqual(editor.parseStructuredValue(editor.stringifyStructuredValue(v)),v);
  assert.equal(editor.parseStructuredValue("  ",v),v);
  assert.equal(editor.parseStructuredValue("{oops}"),"{oops}");
  assert.equal(editor.parseStructuredValue("1e3"),"1e3");
  assert.equal(editor.createStructuredEditorOptions({showLineNumbers:false}).showLineNumbers,false);
})
