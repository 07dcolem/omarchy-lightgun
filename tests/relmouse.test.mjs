import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const {
  MAX_STATUS_BYTES,
  TIMEOUT_PREFIX,
  parseStatusJson,
  statusLine,
  isEngaged,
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
