"use strict";

// Pure helpers for the AimBorder bar widget. No QML imports.
// Node tests load this file through module.exports. Quickshell imports
// the top-level functions. Nothing here reads the environment or spawns.

var MAX_STATUS_BYTES = 65536;
var NAME_RE = /^[A-Za-z0-9._-]{1,64}$/;
var MONITOR_RE = /^[A-Za-z0-9._:-]{1,64}$/;
var COLOR_RE = /^#[0-9A-Fa-f]{6}$/;
var DECIMAL_RE = /^[0-9]+(\.[0-9]+)?$/;
var TIMEOUT_PREFIX = ["/usr/bin/timeout", "-k", "2", "5", "aimborder"];
var SIMPLE_COMMANDS = {
  toggle: true,
  cycle: true,
  show: true,
  hide: true,
  reload: true
};
var MAX_NAMES = 32;

function isValidName(name) {
  if (typeof name !== "string") return false;
  if (name.length < 1 || name.length > 64) return false;
  if (name.charAt(0) === "-") return false;
  return NAME_RE.test(name);
}

function utf8ByteLength(text) {
  var bytes = 0;
  for (var i = 0; i < text.length; i++) {
    var code = text.charCodeAt(i);
    if (code >= 0xD800 && code <= 0xDBFF) {
      bytes += 4;
      i += 1;
    } else if (code <= 0x7F) {
      bytes += 1;
    } else if (code <= 0x7FF) {
      bytes += 2;
    } else {
      bytes += 3;
    }
    if (bytes > MAX_STATUS_BYTES) return bytes;
  }
  return bytes;
}

function clampWidth(which, value) {
  var min;
  if (which === "primary") min = 0.5;
  else if (which === "outer") min = 0;
  else return null;

  var n;
  if (typeof value === "number") n = value;
  else if (typeof value === "string" && DECIMAL_RE.test(value)) n = Number(value);
  else return null;
  if (!isFinite(n)) return null;

  var clamped = Math.min(10, Math.max(min, n));
  var rounded = Math.round(clamped * 10) / 10;
  if (rounded < min) rounded = min;
  if (rounded > 10) rounded = 10;
  return rounded;
}

function asBool(value, fallback) {
  return typeof value === "boolean" ? value : fallback;
}

function asAspect(value) {
  return value === "16:9" || value === "4:3" ? value : "16:9";
}

function asColor(value, fallback) {
  return typeof value === "string" && COLOR_RE.test(value) ? value : fallback;
}

function asNameOrNull(value) {
  return isValidName(value) ? value : null;
}

function asMonitor(value) {
  return typeof value === "string" && MONITOR_RE.test(value) ? value : "focused";
}

function asNameList(value) {
  if (!Array.isArray(value)) return [];
  var out = [];
  var seen = {};
  for (var i = 0; i < value.length; i++) {
    var name = value[i];
    if (!isValidName(name) || seen[name]) continue;
    seen[name] = true;
    out.push(name);
    if (out.length >= MAX_NAMES) break;
  }
  return out;
}

function asImagePath(value) {
  if (value === null || typeof value === "undefined") return null;
  if (typeof value !== "string") return null;
  if (value.length < 1 || value.length > 4096) return null;
  if (/[\u0000-\u001F\u007F<>&]/.test(value)) return null;
  return value;
}

function widthOrDefault(which, value, fallback) {
  var width = clampWidth(which, value);
  return width === null ? fallback : width;
}

function plainSnippet(value) {
  if (typeof value !== "string") return "";
  var out = "";
  for (var i = 0; i < value.length; i++) {
    var code = value.charCodeAt(i);
    if (code < 32 || code === 127) {
      if (out.length > 0 && out.charAt(out.length - 1) !== " ") out += " ";
      continue;
    }
    var ch = value.charAt(i);
    if (ch === "<" || ch === ">" || ch === "&") continue;
    out += ch;
    if (out.length >= 240) break;
  }
  return out;
}

function emptyDriver() {
  return {
    supported: false,
    state: "",
    autostart: false,
    message: "",
    recoil_supported: false,
    recoil: false,
    recoil_p2_supported: false,
    recoil_p2: false
  };
}

function parseDriver(value) {
  if (typeof value === "undefined") return emptyDriver();
  if (value === null || typeof value !== "object" || Array.isArray(value)) return emptyDriver();
  var state = value.state;
  if (state !== "stopped" && state !== "running" && state !== "calibrating" && state !== "unavailable") {
    state = "unavailable";
  }
  return {
    supported: true,
    state: state,
    autostart: value.autostart === true,
    message: plainSnippet(value.message),
    // null or a missing field means this build does not offer that recoil switch.
    recoil_supported: typeof value.recoil === "boolean",
    recoil: value.recoil === true,
    recoil_p2_supported: typeof value.recoil_p2 === "boolean",
    recoil_p2: value.recoil_p2 === true
  };
}

function driverView(status) {
  if (!status || status.driver_supported !== true) {
    return {
      supported: false,
      line: "This AimBorder build does not report the lightgun driver.",
      message: "",
      autostart: false,
      recoilSupported: false,
      recoil: false,
      recoilP2Supported: false,
      recoilP2: false
    };
  }
  var line = "Driver unavailable.";
  if (status.driver_state === "running") line = "Driver running.";
  else if (status.driver_state === "stopped") line = "Driver stopped.";
  else if (status.driver_state === "calibrating") line = "Driver calibrating.";
  return {
    supported: true,
    line: line,
    message: typeof status.driver_message === "string" ? status.driver_message : "",
    autostart: status.driver_autostart === true,
    recoilSupported: status.driver_recoil_supported === true,
    recoil: status.driver_recoil === true,
    recoilP2Supported: status.driver_recoil_p2_supported === true,
    recoilP2: status.driver_recoil_p2 === true
  };
}

function parseStatusJson(input) {
  if (typeof input !== "string") return { ok: false, error: "malformed" };
  if (utf8ByteLength(input) > MAX_STATUS_BYTES) return { ok: false, error: "oversized" };

  var data;
  try {
    data = JSON.parse(input);
  } catch (e) {
    return { ok: false, error: "malformed" };
  }
  if (data === null || typeof data !== "object" || Array.isArray(data)) {
    return { ok: false, error: "malformed" };
  }
  var driver = parseDriver(data.driver);

  return {
    ok: true,
    status: {
      running: asBool(data.running, false),
      visible: asBool(data.visible, false),
      aspect: asAspect(data.aspect),
      preset: asNameOrNull(data.preset),
      profile: asNameOrNull(data.profile),
      monitor: asMonitor(data.monitor),
      primary_color: asColor(data.primary_color, "#FFFFFF"),
      primary_width: widthOrDefault("primary", data.primary_width, 2),
      outer_enabled: asBool(data.outer_enabled, true),
      outer_color: asColor(data.outer_color, "#000000"),
      outer_width: widthOrDefault("outer", data.outer_width, 3),
      image_path: asImagePath(data.image_path),
      auto_enabled: asBool(data.auto_enabled, false),
      auto_matched: asBool(data.auto_matched, false),
      presets: asNameList(data.presets),
      profiles: asNameList(data.profiles),
      driver_supported: driver.supported,
      driver_state: driver.state,
      driver_autostart: driver.autostart,
      driver_message: driver.message,
      driver_recoil_supported: driver.recoil_supported === true,
      driver_recoil: driver.recoil === true,
      driver_recoil_p2_supported: driver.recoil_p2_supported === true,
      driver_recoil_p2: driver.recoil_p2 === true
    }
  };
}

function formatWidth(which, value) {
  var width = clampWidth(which, value);
  if (width === null) return null;
  return width.toFixed(1);
}

// A failed driver command stays visible across the status read that follows
// it. The next command replaces that line. Opening the panel clears a held
// driver error and leaves every other error for the status read to settle.
function settleStatusError(input) {
  var kind = input && input.kind;
  var exitCode = input ? input.exitCode : 0;
  var exitStatus = input ? input.exitStatus : 0;
  var capped = !!(input && input.capped);
  var parsedOk = !!(input && input.parsedOk);
  var driverCommand = !!(input && input.driverCommand);
  var hold = !!(input && input.holdDriverError);
  var previous = input && typeof input.statusError === "string" ? input.statusError : "";

  if (kind === "status" && exitCode === 0 && !capped) {
    if (parsedOk) {
      return {
        statusError: hold ? previous : "",
        holdDriverError: hold,
        applyStatus: true
      };
    }
    return {
      statusError: "Could not read AimBorder status.",
      holdDriverError: false,
      applyStatus: false
    };
  }
  if (capped && kind === "status") {
    return {
      statusError: "AimBorder status was too large.",
      holdDriverError: false,
      applyStatus: false
    };
  }
  if (exitCode === 124) {
    return {
      statusError: "AimBorder timed out.",
      holdDriverError: false,
      applyStatus: false
    };
  }
  if (exitCode !== 0 || exitStatus !== 0) {
    var detail = plainSnippet(input ? input.errText : "");
    return {
      statusError: detail !== "" ? detail : "AimBorder command failed.",
      holdDriverError: kind === "command" && driverCommand,
      applyStatus: false
    };
  }
  return {
    statusError: "",
    holdDriverError: false,
    applyStatus: false
  };
}

function dismissHeldDriverError(hold, error) {
  if (hold === true) return { holdDriverError: false, statusError: "" };
  return {
    holdDriverError: false,
    statusError: typeof error === "string" ? error : ""
  };
}

// Marker reports call aimborder. Skip them until a status call has shown
// the program is present, and keep skipping while it is missing.
function shouldPublishMarker(missingBinary, statusReady) {
  return missingBinary === false && statusReady === true;
}

function buildArgv(action, extra) {
  if (action === "status") return TIMEOUT_PREFIX.concat(["status", "--json"]);
  if (SIMPLE_COMMANDS[action] === true) return TIMEOUT_PREFIX.concat([action]);

  if (action === "driver") {
    var op = extra && extra.op;
    if (op === "start" || op === "stop" || op === "calibrate" || op === "status") {
      return TIMEOUT_PREFIX.concat(["driver", op]);
    }
    if (op === "autostart") {
      if (!extra || (extra.state !== "on" && extra.state !== "off")) return null;
      return TIMEOUT_PREFIX.concat(["driver", "autostart", extra.state]);
    }
    if (op === "recoil") {
      if (!extra || (extra.state !== "on" && extra.state !== "off")) return null;
      return TIMEOUT_PREFIX.concat(["driver", "recoil", extra.state]);
    }
    if (op === "recoil-p2") {
      if (!extra || (extra.state !== "on" && extra.state !== "off" && extra.state !== "toggle")) return null;
      return TIMEOUT_PREFIX.concat(["driver", "recoil-p2", extra.state]);
    }
    return null;
  }

  if (action === "preset" || action === "profile") {
    var name = extra && extra.name;
    if (!isValidName(name)) return null;
    return TIMEOUT_PREFIX.concat([action, name]);
  }

  if (action !== "set" || !extra || typeof extra.key !== "string") return null;

  if (extra.key === "aspect") {
    if (extra.value !== "16:9" && extra.value !== "4:3") return null;
    return TIMEOUT_PREFIX.concat(["set", "--aspect", extra.value]);
  }
  if (extra.key === "auto" || extra.key === "outer-enabled") {
    if (typeof extra.value !== "boolean") return null;
    var flag = extra.key === "auto" ? "--auto" : "--outer-enabled";
    return TIMEOUT_PREFIX.concat(["set", flag, extra.value ? "true" : "false"]);
  }
  if (extra.key === "primary-width" || extra.key === "outer-width") {
    var which = extra.key === "primary-width" ? "primary" : "outer";
    var text = formatWidth(which, extra.value);
    if (text === null || text.charAt(0) === "-") return null;
    var widthFlag = extra.key === "primary-width" ? "--primary-width" : "--outer-width";
    return TIMEOUT_PREFIX.concat(["set", widthFlag, text]);
  }
  return null;
}

// Fixed argv for `aimborder driver recoil on|off`. Anything else is refused.
// The tail is allowlisted again inside buildArgv, then wrapped with timeout.
function driverRecoilArgv(parts) {
  if (!Array.isArray(parts) || parts.length !== 3) return null;
  if (parts[0] !== "driver" || parts[1] !== "recoil") return null;
  if (parts[2] !== "on" && parts[2] !== "off") return null;
  return buildArgv("driver", { op: "recoil", state: parts[2] });
}

// Fixed argv for `aimborder driver recoil-p2 on|off|toggle`.
function driverRecoilP2Argv(parts) {
  if (!Array.isArray(parts) || parts.length !== 3) return null;
  if (parts[0] !== "driver" || parts[1] !== "recoil-p2") return null;
  if (parts[2] !== "on" && parts[2] !== "off" && parts[2] !== "toggle") return null;
  return buildArgv("driver", { op: "recoil-p2", state: parts[2] });
}

// Each helper read is counted in UTF-16 code units before it is kept.
// Exactly STREAM_CAP is kept. One more overflows: both streams are dropped,
// later reads are ignored, and the caller signals the process. A marker run
// counts the same way and stores no text. Finish removes one trailing
// newline from each kept stream. The cap is fixed; a caller cannot raise it.
var STREAM_CAP = 65536;

function beginStream() {
  return { active: true, overflow: false, keep: true, out: "", err: "", outLen: 0, errLen: 0 };
}

function beginMarker() {
  var run = beginStream();
  run.keep = false;
  return run;
}

function takeStream(run, which, chunk) {
  if (!run || run.active !== true || run.overflow === true)
    return false;
  if ((which !== "out" && which !== "err") || typeof chunk !== "string")
    return false;
  var len = which === "out" ? run.outLen : run.errLen;
  var next = len + chunk.length;
  if (next > STREAM_CAP) {
    run.overflow = true;
    run.out = "";
    run.err = "";
    run.outLen = 0;
    run.errLen = 0;
    return true;
  }
  if (which === "out")
    run.outLen = next;
  else
    run.errLen = next;
  if (run.keep !== true)
    return false;
  if (which === "out")
    run.out += chunk;
  else
    run.err += chunk;
  return false;
}

function withoutOneTrailingNewline(text) {
  if (typeof text !== "string" || text.length < 1)
    return "";
  if (text.charAt(text.length - 1) === "\n")
    return text.slice(0, -1);
  return text;
}

function finishStream(run) {
  if (!run || run.active !== true)
    return { text: "", errText: "", capped: false };
  var capped = run.overflow === true;
  var text = capped ? "" : withoutOneTrailingNewline(run.out);
  var errText = capped ? "" : withoutOneTrailingNewline(run.err);
  run.active = false;
  run.out = "";
  run.err = "";
  run.outLen = 0;
  run.errLen = 0;
  return { text: text, errText: errText, capped: capped };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    MAX_STATUS_BYTES: MAX_STATUS_BYTES,
    parseStatusJson: parseStatusJson,
    isValidName: isValidName,
    buildArgv: buildArgv,
    clampWidth: clampWidth,
    plainSnippet: plainSnippet,
    driverView: driverView,
    driverRecoilArgv: driverRecoilArgv,
    driverRecoilP2Argv: driverRecoilP2Argv,
    settleStatusError: settleStatusError,
    dismissHeldDriverError: dismissHeldDriverError,
    shouldPublishMarker: shouldPublishMarker,
    STREAM_CAP: STREAM_CAP,
    beginStream: beginStream,
    beginMarker: beginMarker,
    takeStream: takeStream,
    finishStream: finishStream
  };
}
