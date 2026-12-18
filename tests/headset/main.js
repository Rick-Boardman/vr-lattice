import * as THREE from "three";
import { createDiagnostics, renderHudFrame, runScenario, startAnimationLoop } from "@rb/halo";
import { wireSceneSelection } from "@rb/halo/src/navigation/scene-selection.js";
import { createCardGraphScene, createGraphSceneContext, inspectGraph } from "@rb/lattice";

const eye = new THREE.Vector3(0, 1.6, 0);
const ctx = createGraphSceneContext({
  THREE,
  canvas: document.getElementById("c"),
  // IWER presents both eyes on the same SwiftShader canvas. Avoid a multisample
  // resolve back into that framebuffer during session transitions.
  renderer: { antialias: false },
  scene: { background: 0x08131d, fog: false },
  rig: { desktopStartPos: eye.clone(), vrStartPos: eye.clone() },
  hud: {
    theme: "dark",
    uiPreset: "minimal",
    visibleWindowKeys: ["xr"],
    applyStandardLayout: false,
    hideDemoWindows: false,
    ensureHelpWindow: false,
    ensureSelectionWindow: false,
    reserveSystemHotbarSlots: false,
  },
});
const { hudSystem, camera, renderer } = ctx;
const cards = createCardGraphScene({
  THREE,
  parent: ctx.scene,
  camera,
  graph: {
    nodes: [
      { id: "left", label: "Left" },
      { id: "right", label: "Right" },
      { id: "up", label: "Up" },
    ],
    edges: [
      { id: "lr", from: "left", to: "right", fromId: "left", toId: "right" },
      { id: "lu", from: "left", to: "up", fromId: "left", toId: "up" },
    ],
  },
  positions: new Map([
    ["left", new THREE.Vector3(-6, 0, 0)],
    ["right", new THREE.Vector3(6, 0, 0)],
    ["up", new THREE.Vector3(0, 5, 0)],
  ]),
  style: { flatPlane: "xy" },
  sphere: { center: eye.clone(), radius: 8, forward: new THREE.Vector3(0, 0, -1), up: new THREE.Vector3(0, 1, 0) },
});
cards.setLayoutMode("sphere");

const raycaster = new THREE.Raycaster();
let lastHits = [];
function pickHitFromRay(origin, direction) {
  raycaster.set(origin, direction);
  const hits = raycaster.intersectObjects(cards.nodeHitTargets, false);
  const hit = hits[0];
  if (!hit) return null;
  lastHits = hits;
  return { id: hit.object.userData.id, distance: hit.distance, point: hit.point };
}
let selectedId = null;
const selection = wireSceneSelection({
  THREE, renderer, camera, hudSystem,
  controllerRays: [ctx.controllers?.ray0, ctx.controllers?.ray1].filter(Boolean),
  getWorldControlsEnabled: ctx.getWorldControlsEnabled,
  pickFromClientPoint: () => null,
  pickHitFromRay,
  onSelect: (id) => { selectedId = id; },
});
const diagnostics = createDiagnostics({capacity:30, gl:renderer.getContext()});
diagnostics.provide("graph", () => inspectGraph(cards.graph, {scene:cards, camera, hits:lastHits}));
diagnostics.provide("selected", () => selectedId);
startAnimationLoop({
  diagnostics,
  renderer, THREE, maxDelta: 0.05,
  onFrame: ({ dt }) => {
    cards.update();
    selection.updateVrHover();
    renderHudFrame({ ...ctx, dt, diagnostics });
  },
});
globalThis.__latticeHeadset = {
  verifySelection(id) {
    return runScenario([{assert:"recorded"}, {assert:"picked", args:id}], {
      inspect:diagnostics.snapshot,
      checks:{
        recorded: s => s.frames.some(f => f.xr && f.world?.calls > 0 && f.cpu.hud >= 0),
        picked: ({providers:{graph,selected}}, expected) => selected === expected &&
          graph.preferred?.id === expected && !graph.missing.length && !graph.dangling.length
      }
    });
  },
  ctx, cards, scene: ctx.scene, renderer, camera, hudSystem,
  getSelectedId: () => selectedId,
  focus(id) {
    const distance = hudSystem.getXrFocusDistance();
    cards.setNodeFocus(id, { distance, scale: 0.45 });
    return distance;
  },
};
