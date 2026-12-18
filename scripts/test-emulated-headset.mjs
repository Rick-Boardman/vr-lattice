// Emulated headset (IWER): a card sphere's Enter VR opens an immersive-vr session, the cards keep
// their desktop order without overlapping, and a controller ray selects a world card through the
// ordinary scene pick. Not a physical headset.
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { installEmulatedHeadset, enterVr, exitVr, aimController, pullTrigger, clearShot } from "@rb/halo/testing/emulated-headset.mjs";
import { frames } from "@rb/halo/testing/hud-pointing.mjs";
import { cardOverlaps, orientationAgreement, viewerCardBoxes } from "../testing/sphere-view.mjs";
import { serve } from "./serve.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const runtime = "globalThis.__latticeHeadset";
const { server, origin } = await serve(root);
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await installEmulatedHeadset(context, { from: root });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
page.on("console", (message) => {
  if ((message.type() === "error" || message.type() === "warning") && !/GL Driver Message/.test(message.text())) {
    errors.push(`${message.type()}: ${message.text()}`);
  }
});
try {
  await page.goto(`${origin}/tests/headset/`);
  await page.waitForFunction(() => globalThis.__latticeHeadset?.hudSystem, null, { timeout: 30000 });
  await frames(page, 8);
  const flat = await page.evaluate(() => {
    const { scene, camera } = globalThis.__latticeHeadset;
    const THREE = camera.position.constructor;
    camera.updateWorldMatrix(true, false);
    const byId = new Map();
    scene.traverse((object) => {
      if (!object.isMesh || !object.visible || object.userData?.id == null) return;
      const projected = object.getWorldPosition(new THREE()).project(camera);
      const id = String(object.userData.id);
      if (!byId.has(id)) byId.set(id, { id, x: (projected.x + 1) * innerWidth / 2, y: (1 - projected.y) * innerHeight / 2 });
    });
    return [...byId.values()];
  });
  assert.deepEqual(flat.map((point) => point.id).sort(), ["left", "right", "up"]);

  await enterVr(page, runtime);
  const presenting = await page.evaluate(() => {
    const { renderer, hudSystem } = globalThis.__latticeHeadset;
    return { three: renderer.xr.isPresenting, hud: hudSystem.hud.xr.presenting };
  });
  assert.equal(presenting.three && presenting.hud, true, JSON.stringify(presenting));
  await frames(page, 6);

  const boxes = await viewerCardBoxes(page, runtime);
  assert.deepEqual(Object.keys(boxes).sort(), ["left", "right", "up"], JSON.stringify(boxes));
  const overlaps = cardOverlaps(boxes);
  assert.deepEqual(overlaps, [], overlaps.join(", "));
  const order = orientationAgreement(flat, boxes);
  assert.equal(order.leftRight.flipped, 0, JSON.stringify(order));
  assert.equal(order.upDown.flipped, 0, JSON.stringify(order));
  assert.ok(order.leftRight.kept >= 1 && order.upDown.kept >= 1, JSON.stringify(order));

  const distance = await page.evaluate(() => globalThis.__latticeHeadset.focus("right"));
  assert.ok(distance > 0 && distance < 4.4, `focus distance ${distance}`);
  await frames(page, 4);
  const point = await page.evaluate(async () => {
    const THREE = await import("three");
    const mesh = globalThis.__latticeHeadset.cards.getNodeMeshById("right");
    const world = mesh.getWorldPosition(new THREE.Vector3());
    return { x: world.x, y: world.y, z: world.z };
  });
  const shot = await clearShot(page, runtime, [{ id: "right", world: [point.x, point.y, point.z] }]);
  assert.equal(shot?.id, "right", JSON.stringify(shot));
  await aimController(page, runtime, point, { from: { x: 0.2, y: 1.4, z: 0.2 } });
  await pullTrigger(page);
  await frames(page, 4);
  assert.equal(await page.evaluate(() => globalThis.__latticeHeadset.getSelectedId()), "right");
  const report = await page.evaluate(() => globalThis.__latticeHeadset.verifySelection("right"));
  assert.equal(report.steps, 2);

  await exitVr(page, runtime);
  const after = await page.evaluate(() => globalThis.__latticeHeadset.renderer.xr.isPresenting);
  assert.equal(after, false);
  assert.deepEqual(errors, [], errors.join("\n"));
  console.log("PASS emulated headset: session, card order, no overlap, controller selects the world card");
} finally {
  await browser.close();
  server.close();
}
