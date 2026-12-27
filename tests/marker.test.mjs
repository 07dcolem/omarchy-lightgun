import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const { globalRect, rectKey, markerArgv, parsePid } = require("../AimBorderMarker.js");

const TIMEOUT = ["/usr/bin/timeout", "-k", "2", "5", "aimborder"];

test("two monitors keep their own global logical coordinates", () => {
  const edp = globalRect(
    { name: "eDP-2", x: 960, y: 0, width: 1920, height: 1080 },
    { x: 100, y: 4 },
    { width: 36, height: 28 },
    "top",
    { width: 1920, height: 40 }
  );
  const hdmi = globalRect(
    { name: "HDMI-A-1", x: 0, y: 1080, width: 1920, height: 1080 },
    { x: 8, y: 4 },
    { width: 36, height: 28 },
    "top",
    { width: 1920, height: 40 }
  );
  assert.deepEqual(edp, { monitor: "eDP-2", x: 1060, y: 4, w: 36, h: 28 });
  assert.deepEqual(hdmi, { monitor: "HDMI-A-1", x: 8, y: 1084, w: 36, h: 28 });
  assert.notEqual(rectKey(edp), rectKey(hdmi));
});

test("bottom and right bars add the gap before the layer window", () => {
  const bottom = globalRect(
    { name: "eDP-2", x: 960, y: 0, width: 1920, height: 1080 },
    { x: 100, y: 6 },
    { width: 40, height: 28 },
    "bottom",
    { width: 1920, height: 40 }
  );
  assert.equal(bottom.y, 6 + (1080 - 40));
  assert.equal(bottom.x, 1060);

  const right = globalRect(
    { name: "DP-1", x: 0, y: 0, width: 1920, height: 1080 },
    { x: 4, y: 20 },
    { width: 36, height: 28 },
    "right",
    { width: 48, height: 1080 }
  );
  assert.equal(right.x, 4 + (1920 - 48));
  assert.equal(right.y, 20);
});

test("fractional positions round and bad geometry is refused", () => {
  const rounded = globalRect(
    { name: "eDP-2", x: 960, y: 0, width: 1920, height: 1080 },
    { x: 10.6, y: 3.2 },
    { width: 36.4, height: 27.6 },
    "top",
    { width: 1920, height: 40 }
  );
  assert.deepEqual(rounded, { monitor: "eDP-2", x: 971, y: 3, w: 36, h: 28 });
  assert.equal(globalRect(
    { name: "../x", x: 0, y: 0, width: 100, height: 100 },
    { x: 0, y: 0 },
    { width: 10, height: 10 },
    "top",
    { width: 100, height: 20 }
  ), null);
  assert.equal(globalRect(
    { name: "eDP-2", x: 0, y: 0, width: 100, height: 100 },
    { x: 0, y: 0 },
    { width: 0, height: 10 },
    "top",
    { width: 100, height: 20 }
  ), null);
  assert.equal(globalRect(
    { name: "-eDP", x: 0, y: 0, width: 100, height: 100 },
    { x: 0, y: 0 },
    { width: 10, height: 10 },
    "top",
    { width: 100, height: 20 }
  ), null);
});

test("marker argv is a fixed timeout command and does not start the daemon", () => {
  const rect = { monitor: "eDP-2", x: 1060, y: 4, w: 36, h: 28 };
  const set = markerArgv("set", rect, 4242);
  assert.deepEqual(set, TIMEOUT.concat([
    "marker", "set",
    "--monitor", "eDP-2",
    "--x", "1060",
    "--y", "4",
    "--width", "36",
    "--height", "28",
    "--pid", "4242"
  ]));
  assert.equal(set.includes("daemon"), false);
  assert.equal(set.includes("show"), false);
  assert.deepEqual(markerArgv("clear", "HDMI-A-1"), TIMEOUT.concat([
    "marker", "clear", "--monitor", "HDMI-A-1"
  ]));
  assert.equal(markerArgv("set", rect, 1), null);
  assert.equal(markerArgv("set", { ...rect, monitor: "bad name" }, 4242), null);
  assert.equal(markerArgv("clear", "../x"), null);
});

test("parsePid reads only the Pid line and refuses kernel pids", () => {
  const sample = "Name:\tquickshell\nPid:\t4242\nPPid:\t1\n";
  assert.equal(parsePid(sample), 4242);
  assert.equal(parsePid("Pid:\t1\n"), 0);
  assert.equal(parsePid("Pid:\t0\n"), 0);
  assert.equal(parsePid("Name:\tquickshell\n"), 0);
  assert.equal(parsePid(""), 0);
  assert.equal(parsePid("Pid:\tabc\n"), 0);
});
