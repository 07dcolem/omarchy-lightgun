import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const {
  MAX_STATUS_BYTES,
  parseStatusJson,
  isValidName,
  buildArgv,
  clampWidth,
  plainSnippet,
  driverView,
  driverRecoilArgv,
  driverRecoilP2Argv,
  settleStatusError,
  dismissHeldDriverError,
  shouldPublishMarker,
} = require("../AimBorderCli.js");

const SAMPLE = `{
  "running": false,
  "visible": false,
  "aspect": "16:9",
  "preset": null,
  "profile": null,
  "monitor": "focused",
  "primary_color": "#FFFFFF",
  "primary_width": 2.0,
  "outer_enabled": true,
  "outer_color": "#000000",
  "outer_width": 3.0,
  "image_path": null,
  "auto_enabled": false,
  "auto_matched": false,
  "presets": ["default", "blue", "big", "thin-no-outer", "thin-with-outer", "evening"],
  "profiles": []
}`;

const TIMEOUT = ["/usr/bin/timeout", "-k", "2", "5", "aimborder"];

test("parseStatusJson accepts the status contract", () => {
  const parsed = parseStatusJson(SAMPLE);
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.status, {
    running: false,
    visible: false,
    aspect: "16:9",
    preset: null,
    profile: null,
    monitor: "focused",
    primary_color: "#FFFFFF",
    primary_width: 2,
    outer_enabled: true,
    outer_color: "#000000",
    outer_width: 3,
    image_path: null,
    auto_enabled: false,
    auto_matched: false,
    presets: ["default", "blue", "big", "thin-no-outer", "thin-with-outer", "evening"],
    profiles: [],
    driver_supported: false,
    driver_state: "",
    driver_autostart: false,
    driver_message: "",
    driver_recoil_supported: false,
    driver_recoil: false,
    driver_recoil_p2_supported: false,
    driver_recoil_p2: false,
  });
});

test("parseStatusJson rejects malformed input", () => {
  for (const input of ["", "{", "null", "[]", "42", "\"text\"", "{]", undefined, 5, {}]) {
    const parsed = parseStatusJson(input);
    assert.equal(parsed.ok, false);
    assert.equal(parsed.error, "malformed");
  }
});

test("parseStatusJson rejects oversized input before parsing", () => {
  const exact = " ".repeat(MAX_STATUS_BYTES);
  assert.equal(parseStatusJson(exact).error, "malformed");
  assert.equal(parseStatusJson(`${exact} `).error, "oversized");
  const padded = `${SAMPLE}${" ".repeat(MAX_STATUS_BYTES)}`;
  assert.equal(parseStatusJson(padded).error, "oversized");
});

test("parseStatusJson drops markup-looking strings", () => {
  const parsed = parseStatusJson(JSON.stringify({
    running: true,
    visible: true,
    aspect: "<b>16:9</b>",
    preset: "<img src=x onerror=alert(1)>",
    profile: "--bad",
    monitor: "<script>alert(1)</script>",
    primary_color: "<not-a-color>",
    primary_width: 2,
    outer_enabled: true,
    outer_color: "red",
    outer_width: 3,
    image_path: "<img src=https://evil.example/a.png>",
    auto_enabled: false,
    auto_matched: true,
    presets: ["default", "<b>nope</b>", "--flag", "blue", "../x", "ok name"],
    profiles: ["../x", "game", "ok\nname", "night"],
  }));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.status.aspect, "16:9");
  assert.equal(parsed.status.preset, null);
  assert.equal(parsed.status.profile, null);
  assert.equal(parsed.status.monitor, "focused");
  assert.equal(parsed.status.primary_color, "#FFFFFF");
  assert.equal(parsed.status.outer_color, "#000000");
  assert.equal(parsed.status.image_path, null);
  assert.deepEqual(parsed.status.presets, ["default", "blue"]);
  assert.deepEqual(parsed.status.profiles, ["game", "night"]);
  const blob = JSON.stringify(parsed.status);
  assert.equal(blob.includes("<"), false);
  assert.equal(blob.includes(">"), false);
});

test("isValidName allows preset and profile ids and rejects unsafe text", () => {
  assert.equal(isValidName("default"), true);
  assert.equal(isValidName("thin-no-outer"), true);
  assert.equal(isValidName("a.b_c"), true);
  assert.equal(isValidName("A".repeat(64)), true);
  assert.equal(isValidName("--flag"), false);
  assert.equal(isValidName("-preset"), false);
  assert.equal(isValidName("../x"), false);
  assert.equal(isValidName("ok name"), false);
  assert.equal(isValidName("a\nb"), false);
  assert.equal(isValidName("a\tb"), false);
  assert.equal(isValidName("a/b"), false);
  assert.equal(isValidName(""), false);
  assert.equal(isValidName("A".repeat(65)), false);
  assert.equal(isValidName("café"), false);
  assert.equal(isValidName(null), false);
});

test("buildArgv returns timeout-wrapped argv and never a shell string", () => {
  assert.deepEqual(buildArgv("status"), TIMEOUT.concat(["status", "--json"]));
  for (const action of ["toggle", "cycle", "show", "hide", "reload"]) {
    const argv = buildArgv(action);
    assert.deepEqual(argv, TIMEOUT.concat([action]));
    assert.equal(Array.isArray(argv), true);
  }
  assert.deepEqual(buildArgv("preset", { name: "blue" }), TIMEOUT.concat(["preset", "blue"]));
  assert.deepEqual(buildArgv("profile", { name: "default" }), TIMEOUT.concat(["profile", "default"]));
  assert.equal(buildArgv("preset", { name: "--flag" }), null);
  assert.equal(buildArgv("profile", { name: "../x" }), null);
  assert.equal(buildArgv("preset", { name: "has space" }), null);
  assert.equal(buildArgv("preset"), null);
  assert.deepEqual(
    buildArgv("set", { key: "aspect", value: "4:3" }),
    TIMEOUT.concat(["set", "--aspect", "4:3"]),
  );
  assert.equal(buildArgv("set", { key: "aspect", value: "16:9;rm" }), null);
  assert.deepEqual(
    buildArgv("set", { key: "auto", value: false }),
    TIMEOUT.concat(["set", "--auto", "false"]),
  );
  assert.deepEqual(
    buildArgv("set", { key: "outer-enabled", value: true }),
    TIMEOUT.concat(["set", "--outer-enabled", "true"]),
  );
  assert.deepEqual(
    buildArgv("set", { key: "primary-width", value: 2 }),
    TIMEOUT.concat(["set", "--primary-width", "2.0"]),
  );
  assert.equal(buildArgv("set", { key: "primary-width", value: "nope" }), null);
  assert.equal(buildArgv("set", { key: "command", value: "reload" }), null);
  assert.equal(buildArgv("bash"), null);
});

test("parseStatusJson keeps an older status report without driver controls", () => {
  const parsed = parseStatusJson(SAMPLE);
  assert.equal(parsed.status.driver_supported, false);
  const view = driverView(parsed.status);
  assert.equal(view.supported, false);
  assert.equal(view.line, "This AimBorder build does not report the lightgun driver.");
  assert.equal(view.message, "");
  assert.equal(view.recoilSupported, false);
  assert.equal(view.recoil, false);
  assert.equal(view.recoilP2Supported, false);
  assert.equal(view.recoilP2, false);
});

test("parseStatusJson accepts a driver object and strips its message", () => {
  const raw = JSON.parse(SAMPLE);
  raw.driver = {
    state: "unavailable",
    autostart: true,
    message: "No lightgun driver found.\n<script>alert(1)</script>",
  };
  const parsed = parseStatusJson(JSON.stringify(raw));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.status.driver_supported, true);
  assert.equal(parsed.status.driver_state, "unavailable");
  assert.equal(parsed.status.driver_autostart, true);
  assert.equal(parsed.status.driver_message.includes("<"), false);
  assert.equal(parsed.status.driver_message.includes(">"), false);
  assert.equal(parsed.status.driver_message.includes("\n"), false);
  const view = driverView(parsed.status);
  assert.equal(view.supported, true);
  assert.equal(view.line, "Driver unavailable.");
  assert.equal(view.autostart, true);

  raw.driver = { state: "running", autostart: false, message: "" };
  assert.equal(driverView(parseStatusJson(JSON.stringify(raw)).status).line, "Driver running.");
  raw.driver = { state: "stopped", autostart: false, message: "" };
  assert.equal(driverView(parseStatusJson(JSON.stringify(raw)).status).line, "Driver stopped.");
  raw.driver = { state: "calibrating", autostart: false, message: "Hold left." };
  const calibrating = driverView(parseStatusJson(JSON.stringify(raw)).status);
  assert.equal(calibrating.line, "Driver calibrating.");
  assert.equal(calibrating.message, "Hold left.");

  raw.driver = "running";
  assert.equal(parseStatusJson(JSON.stringify(raw)).status.driver_supported, false);
  raw.driver = ["running"];
  assert.equal(parseStatusJson(JSON.stringify(raw)).status.driver_supported, false);
  raw.driver = { state: "launch", autostart: "yes", message: 4 };
  const odd = parseStatusJson(JSON.stringify(raw)).status;
  assert.equal(odd.driver_supported, true);
  assert.equal(odd.driver_state, "unavailable");
  assert.equal(odd.driver_autostart, false);
  assert.equal(odd.driver_message, "");
});

test("plainSnippet bounds command errors and drops markup", () => {
  assert.equal(plainSnippet("aimborder: driver path is invalid"), "aimborder: driver path is invalid");
  assert.equal(plainSnippet("bad\r\n<img src=x>"), "bad img src=x");
  assert.equal(plainSnippet("x".repeat(300)).length, 240);
  assert.equal(plainSnippet(null), "");
});

test("buildArgv driver commands stay on the fixed argv list", () => {
  assert.deepEqual(buildArgv("driver", { op: "start", path: "/tmp/driver" }), TIMEOUT.concat(["driver", "start"]));
  assert.deepEqual(buildArgv("driver", { op: "stop" }), TIMEOUT.concat(["driver", "stop"]));
  assert.deepEqual(buildArgv("driver", { op: "calibrate" }), TIMEOUT.concat(["driver", "calibrate"]));
  assert.deepEqual(buildArgv("driver", { op: "status" }), TIMEOUT.concat(["driver", "status"]));
  assert.deepEqual(
    buildArgv("driver", { op: "autostart", state: "on", path: "/tmp/driver" }),
    TIMEOUT.concat(["driver", "autostart", "on"]),
  );
  assert.deepEqual(
    buildArgv("driver", { op: "autostart", state: "off" }),
    TIMEOUT.concat(["driver", "autostart", "off"]),
  );
  assert.equal(buildArgv("driver", { op: "autostart", state: "yes" }), null);
  assert.equal(buildArgv("driver", { op: "autostart", state: "/tmp" }), null);
  assert.equal(buildArgv("driver", { op: "exec", command: "mono" }), null);
  assert.equal(buildArgv("driver"), null);
  assert.deepEqual(buildArgv("driver", { op: "recoil", state: "on" }), TIMEOUT.concat(["driver", "recoil", "on"]));
  assert.deepEqual(
    buildArgv("driver", { op: "recoil", state: "off", path: "/tmp/driver" }),
    TIMEOUT.concat(["driver", "recoil", "off"]),
  );
  assert.equal(buildArgv("driver", { op: "recoil", state: "yes" }), null);
  assert.equal(buildArgv("driver", { op: "recoil", state: true }), null);
  assert.equal(buildArgv("driver", { op: "recoil" }), null);
});

test("driver.recoil is true, false, null, or omitted without breaking status", () => {
  const raw = JSON.parse(SAMPLE);
  raw.driver = { state: "running", autostart: false, message: "", recoil: true };
  let status = parseStatusJson(JSON.stringify(raw)).status;
  assert.equal(status.driver_supported, true);
  assert.equal(status.driver_recoil_supported, true);
  assert.equal(status.driver_recoil, true);
  let view = driverView(status);
  assert.equal(view.recoilSupported, true);
  assert.equal(view.recoil, true);
  assert.equal(view.line, "Driver running.");

  raw.driver.recoil = false;
  status = parseStatusJson(JSON.stringify(raw)).status;
  assert.equal(status.driver_recoil_supported, true);
  assert.equal(status.driver_recoil, false);
  view = driverView(status);
  assert.equal(view.recoilSupported, true);
  assert.equal(view.recoil, false);

  raw.driver.recoil = null;
  status = parseStatusJson(JSON.stringify(raw)).status;
  assert.equal(status.driver_supported, true);
  assert.equal(status.driver_recoil_supported, false);
  assert.equal(status.driver_recoil, false);
  view = driverView(status);
  assert.equal(view.supported, true);
  assert.equal(view.recoilSupported, false);
  assert.equal(view.recoil, false);

  delete raw.driver.recoil;
  status = parseStatusJson(JSON.stringify(raw)).status;
  assert.equal(status.driver_supported, true);
  assert.equal(status.driver_recoil_supported, false);
  assert.equal(status.driver_recoil, false);
  view = driverView(status);
  assert.equal(view.recoilSupported, false);
  assert.equal(view.recoil, false);

  raw.driver.recoil = "true";
  status = parseStatusJson(JSON.stringify(raw)).status;
  assert.equal(status.driver_recoil_supported, false);
  assert.equal(status.driver_recoil, false);
  assert.equal(status.driver_recoil_p2_supported, false);
  assert.equal(status.driver_recoil_p2, false);
});

test("driver.recoil_p2 is true, false, null, or omitted without breaking P1 recoil", () => {
  const raw = JSON.parse(SAMPLE);
  raw.driver = { state: "running", autostart: false, message: "", recoil: true, recoil_p2: false };
  let status = parseStatusJson(JSON.stringify(raw)).status;
  assert.equal(status.driver_recoil_supported, true);
  assert.equal(status.driver_recoil, true);
  assert.equal(status.driver_recoil_p2_supported, true);
  assert.equal(status.driver_recoil_p2, false);
  let view = driverView(status);
  assert.equal(view.recoilSupported, true);
  assert.equal(view.recoil, true);
  assert.equal(view.recoilP2Supported, true);
  assert.equal(view.recoilP2, false);
  assert.equal(view.line, "Driver running.");

  raw.driver.recoil_p2 = true;
  raw.driver.recoil = false;
  status = parseStatusJson(JSON.stringify(raw)).status;
  assert.equal(status.driver_recoil_p2_supported, true);
  assert.equal(status.driver_recoil_p2, true);
  assert.equal(status.driver_recoil, false);
  view = driverView(status);
  assert.equal(view.recoilP2Supported, true);
  assert.equal(view.recoilP2, true);
  assert.equal(view.recoilSupported, true);
  assert.equal(view.recoil, false);

  raw.driver.recoil_p2 = null;
  status = parseStatusJson(JSON.stringify(raw)).status;
  assert.equal(status.driver_recoil_supported, true);
  assert.equal(status.driver_recoil_p2_supported, false);
  assert.equal(status.driver_recoil_p2, false);
  view = driverView(status);
  assert.equal(view.supported, true);
  assert.equal(view.recoilP2Supported, false);
  assert.equal(view.recoilP2, false);

  delete raw.driver.recoil_p2;
  status = parseStatusJson(JSON.stringify(raw)).status;
  assert.equal(status.driver_recoil_p2_supported, false);
  assert.equal(status.driver_recoil_p2, false);

  raw.driver.recoil_p2 = "false";
  status = parseStatusJson(JSON.stringify(raw)).status;
  assert.equal(status.driver_recoil_p2_supported, false);
  assert.equal(status.driver_recoil_p2, false);
});

test("driver recoil-p2 on, off, and toggle stay on a fixed argv list", () => {
  assert.deepEqual(driverRecoilP2Argv(["driver", "recoil-p2", "on"]), TIMEOUT.concat(["driver", "recoil-p2", "on"]));
  assert.deepEqual(driverRecoilP2Argv(["driver", "recoil-p2", "off"]), TIMEOUT.concat(["driver", "recoil-p2", "off"]));
  assert.deepEqual(driverRecoilP2Argv(["driver", "recoil-p2", "toggle"]), TIMEOUT.concat(["driver", "recoil-p2", "toggle"]));
  assert.deepEqual(
    buildArgv("driver", { op: "recoil-p2", state: "on", path: "/tmp/driver" }),
    TIMEOUT.concat(["driver", "recoil-p2", "on"]),
  );
  assert.equal(buildArgv("driver", { op: "recoil-p2", state: "yes" }), null);
  assert.equal(buildArgv("driver", { op: "recoil-p2" }), null);
  for (const bad of [
    null,
    "driver recoil-p2 on",
    ["driver", "recoil-p2", "on", "--path"],
    ["driver", "recoil-p2", "yes"],
    ["driver", "recoil", "on"],
    ["driver", "recoil-p2", true],
    ["recoil-p2", "on"],
  ]) {
    assert.equal(driverRecoilP2Argv(bad), null);
  }
  const argv = driverRecoilP2Argv(["driver", "recoil-p2", "off"]);
  assert.equal(JSON.stringify(argv).includes(" "), false);
});

test("driver recoil on and off stay on a fixed argv list", () => {
  assert.deepEqual(driverRecoilArgv(["driver", "recoil", "on"]), TIMEOUT.concat(["driver", "recoil", "on"]));
  assert.deepEqual(driverRecoilArgv(["driver", "recoil", "off"]), TIMEOUT.concat(["driver", "recoil", "off"]));
  assert.equal(Array.isArray(driverRecoilArgv(["driver", "recoil", "on"])), true);
  assert.equal(typeof driverRecoilArgv(["driver", "recoil", "on"]), "object");
  for (const bad of [
    null,
    "driver recoil on",
    ["driver", "recoil", "on", "--path"],
    ["driver", "recoil", "yes"],
    ["driver", "recoil", "on\n"],
    ["driver", "start"],
    ["recoil", "on"],
    ["driver", "recoil", true],
  ]) {
    assert.equal(driverRecoilArgv(bad), null);
  }
});

test("a failed driver command survives the following status read", () => {
  const failed = settleStatusError({
    kind: "command",
    exitCode: 1,
    exitStatus: 0,
    capped: false,
    parsedOk: false,
    errText: "driver folder was not found",
    driverCommand: true,
    holdDriverError: false,
    statusError: "",
  });
  assert.equal(failed.applyStatus, false);
  assert.equal(failed.holdDriverError, true);
  assert.equal(failed.statusError, "driver folder was not found");

  const status = settleStatusError({
    kind: "status",
    exitCode: 0,
    exitStatus: 0,
    capped: false,
    parsedOk: true,
    errText: "",
    driverCommand: false,
    holdDriverError: failed.holdDriverError,
    statusError: failed.statusError,
  });
  assert.equal(status.applyStatus, true);
  assert.equal(status.holdDriverError, true);
  assert.equal(status.statusError, "driver folder was not found");

  const stripped = settleStatusError({
    kind: "command",
    exitCode: 1,
    exitStatus: 0,
    capped: false,
    parsedOk: false,
    errText: "<img src=x>",
    driverCommand: true,
    holdDriverError: false,
    statusError: "",
  });
  assert.equal(stripped.holdDriverError, true);
  assert.equal(stripped.statusError.includes("<"), false);
  assert.equal(stripped.statusError.includes(">"), false);
  assert.equal(stripped.statusError, "img src=x");

  const blank = settleStatusError({
    kind: "command",
    exitCode: 1,
    exitStatus: 0,
    driverCommand: true,
    errText: "<>&",
  });
  assert.equal(blank.statusError, "AimBorder command failed.");
  assert.equal(blank.holdDriverError, true);
});

test("other command results keep the previous status-error behavior", () => {
  const failed = settleStatusError({
    kind: "command",
    exitCode: 1,
    exitStatus: 0,
    capped: false,
    parsedOk: false,
    errText: "bad preset",
    driverCommand: false,
    holdDriverError: false,
    statusError: "",
  });
  assert.equal(failed.holdDriverError, false);
  assert.equal(failed.statusError, "bad preset");
  assert.equal(failed.applyStatus, false);

  const status = settleStatusError({
    kind: "status",
    exitCode: 0,
    exitStatus: 0,
    capped: false,
    parsedOk: true,
    driverCommand: false,
    holdDriverError: failed.holdDriverError,
    statusError: failed.statusError,
  });
  assert.equal(status.applyStatus, true);
  assert.equal(status.holdDriverError, false);
  assert.equal(status.statusError, "");

  const succeeded = settleStatusError({
    kind: "command",
    exitCode: 0,
    exitStatus: 0,
    driverCommand: true,
    holdDriverError: true,
    statusError: "driver folder was not found",
  });
  assert.equal(succeeded.statusError, "");
  assert.equal(succeeded.holdDriverError, false);
  assert.equal(succeeded.applyStatus, false);

  const timedOut = settleStatusError({
    kind: "status",
    exitCode: 124,
    exitStatus: 0,
    holdDriverError: true,
    statusError: "driver folder was not found",
  });
  assert.equal(timedOut.statusError, "AimBorder timed out.");
  assert.equal(timedOut.holdDriverError, false);

  const unreadable = settleStatusError({
    kind: "status",
    exitCode: 0,
    exitStatus: 0,
    capped: false,
    parsedOk: false,
    holdDriverError: true,
    statusError: "driver folder was not found",
  });
  assert.equal(unreadable.statusError, "Could not read AimBorder status.");
  assert.equal(unreadable.holdDriverError, false);

  const oversized = settleStatusError({
    kind: "status",
    exitCode: 0,
    exitStatus: 0,
    capped: true,
    holdDriverError: true,
    statusError: "driver folder was not found",
  });
  assert.equal(oversized.statusError, "AimBorder status was too large.");
  assert.equal(oversized.holdDriverError, false);

  const dismissed = dismissHeldDriverError(true, "driver folder was not found");
  assert.equal(dismissed.holdDriverError, false);
  assert.equal(dismissed.statusError, "");
  const kept = dismissHeldDriverError(false, "AimBorder timed out.");
  assert.equal(kept.holdDriverError, false);
  assert.equal(kept.statusError, "AimBorder timed out.");
});

test("marker reports wait until aimborder status succeeds and stop when it is missing", () => {
  assert.equal(shouldPublishMarker(false, true), true);
  assert.equal(shouldPublishMarker(true, true), false);
  assert.equal(shouldPublishMarker(false, false), false);
  assert.equal(shouldPublishMarker(true, false), false);
  assert.equal(shouldPublishMarker(undefined, true), false);
});

test("clampWidth keeps primary and outer widths inside the CLI ranges", () => {
  assert.equal(clampWidth("primary", 0), 0.5);
  assert.equal(clampWidth("primary", -1), 0.5);
  assert.equal(clampWidth("primary", 2), 2);
  assert.equal(clampWidth("primary", 0.5), 0.5);
  assert.equal(clampWidth("primary", 10), 10);
  assert.equal(clampWidth("primary", 99), 10);
  assert.equal(clampWidth("primary", "3.24"), 3.2);
  assert.equal(clampWidth("primary", "nope"), null);
  assert.equal(clampWidth("primary", "-1"), null);
  assert.equal(clampWidth("outer", -1), 0);
  assert.equal(clampWidth("outer", 0), 0);
  assert.equal(clampWidth("outer", 3), 3);
  assert.equal(clampWidth("outer", 10.04), 10);
  assert.equal(clampWidth("outer", "4"), 4);
  assert.equal(clampWidth("image", 1), null);
  assert.equal(clampWidth("primary", null), null);
});
