import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";

// A canvas that draws nothing and measures every character 10px wide: enough to lay rows out outside a browser.
const ctx = new Proxy({}, {
  get: (t, k) => (k in t ? t[k] : k === "measureText" ? text => ({ width: String(text).length * 10, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 })
    : k === "createLinearGradient" || k === "createRadialGradient" ? () => ({ addColorStop() {} }) : () => {}),
  set: (t, k, v) => { t[k] = v; return true; },
});

async function board(t, items) {
  const had = "document" in globalThis, saved = globalThis.document;
  globalThis.document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => ctx }) };
  t.after(() => { if (had) globalThis.document = saved; else delete globalThis.document; });
  const { createCardGraphScene } = await import("../src/graph/card-graph-scene.js");
  const held = new Map(Object.entries(items));
  const controller = createCardGraphScene({
    THREE, parent: new THREE.Scene(),
    graph: { nodes: [{ id: "review", title: "Review" }, { id: "done", title: "Done" }], edges: [] },
    positions: new Map([["review", new THREE.Vector3(-6, 0, 0)], ["done", new THREE.Vector3(6, 0, 0)]]),
    style: { cardCanvasWidth: 2048, cardCanvasHeight: 1024, cardHeaderHeightPx: 128, cardBodyFontSizePx: 72 },
    // Notes are measured with troika's glyph layout, which needs a browser; the browser checks cover rows replacing them.
    getNodeItems: node => held.get(node.id) ?? null,
  });
  return { controller, held };
}

const tickets = count => Array.from({ length: count }, (_, i) => ({ id: `t-${i + 1}`, label: `T-${i + 1}`, text: `Ticket ${i + 1}`, detail: "agent 3m", color: 0xe2bd57 }));
const hitAt = (view, slot) => ({ x: 0.5, y: 1 - (slot.top + slot.height / 2) / view.canvasHeight });

test("a card with rows shows each one on a line of its own, each one a hit target", async (t) => {
  const { controller } = await board(t, { review: tickets(2) });
  const view = controller.getNodeItemsView("review");
  assert.deepEqual(view, { total: 2, offset: 0, visible: 2, more: false });
  const card = controller.getNodeMeshById("review").parent.parent;
  const texts = [];
  card.traverse(object => { if (object.visible && typeof object.text === "string" && object.text) texts.push(object.text); });
  assert.ok(texts.includes("T-1") && texts.includes("Ticket 1") && texts.includes("agent 3m"), texts.join("|"));
  assert.equal(controller.getNodeItemsView("done"), null, "a card without rows has none");

  // Row hits are the panel's UV coordinates: the first row sits under the header.
  const rows = [];
  for (let y = 0.84; y > 0; y -= 0.01) {
    const hit = controller.getNodeItemAt("review", { x: 0.5, y });
    if (hit && rows.at(-1) !== hit.id) rows.push(hit.id);
  }
  assert.deepEqual(rows, ["t-1", "t-2"]);
  assert.equal(controller.getNodeItemAt("review", { x: 0.5, y: 0.97 }), null, "the header is not a row");
});

test("rows that do not fit say how many more there are, scroll, and reveal one by its id", async (t) => {
  const { controller } = await board(t, { review: tickets(20) });
  const first = controller.getNodeItemsView("review");
  assert.equal(first.more, true);
  assert.ok(first.visible >= 4 && first.visible < 20, `visible ${first.visible}`);
  const card = controller.getNodeMeshById("review").parent.parent;
  const more = () => { let text = ""; card.traverse(o => { if (o.visible && /more|above/.test(o.text ?? "")) text = o.text; }); return text; };
  assert.equal(more(), `+${20 - first.visible} more · scroll`);
  // The "+N more" line is a hit of its own, so a host can scroll on it.
  let moreHit = null;
  for (let y = 0.84; y > 0 && !moreHit; y -= 0.005) {
    const hit = controller.getNodeItemAt("review", { x: 0.5, y });
    if (hit?.more) moreHit = hit;
  }
  assert.deepEqual(moreHit, { more: true });

  assert.equal(controller.scrollNodeItems("review", -1), false, "already at the top");
  assert.equal(controller.scrollNodeItems("review", 3), true);
  assert.equal(controller.getNodeItemsView("review").offset, 3);
  assert.equal(more(), `3 above · +${20 - first.visible - 3} more · scroll`);
  assert.equal(controller.scrollNodeItems("review", 100), true);
  assert.equal(controller.getNodeItemsView("review").offset, 20 - first.visible, "stops at the last row");

  assert.equal(controller.revealNodeItem("review", "t-2"), true);
  const shown = controller.getNodeItemsView("review");
  assert.ok(shown.offset <= 1 && shown.offset + shown.visible > 1, `t-2 shows at offset ${shown.offset}`);
  assert.equal(controller.revealNodeItem("review", "t-99"), false);
});

test("rows follow the host: a redraw picks up new rows and a highlighted one", async (t) => {
  const { controller, held } = await board(t, { review: tickets(1) });
  held.set("done", [{ id: "t-1", label: "T-1", text: "Ticket 1", highlight: true }]);
  held.delete("review");
  controller.syncNode("review");
  controller.syncNode("done");
  assert.equal(controller.getNodeItemsView("review"), null);
  assert.equal(controller.getNodeItemsView("done").total, 1);
  controller.dispose();
});
