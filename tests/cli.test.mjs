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
