import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const {
  readingOrder,
  beginCursor,
  moveCursor,
  activationDecision,
  retainCursor,
} = require("../PanelNav.js");

let order = 0;

function control(id, x, y, extra) {
  const fields = extra || {};
  order += 1;
  return {
    id,
    x,
    y,
    width: fields.width === undefined ? 70 : fields.width,
    height: fields.height === undefined ? 28 : fields.height,
    visible: fields.visible !== false,
    enabled: fields.enabled !== false,
    kind: fields.kind || "button",
    order: fields.order === undefined ? order : fields.order,
  };
}

function ids(controls) {
  return readingOrder(controls).map((item) => item.id);
}

function panelFixture() {
  order = 0;
  return [
    control("border-toggle", 0, 0),
    control("cycle", 76, 0),
    control("reload", 152, 0, { width: 110 }),
    control("driver-start", 0, 36),
    control("driver-stop", 76, 36),
    control("driver-calibrate", 152, 36),
    control("driver-autostart", 0, 70, { width: 210 }),
    control("driver-recoil", 216, 70, { visible: false }),
    control("aspect-16x9", 0, 106),
    control("aspect-4x3", 76, 106),
    control("preset:evening", 0, 142),
    control("preset:thin", 76, 142),
    control("profile:default", 0, 178),
    control("profile:home", 76, 178),
    control("auto", 0, 214),
    control("outer", 76, 214),
    control("width-primary", 0, 250, { width: 320, kind: "stepper" }),
    control("width-outer", 0, 286, { width: 320, kind: "stepper" }),
    control("mode-off", 0, 322, { width: 48 }),
    control("mode-1p", 54, 322, { width: 90 }),
    control("mode-2p", 150, 322, { width: 120 }),
  ];
}

test("initial focus is the first visible control in reading order", () => {
  const controls = panelFixture();
  controls.push(control("later", 0, 400));
  controls.unshift(control("hidden-first", 0, 0, { visible: false, order: -1 }));
  controls.unshift(control("disabled-first", 0, 0, { enabled: false, order: -2 }));
  controls.unshift(control("zero", 0, 0, { width: 0, height: 28, order: -3 }));
  assert.equal(beginCursor(controls).id, "border-toggle");
  assert.equal(beginCursor(controls).activate, false);
  assert.equal(beginCursor(controls).cursorActive, true);
  assert.deepEqual(ids(controls).slice(0, 4), [
    "border-toggle",
    "cycle",
    "reload",
    "driver-start",
  ]);
});

test("initial focus is empty when nothing is navigable", () => {
  const decision = beginCursor([
    control("gone", 0, 0, { visible: false }),
    { id: "", x: 0, y: 0, width: 10, height: 10, visible: true },
    null,
  ]);
  assert.deepEqual(decision, { id: "", adjust: "", activate: false, cursorActive: true });
  assert.equal(beginCursor(null).id, "");
  assert.equal(moveCursor(undefined, "missing", 0, 1).activate, false);
});

test("arrows move by laid-out rows and stay inside the row", () => {
  const controls = panelFixture();
  assert.equal(moveCursor(controls, "border-toggle", 1, 0).id, "cycle");
  assert.equal(moveCursor(controls, "cycle", 1, 0).id, "reload");
  assert.equal(moveCursor(controls, "reload", 1, 0).id, "reload");
  assert.equal(moveCursor(controls, "border-toggle", -1, 0).id, "border-toggle");
  assert.equal(moveCursor(controls, "cycle", 0, 1).id, "driver-stop");
  assert.equal(moveCursor(controls, "driver-stop", 0, -1).id, "cycle");
  assert.equal(moveCursor(controls, "border-toggle", 0, -1).id, "border-toggle");
  assert.equal(moveCursor(controls, "mode-2p", 0, 1).id, "mode-2p");
  const stayed = moveCursor(controls, "reload", 1, 0);
  assert.equal(stayed.adjust, "");
  assert.equal(stayed.activate, false);
});

test("wrapped flow rows are separate stops", () => {
  const controls = panelFixture();
  assert.equal(moveCursor(controls, "driver-calibrate", 0, 1).id, "driver-autostart");
  assert.equal(moveCursor(controls, "driver-autostart", 1, 0).id, "driver-autostart");
  assert.equal(moveCursor(controls, "driver-start", 0, 1).id, "driver-autostart");
  assert.equal(moveCursor(controls, "driver-autostart", 0, -1).id, "driver-stop");
  assert.equal(moveCursor(controls, "preset:evening", 1, 0).id, "preset:thin");
  assert.equal(moveCursor(controls, "preset:thin", 0, 1).id, "profile:home");
  assert.equal(moveCursor(controls, "profile:default", -1, 0).id, "profile:default");
});

test("hidden and disabled controls are skipped", () => {
  order = 0;
  const controls = [
    control("a", 0, 0),
    control("hidden", 80, 0, { visible: false }),
    control("disabled", 160, 0, { enabled: false }),
    control("b", 240, 0),
    control("gap", 0, 40, { visible: false }),
    control("c", 0, 80),
  ];
  assert.deepEqual(ids(controls), ["a", "b", "c"]);
  assert.equal(moveCursor(controls, "a", 1, 0).id, "b");
  assert.equal(moveCursor(controls, "b", -1, 0).id, "a");
  assert.equal(moveCursor(controls, "a", 0, 1).id, "c");
  assert.equal(moveCursor(controls, "c", 0, -1).id, "a");
  assert.equal(activationDecision(controls, "hidden", true, false).activate, false);
  assert.equal(activationDecision(controls, "disabled", true, false).activate, false);
});

test("dynamic presets, profiles, retries, and both widths are reachable", () => {
  order = 0;
  const missing = [
    control("retry-aim", 0, 0),
    control("retry-rel", 0, 80),
  ];
  assert.equal(beginCursor(missing).id, "retry-aim");
  assert.equal(moveCursor(missing, "retry-aim", 0, 1).id, "retry-rel");
  assert.equal(moveCursor(missing, "retry-rel", 0, -1).id, "retry-aim");
  assert.equal(moveCursor(missing, "retry-aim", 1, 0).id, "retry-aim");

  const controls = panelFixture();
  assert.equal(moveCursor(controls, "aspect-4x3", 0, 1).id, "preset:thin");
  assert.equal(moveCursor(controls, "preset:evening", 1, 0).id, "preset:thin");
  assert.equal(moveCursor(controls, "preset:thin", 0, 1).id, "profile:home");
  assert.equal(moveCursor(controls, "profile:default", 1, 0).id, "profile:home");
  assert.equal(moveCursor(controls, "profile:home", 0, 1).id, "outer");
  assert.equal(moveCursor(controls, "outer", 0, 1).id, "width-primary");
  assert.equal(moveCursor(controls, "width-primary", 0, 1).id, "width-outer");
  assert.equal(moveCursor(controls, "width-outer", 0, 1).id, "mode-2p");
  assert.equal(activationDecision(missing, "retry-aim", true, false).activate, true);
  assert.equal(activationDecision(missing, "retry-rel", true, false).activate, true);
});

test("width steppers adjust in place and do not activate", () => {
  const controls = panelFixture();
  const decrease = moveCursor(controls, "width-primary", -1, 0);
  const increase = moveCursor(controls, "width-primary", 1, 0);
  assert.equal(decrease.id, "width-primary");
  assert.equal(decrease.adjust, "decrease");
  assert.equal(decrease.activate, false);
  assert.equal(increase.id, "width-primary");
  assert.equal(increase.adjust, "increase");
  assert.equal(moveCursor(controls, "width-outer", 1, 0).adjust, "increase");
  assert.equal(moveCursor(controls, "width-outer", -1, 0).adjust, "decrease");
  assert.equal(moveCursor(controls, "width-primary", 0, 1).id, "width-outer");
  assert.equal(moveCursor(controls, "width-primary", 0, 1).adjust, "");
  assert.equal(moveCursor(controls, "width-outer", 0, -1).id, "width-primary");
  assert.equal(moveCursor(controls, "width-outer", 0, 1).id, "mode-2p");
  assert.equal(moveCursor(controls, "outer", 0, 1).id, "width-primary");
  assert.equal(moveCursor(controls, "aspect-16x9", 1, 0).adjust, "");
  const both = moveCursor(controls, "width-primary", 1, 1);
  assert.equal(both.id, "width-outer");
  assert.equal(both.adjust, "");
});

test("a wide stepper lands on the closest control in the next row", () => {
  order = 0;
  const controls = [
    control("width-primary", 0, 0, { width: 300, kind: "stepper" }),
    control("left", 0, 40, { width: 60 }),
    control("middle", 100, 40, { width: 60 }),
    control("right", 200, 40, { width: 60 }),
  ];
  assert.equal(moveCursor(controls, "width-primary", 0, 1).id, "middle");
  assert.equal(moveCursor(controls, "left", 0, -1).id, "width-primary");
  assert.equal(moveCursor(controls, "right", -1, 0).id, "middle");
});

test("activation follows the focused button once and ignores repeats", () => {
  const controls = panelFixture();
  const fired = activationDecision(controls, "aspect-4x3", true, false);
  assert.equal(fired.activate, true);
  assert.equal(fired.id, "aspect-4x3");
  assert.equal(activationDecision(controls, "aspect-4x3", true, true).activate, false);
  assert.equal(activationDecision(controls, "aspect-16x9", false, false).activate, false);
  assert.equal(activationDecision(controls, "width-primary", true, false).activate, false);
  assert.equal(activationDecision(controls, "width-outer", true, false).activate, false);
  assert.equal(activationDecision(controls, "missing", true, false).activate, false);
  assert.equal(activationDecision(controls, "preset:evening", true, false).id, "preset:evening");
  assert.equal(activationDecision(controls, "profile:home", true, false).activate, true);
  assert.equal(activationDecision(controls, "mode-off", true, false).activate, true);
  assert.equal(activationDecision(controls, "mode-1p", true, false).activate, true);
  assert.equal(activationDecision(controls, "mode-2p", true, false).activate, true);
  assert.equal(activationDecision(controls, "retry-aim", true, false).activate, false);
  const moved = moveCursor(controls, "aspect-16x9", 1, 0);
  assert.equal(moved.id, "aspect-4x3");
  assert.equal(moved.activate, false);
});

test("a disappeared control moves to a neighbor and does not activate", () => {
  const controls = panelFixture().filter((item) => item.id !== "preset:thin");
  const kept = retainCursor(panelFixture(), "aspect-4x3", null, true);
  assert.equal(kept.id, "aspect-4x3");
  assert.equal(kept.activate, false);
  const moved = retainCursor(controls, "preset:thin", { x: 76, y: 142, width: 70, height: 28 }, true);
  assert.equal(moved.id, "preset:evening");
  assert.equal(moved.activate, false);
  assert.notEqual(moved.id, "preset:thin");
  const inactive = retainCursor(controls, "preset:thin", { x: 76, y: 142, width: 70, height: 28 }, false);
  assert.equal(inactive.cursorActive, false);
  assert.equal(inactive.activate, false);
  assert.equal(inactive.id, "");
  const noRect = retainCursor(controls, "gone", null, true);
  assert.equal(noRect.id, "border-toggle");
  assert.equal(noRect.activate, false);
  const nearer = retainCursor(
    [
      control("left", 0, 0),
      control("right", 200, 0),
    ],
    "gone",
    { x: 180, y: 0, width: 40, height: 28 },
    true
  );
  assert.equal(nearer.id, "right");
  assert.equal(nearer.activate, false);
});

test("P1 and P2 recoil and the input-mode row have no dead stops", () => {
  order = 0;
  const controls = [
    control("driver-start", 0, 0),
    control("driver-stop", 76, 0),
    control("driver-calibrate", 152, 0),
    control("driver-autostart", 0, 36, { width: 210 }),
    control("driver-recoil", 216, 36, { visible: false }),
    control("driver-recoil-p1", 0, 72, { width: 110 }),
    control("driver-recoil-p2", 116, 72, { width: 110 }),
    control("aspect-16x9", 0, 108),
    control("aspect-4x3", 76, 108),
    control("width-outer", 0, 144, { width: 320, kind: "stepper" }),
    control("mode-off", 0, 180, { width: 48 }),
    control("mode-1p", 54, 180, { width: 90 }),
    control("mode-2p", 150, 180, { width: 120 }),
  ];
  assert.deepEqual(ids(controls), [
    "driver-start",
    "driver-stop",
    "driver-calibrate",
    "driver-autostart",
    "driver-recoil-p1",
    "driver-recoil-p2",
    "aspect-16x9",
    "aspect-4x3",
    "width-outer",
    "mode-off",
    "mode-1p",
    "mode-2p",
  ]);
  assert.equal(moveCursor(controls, "driver-autostart", 1, 0).id, "driver-autostart");
  assert.equal(moveCursor(controls, "driver-autostart", 0, 1).id, "driver-recoil-p1");
  assert.equal(moveCursor(controls, "driver-recoil-p1", 1, 0).id, "driver-recoil-p2");
  assert.equal(moveCursor(controls, "driver-recoil-p2", 1, 0).id, "driver-recoil-p2");
  assert.equal(moveCursor(controls, "driver-recoil-p2", -1, 0).id, "driver-recoil-p1");
  assert.equal(moveCursor(controls, "driver-recoil-p1", 0, -1).id, "driver-autostart");
  assert.equal(moveCursor(controls, "driver-autostart", 0, -1).id, "driver-stop");
  assert.equal(moveCursor(controls, "driver-recoil-p2", 0, 1).id, "aspect-4x3");
  assert.equal(moveCursor(controls, "aspect-16x9", 0, -1).id, "driver-recoil-p1");
  assert.equal(moveCursor(controls, "width-outer", 0, 1).id, "mode-2p");
  assert.equal(moveCursor(controls, "mode-2p", -1, 0).id, "mode-1p");
  assert.equal(moveCursor(controls, "mode-1p", -1, 0).id, "mode-off");
  assert.equal(moveCursor(controls, "mode-off", -1, 0).id, "mode-off");
  assert.equal(moveCursor(controls, "mode-off", 1, 0).id, "mode-1p");
  assert.equal(moveCursor(controls, "mode-1p", 1, 0).id, "mode-2p");
  assert.equal(moveCursor(controls, "mode-off", 0, -1).id, "width-outer");
  assert.equal(moveCursor(controls, "mode-2p", 0, 1).id, "mode-2p");
  assert.equal(activationDecision(controls, "driver-recoil-p1", true, false).activate, true);
  assert.equal(activationDecision(controls, "driver-recoil-p2", true, false).activate, true);
  assert.equal(activationDecision(controls, "driver-recoil", true, false).activate, false);
  assert.equal(activationDecision(controls, "mode-1p", true, true).activate, false);
  assert.equal(moveCursor(controls, "width-outer", -1, 0).adjust, "decrease");
  assert.equal(moveCursor(controls, "width-outer", 1, 0).adjust, "increase");
});

test("a single Recoil toggle stays on the driver row when P2 recoil is absent", () => {
  order = 0;
  const controls = [
    control("driver-autostart", 0, 0, { width: 210 }),
    control("driver-recoil", 216, 0, { width: 80 }),
    control("aspect-16x9", 0, 36),
    control("aspect-4x3", 76, 36),
  ];
  assert.equal(moveCursor(controls, "driver-autostart", 1, 0).id, "driver-recoil");
  assert.equal(moveCursor(controls, "driver-recoil", -1, 0).id, "driver-autostart");
  assert.equal(moveCursor(controls, "driver-recoil", 1, 0).id, "driver-recoil");
  assert.equal(moveCursor(controls, "driver-recoil", 0, 1).id, "aspect-4x3");
  assert.equal(moveCursor(controls, "aspect-16x9", 0, -1).id, "driver-autostart");
  assert.equal(activationDecision(controls, "driver-recoil", true, false).activate, true);
});

test("a missing focus id highlights the first control without activating", () => {
  const controls = panelFixture();
  const landed = moveCursor(controls, "", 0, 1);
  assert.equal(landed.id, "border-toggle");
  assert.equal(landed.adjust, "");
  assert.equal(landed.activate, false);
});
