import assert from "node:assert/strict";
import test from "node:test";
import { bindHudXrSceneRay } from "../src/graph/xr-scene-ray.js";

test("bindHudXrSceneRay reports a nearer scene hit and clears it", () => {
  let testFn = undefined;
  const hudSystem = {
    setXrSceneRayTest(next) { testFn = next; },
  };
  const release = bindHudXrSceneRay(hudSystem, (origin, direction) => {
    assert.equal(origin, "o");
    assert.equal(direction, "d");
    return { id: "card", distance: 1.25 };
  });
  assert.equal(testFn("o", "d"), 1.25);
  bindHudXrSceneRay(hudSystem, () => null);
  assert.equal(testFn("o", "d"), null);
  bindHudXrSceneRay(hudSystem, () => ({ distance: Number.NaN }));
  assert.equal(testFn("o", "d"), null);
  release();
  assert.equal(testFn, null);
});

test("bindHudXrSceneRay does nothing on a Halo build without the headset depth hook", () => {
  assert.equal(typeof bindHudXrSceneRay({}, () => ({ distance: 1 })), "function");
  assert.doesNotThrow(() => bindHudXrSceneRay({}, () => ({ distance: 1 }))());
  assert.throws(() => bindHudXrSceneRay({ setXrSceneRayTest() {} }, null), /pickHitFromRay/);
});
