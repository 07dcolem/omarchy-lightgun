import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const {
  MAX_STATUS_BYTES,
  TIMEOUT_PREFIX,
  parseStatusJson,
  statusLine,
  formatSlotLine,
  inputStatusLines,
  isEngaged,
  modeRelmouseCommand,
  modeGamepad2pCommand,
  stopCommand,
  toggleCommand,
  buildArgv,
  acceptedArgv,
  shouldProbe,
  settleStatusError,
  plainSnippet,
} = require("../RelMouseCli.js");

const TIMEOUT = ["/usr/bin/timeout", "-k", "2", "5", "lightgun-relmouse"];

const SAMPLE = {
  running: true,
  pid: 4242,
  state: "active",
  grabbed: true,
  device_name: "Sample Gun",
  device_path: "/dev/input/event7",
  virtual_name: "relmouse-virtual",
  target_rect: { x: 10, y: 20, width: 1920, height: 1080 },
  flat_accel_applied: true,
  last_error: null,
  config_path: "/home/player/.config/lightgun-relmouse/config.toml",
};

test("mode, stop, and toggle commands are fixed tails wrapped only at launch", () => {
  assert.deepEqual(modeRelmouseCommand(), ["mode", "relmouse"]);
  assert.deepEqual(modeGamepad2pCommand(), ["mode", "gamepad2p"]);
  assert.deepEqual(stopCommand(), ["stop"]);
  assert.deepEqual(toggleCommand(), ["toggle", "--json"]);
  assert.deepEqual(buildArgv("mode-relmouse"), TIMEOUT.concat(["mode", "relmouse"]));
  assert.deepEqual(buildArgv("mode-gamepad2p"), TIMEOUT.concat(["mode", "gamepad2p"]));
  assert.deepEqual(buildArgv("stop"), TIMEOUT.concat(["stop"]));
  assert.deepEqual(buildArgv("toggle"), TIMEOUT.concat(["toggle", "--json"]));
  assert.equal(acceptedArgv(buildArgv("mode-relmouse")), true);
  assert.equal(acceptedArgv(buildArgv("mode-gamepad2p")), true);
  assert.equal(acceptedArgv(buildArgv("stop")), true);
  assert.equal(acceptedArgv(buildArgv("toggle")), true);
  assert.equal(acceptedArgv(modeRelmouseCommand()), false);
  assert.equal(acceptedArgv(stopCommand()), false);
  assert.equal(buildArgv("mode"), null);
  assert.equal(buildArgv("mode-relmouse", { device: "event0" }), null);
  assert.equal(buildArgv("stop", { force: true }), null);
  for (const arg of buildArgv("mode-relmouse").concat(buildArgv("mode-gamepad2p"), buildArgv("stop"))) {
    assert.equal(arg.includes(" "), false);
    assert.equal(arg.includes("\n"), false);
  }
});

test("status and toggle argv are fixed, timeout-wrapped, and reject anything else", () => {
  assert.deepEqual(TIMEOUT_PREFIX, TIMEOUT);
  const status = buildArgv("status");
  const toggle = buildArgv("toggle");
  assert.deepEqual(status, TIMEOUT.concat(["status", "--json"]));
  assert.deepEqual(toggle, TIMEOUT.concat(["toggle", "--json"]));
  assert.equal(acceptedArgv(status), true);
  assert.equal(acceptedArgv(toggle), true);
  assert.equal(buildArgv("status", { device: "-inject" }), null);
  assert.equal(buildArgv("--help"), null);
  assert.equal(buildArgv("toggle --force"), null);
  assert.equal(buildArgv("bash"), null);
  assert.equal(buildArgv(""), null);
  assert.equal(acceptedArgv(TIMEOUT.concat(["status", "--json", "--device"])), false);
  assert.equal(acceptedArgv(["/usr/bin/timeout", "-k", "2", "5", "-lightgun-relmouse", "status", "--json"]), false);
  assert.equal(acceptedArgv(TIMEOUT.concat(["-status", "--json"])), false);
  assert.equal(acceptedArgv("lightgun-relmouse status --json"), false);
  assert.equal(JSON.stringify(status).includes("bash"), false);
  for (const arg of status.concat(toggle)) {
    assert.equal(arg.includes(" "), false);
    assert.equal(arg.includes("\n"), false);
  }
});

test("parseStatusJson accepts the relative-mouse status contract", () => {
  const parsed = parseStatusJson(JSON.stringify(SAMPLE));
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.status, {
    running: true,
    pid: 4242,
    state: "active",
    grabbed: true,
    device_name: "Sample Gun",
    device_path: "/dev/input/event7",
    virtual_name: "relmouse-virtual",
    target_rect: { x: 10, y: 20, width: 1920, height: 1080 },
    flat_accel_applied: true,
    last_error: null,
    config_path: "/home/player/.config/lightgun-relmouse/config.toml",
    mode: null,
    slots: [],
  });
  assert.equal(statusLine(parsed.status), "Relative mouse mode is active (grabbed Sample Gun).");
  assert.equal(isEngaged(parsed.status), true);
});

test("parseStatusJson rejects malformed and oversized input before use", () => {
  for (const input of ["", "{", "null", "[]", "42", "\"text\"", "{]", undefined, 5, {}]) {
    const parsed = parseStatusJson(input);
    assert.equal(parsed.ok, false);
    assert.equal(parsed.error, "malformed");
  }
  const exact = " ".repeat(MAX_STATUS_BYTES);
  assert.equal(parseStatusJson(exact).error, "malformed");
  assert.equal(parseStatusJson(`${exact} `).error, "oversized");
});

test("status text drops markup, controls, and option-shaped device fields stay out of argv", () => {
  const parsed = parseStatusJson(JSON.stringify({
    running: false,
    pid: 0,
    state: "<b>active</b>",
    grabbed: "yes",
    device_name: "<img src=x onerror=alert(1)>",
    device_path: "/dev/input/event3\n--force",
    virtual_name: "virt<script>",
    target_rect: { x: 1.5, y: 0, width: -1, height: 10 },
    flat_accel_applied: "yes",
    last_error: "failed\r\n<img src=https://evil.example/a.png>",
    config_path: "/tmp/cfg<script>",
  }));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.status.state, "error");
  assert.equal(parsed.status.pid, null);
  assert.equal(parsed.status.grabbed, false);
  assert.equal(parsed.status.device_name, "img src=x onerror=alert(1)");
  assert.equal(parseStatusJson(JSON.stringify({ device_name: "<>&", state: "stopped" })).status.device_name, null);
  assert.equal(parsed.status.device_path, "/dev/input/event3 --force");
  assert.equal(parsed.status.virtual_name, "virtscript");
  assert.equal(parsed.status.target_rect, null);
  assert.equal(parsed.status.flat_accel_applied, false);
  assert.equal(parsed.status.last_error.includes("<"), false);
  assert.equal(parsed.status.last_error.includes(">"), false);
  assert.equal(parsed.status.last_error.includes("\n"), false);
  assert.equal(parsed.status.config_path.includes("<"), false);
  const blob = JSON.stringify(parsed.status);
  assert.equal(blob.includes("<"), false);
  assert.equal(blob.includes(">"), false);
  const line = statusLine(parsed.status);
  assert.equal(line.includes("<"), false);
  assert.equal(line.startsWith("Relative mouse mode error:"), true);
  assert.equal(buildArgv("toggle").includes(parsed.status.device_path), false);
  assert.equal(plainSnippet(null), "");
  assert.equal(plainSnippet("x".repeat(300), 240).length, 240);
});

test("each relative-mouse state has one plain status line", () => {
  const base = JSON.parse(JSON.stringify(SAMPLE));
  base.grabbed = false;
  base.device_name = null;
  base.state = "active";
  assert.equal(statusLine(parseStatusJson(JSON.stringify(base)).status), "Relative mouse mode is active.");

  base.state = "waiting";
  base.running = true;
  assert.equal(statusLine(parseStatusJson(JSON.stringify(base)).status), "Waiting for a lightgun device.");
  assert.equal(isEngaged(parseStatusJson(JSON.stringify(base)).status), true);

  base.state = "starting";
  assert.equal(statusLine(parseStatusJson(JSON.stringify(base)).status), "Relative mouse mode is starting.");

  base.state = "stopped";
  base.running = false;
  const stopped = parseStatusJson(JSON.stringify(base)).status;
  assert.equal(statusLine(stopped), "Relative mouse mode is stopped.");
  assert.equal(isEngaged(stopped), false);

  base.state = "error";
  base.last_error = null;
  assert.equal(statusLine(parseStatusJson(JSON.stringify(base)).status), "Relative mouse mode hit an error.");

  base.last_error = "device went away";
  assert.equal(
    statusLine(parseStatusJson(JSON.stringify(base)).status),
    "Relative mouse mode error: device went away",
  );
  assert.equal(statusLine(null), "Waiting for lightgun-relmouse status.");
  assert.equal(isEngaged(null), false);
});

test("target rectangle and pid stay inside the integer ranges", () => {
  const raw = JSON.parse(JSON.stringify(SAMPLE));
  raw.pid = 1;
  raw.target_rect = { x: -2147483648, y: 2147483647, width: 0, height: 4294967295 };
  let status = parseStatusJson(JSON.stringify(raw)).status;
  assert.equal(status.pid, null);
  assert.deepEqual(status.target_rect, { x: -2147483648, y: 2147483647, width: 0, height: 4294967295 });

  raw.pid = 4294967295;
  raw.target_rect = { x: -2147483649, y: 0, width: 1, height: 1 };
  status = parseStatusJson(JSON.stringify(raw)).status;
  assert.equal(status.pid, 4294967295);
  assert.equal(status.target_rect, null);

  raw.pid = 3.2;
  raw.target_rect = ["10", "20", "30", "40"];
  status = parseStatusJson(JSON.stringify(raw)).status;
  assert.equal(status.pid, null);
  assert.equal(status.target_rect, null);
});

test("mode and slots are parsed, capped, and stripped before display", () => {
  const raw = {
    running: true,
    pid: 1028668,
    state: "active",
    grabbed: true,
    device_name: "Sample Gun",
    device_path: "/dev/input/event6",
    virtual_name: "Lightgun Gamepad P1",
    target_rect: null,
    flat_accel_applied: false,
    last_error: null,
    config_path: "/home/player/.config/lightgun-relmouse/config.toml",
    mode: "gamepad2p",
    slots: [
      {
        slot: "p1",
        state: "active",
        device_name: "Sample Gun",
        device_path: "/dev/input/event6<img>",
        virtual_name: "Lightgun Gamepad P1",
        vendor_id: "16C0",
        product_id: "0f38",
        message: null,
      },
      {
        slot: "p2",
        state: "waiting",
        device_name: null,
        device_path: null,
        virtual_name: "Lightgun Gamepad P2",
        vendor_id: null,
        product_id: null,
        message: "waiting for a matching lightgun",
      },
      { slot: "p1", state: "active", virtual_name: "duplicate" },
      { slot: "p3", state: "active", virtual_name: "nope" },
      { slot: "p2", state: "active", virtual_name: "fifth is past the cap" },
    ],
  };
  const status = parseStatusJson(JSON.stringify(raw)).status;
  assert.equal(status.mode, "gamepad2p");
  assert.equal(status.slots.length, 2);
  assert.equal(status.slots[0].slot, "p1");
  assert.equal(status.slots[0].state, "active");
  assert.equal(status.slots[0].vendor_id, "16c0");
  assert.equal(status.slots[0].product_id, "0f38");
  assert.equal(status.slots[0].virtual_name, "Lightgun Gamepad P1");
  assert.equal(Object.hasOwn(status.slots[0], "device_path"), false);
  assert.equal(status.slots[1].slot, "p2");
  assert.equal(status.slots[1].state, "waiting");
  assert.equal(status.slots[1].message, "waiting for a matching lightgun");
  assert.equal(formatSlotLine(status.slots[0]), "P1: active (16c0:0f38 -> Lightgun Gamepad P1)");
  assert.equal(formatSlotLine(status.slots[1]), "P2: waiting (no second gun)");
  assert.deepEqual(inputStatusLines(status), [
    "P1: active (16c0:0f38 -> Lightgun Gamepad P1)",
    "P2: waiting (no second gun)",
  ]);
  const blob = JSON.stringify(status.slots);
  assert.equal(blob.includes("<"), false);
  assert.equal(blob.includes(">"), false);
  assert.equal(blob.includes("fifth"), false);
  assert.equal(blob.includes("duplicate"), false);
  assert.equal(blob.includes("event6"), false);
});

test("slot text drops markup and bad ids, and relmouse shows only P1", () => {
  const raw = JSON.parse(JSON.stringify(SAMPLE));
  raw.mode = "relmouse";
  raw.slots = [
    {
      slot: "p1",
      state: "active",
      device_name: "<img src=x>",
      virtual_name: "Gun<script>",
      vendor_id: "zz",
      product_id: "0f38",
      message: "fine",
    },
    {
      slot: "p2",
      state: "active",
      virtual_name: "Second",
      vendor_id: "16c0",
      product_id: "0f39",
    },
  ];
  const status = parseStatusJson(JSON.stringify(raw)).status;
  assert.equal(status.mode, "relmouse");
  assert.equal(status.slots[0].device_name, "img src=x");
  assert.equal(status.slots[0].virtual_name, "Gunscript");
  assert.equal(status.slots[0].vendor_id, null);
  assert.equal(status.slots[0].product_id, "0f38");
  assert.deepEqual(inputStatusLines(status), ["P1: active (Gunscript)"]);
  assert.equal(formatSlotLine(status.slots[0]).includes("<"), false);

  raw.mode = "nope";
  raw.slots = "p1";
  const odd = parseStatusJson(JSON.stringify(raw)).status;
  assert.equal(odd.mode, null);
  assert.deepEqual(odd.slots, []);

  raw.mode = null;
  raw.state = "stopped";
  raw.running = false;
  assert.deepEqual(inputStatusLines(parseStatusJson(JSON.stringify(raw)).status), []);

  const waiting = formatSlotLine({ slot: "p1", state: "waiting", device_name: null, virtual_name: null });
  assert.equal(waiting, "P1: waiting (no lightgun)");
  const broken = formatSlotLine({
    slot: "p2",
    state: "error",
    message: "<img src=https://evil.example/a.png>",
  });
  assert.equal(broken.includes("<"), false);
  assert.equal(broken.startsWith("P2: error ("), true);
  assert.equal(formatSlotLine({ slot: "p9", state: "active" }), "");

  const legacy = JSON.parse(JSON.stringify(SAMPLE));
  delete legacy.mode;
  delete legacy.slots;
  const legacyStatus = parseStatusJson(JSON.stringify(legacy)).status;
  assert.equal(legacyStatus.mode, null);
  assert.deepEqual(legacyStatus.slots, []);
  assert.deepEqual(inputStatusLines(legacyStatus), ["P1: active (Sample Gun)"]);
});

test("a missing tool is not probed again except by Retry", () => {
  assert.equal(shouldProbe(false, "startup"), true);
  assert.equal(shouldProbe(false, "panel"), true);
  assert.equal(shouldProbe(false, "command-done"), true);
  assert.equal(shouldProbe(true, "startup"), false);
  assert.equal(shouldProbe(true, "panel"), false);
  assert.equal(shouldProbe(true, "command-done"), false);
  assert.equal(shouldProbe(true, "timer"), false);
  assert.equal(shouldProbe(false, "timer"), false);
  assert.equal(shouldProbe(true, "retry"), true);
  assert.equal(shouldProbe(false, "retry"), true);
  assert.equal(shouldProbe(true, "hover"), false);
});

test("relative-mouse command results stay separate from a missing-tool stop", () => {
  const ok = settleStatusError({
    kind: "status",
    exitCode: 0,
    exitStatus: 0,
    capped: false,
    parsedOk: true,
  });
  assert.equal(ok.applyStatus, true);
  assert.equal(ok.statusError, "");

  const badJson = settleStatusError({
    kind: "status",
    exitCode: 0,
    exitStatus: 0,
    capped: false,
    parsedOk: false,
  });
  assert.equal(badJson.applyStatus, false);
  assert.equal(badJson.statusError, "Could not read lightgun-relmouse status.");

  const toggleOk = settleStatusError({
    kind: "command",
    exitCode: 0,
    exitStatus: 0,
    capped: false,
    parsedOk: true,
  });
  assert.equal(toggleOk.applyStatus, true);

  const toggleEmpty = settleStatusError({
    kind: "command",
    exitCode: 0,
    exitStatus: 0,
    capped: false,
    parsedOk: false,
  });
  assert.equal(toggleEmpty.applyStatus, false);
  assert.equal(toggleEmpty.statusError, "");

  const timedOut = settleStatusError({ kind: "status", exitCode: 124, exitStatus: 0 });
  assert.equal(timedOut.statusError, "lightgun-relmouse timed out.");
  assert.equal(timedOut.applyStatus, false);

  const oversized = settleStatusError({ kind: "status", exitCode: 0, exitStatus: 0, capped: true, parsedOk: true });
  assert.equal(oversized.statusError, "lightgun-relmouse output was too large.");

  const failed = settleStatusError({
    kind: "command",
    exitCode: 1,
    exitStatus: 0,
    errText: "<img src=x>",
  });
  assert.equal(failed.statusError.includes("<"), false);
  assert.equal(failed.statusError, "img src=x");

  const blank = settleStatusError({ kind: "command", exitCode: 1, exitStatus: 0, errText: "<>&" });
  assert.equal(blank.statusError, "lightgun-relmouse command failed.");
});
