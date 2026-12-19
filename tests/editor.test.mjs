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
});

test("port identity, binding and graph positions survive legacy data", () => {
  const ports=[{key:"order_id"},{key:"order_id_2"}];
  const key=editor.sanitizePortKey(" Order ID! ");
  assert.equal(editor.ensureUniquePortKey(ports,key),"order_id_3");
  assert.equal(editor.ensureUniquePortKey(ports,key,0),key);
  assert.equal(editor.isMultilinePortEditor({type:" FILE_REF "}),true);
  assert.equal(editor.isInputPortBound({edges:[{toId:"a",toPort:key,fromPort:"id"}]},"a",key),true);
  assert.equal(editor.getEdgeInspectorTitle({fromId:"b",fromPort:"id",toId:"a",toPort:key}),"b.id -> a.order_id");
  assert.deepEqual(editor.resolveNodePosition({positionX:0,x:5}),{x:0,z:0});
  assert.deepEqual(editor.resolveNodePosition({position:{x:1,y:2}}),{x:1,z:-2});
  assert.deepEqual(editor.resolveNodePosition({laneColumn:2,laneRow:1}),{x:5,z:4.5});
});

test("graph toolbar preserves palette overrides, spacing and scroll", async () => {
  const board=await import("../src/graph/business-board.js");
  const palette={bgColor:123};
  assert.equal(board.createIconSlot("icon","edit",palette).bgColor,123);
  assert.equal(board.createTextSlot("Save","save",palette,{bgColor:0}).bgColor,0);
  assert.equal(board.createSpacerSlot().slotWidthPx,10);
  assert.equal(board.getPanelActionButtonWidthPx("Long label"),72);
  assert.equal(board.preserveManualScrollMode({hud:{ui:{windows:{a:{scrollMode:"manual"}}}}},"a"),"manual");
});
