// SPDX-License-Identifier: Apache-2.0

/**
 * Tell a Halo 0.3.18 HUD to leave a controller ray to the scene when the scene is nearer.
 * `pickHitFromRay` is the same function a host passes to `wireSceneSelection`:
 * `(origin, direction) => { distance } | null`.
 * Halo before 0.3.18 has no `setXrSceneRayTest`; the call does nothing and the returned
 * release is a no-op, so a host can call this on every supported Halo pin.
 * @param {object | null | undefined} hudSystem Shared HUD system.
 * @param {(origin: object, direction: object) => { distance?: number } | null | undefined} pickHitFromRay Nearest scene hit along a world ray.
 * @returns {() => void} Clears the test. Call it when the scene is torn down.
 */
export function bindHudXrSceneRay(hudSystem, pickHitFromRay) {
  if (typeof hudSystem?.setXrSceneRayTest !== "function") return () => {};
  if (typeof pickHitFromRay !== "function") {
    throw new Error("bindHudXrSceneRay: pickHitFromRay is required");
  }
  hudSystem.setXrSceneRayTest((origin, direction) => {
    const distance = Number(pickHitFromRay(origin, direction)?.distance);
    return Number.isFinite(distance) && distance >= 0 ? distance : null;
  });
  return () => {
    try { hudSystem.setXrSceneRayTest(null); }
    catch { /* the HUD may already be disposed */ }
  };
}
