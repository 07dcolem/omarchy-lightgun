"use strict";

// Pure helpers for lightgun-relmouse. No QML imports, no process spawn.
// Node tests load this file through module.exports. Quickshell imports
// the top-level functions. Nothing here reads the environment.

var MAX_STATUS_BYTES = 65536;
var TIMEOUT_PREFIX = ["/usr/bin/timeout", "-k", "2", "5", "lightgun-relmouse"];
var STATES = {
  stopped: true,
  starting: true,
  waiting: true,
  active: true,
  error: true
};

function utf8ByteLength(text) {
  var bytes = 0;
  var i;
  for (i = 0; i < text.length; i++) {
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

function plainSnippet(value, limit) {
  var max = typeof limit === "number" && limit > 0 ? limit : 240;
  if (typeof value !== "string") return "";
  var out = "";
  var i;
  for (i = 0; i < value.length; i++) {
    var code = value.charCodeAt(i);
    if (code < 32 || code === 127) {
      if (out.length > 0 && out.charAt(out.length - 1) !== " ") out += " ";
      continue;
    }
    var ch = value.charAt(i);
    if (ch === "<" || ch === ">" || ch === "&") continue;
    out += ch;
    if (out.length >= max) break;
  }
  return out;
}

function asBool(value, fallback) {
  return typeof value === "boolean" ? value : fallback;
}

function asOptionalText(value, limit) {
  if (value === null || typeof value === "undefined") return null;
  if (typeof value !== "string") return null;
  var text = plainSnippet(value, limit);
  return text === "" ? null : text;
}

function asRequiredText(value, limit) {
  if (typeof value !== "string") return "";
  return plainSnippet(value, limit);
}

function isInt(value) {
  return typeof value === "number" && isFinite(value) && Math.floor(value) === value;
}

function asPid(value) {
  if (value === null || typeof value === "undefined") return null;
  if (!isInt(value)) return null;
  if (value < 2 || value > 4294967295) return null;
  return value;
}

function asState(value) {
  return STATES[value] === true ? value : "error";
}

function asRect(value) {
  if (value === null || typeof value === "undefined") return null;
  if (typeof value !== "object" || Array.isArray(value)) return null;
  if (!isInt(value.x) || value.x < -2147483648 || value.x > 2147483647) return null;
  if (!isInt(value.y) || value.y < -2147483648 || value.y > 2147483647) return null;
  if (!isInt(value.width) || value.width < 0 || value.width > 4294967295) return null;
  if (!isInt(value.height) || value.height < 0 || value.height > 4294967295) return null;
  return { x: value.x, y: value.y, width: value.width, height: value.height };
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

  var lastError = asOptionalText(data.last_error, 240);
  return {
    ok: true,
    status: {
      running: asBool(data.running, false),
      pid: asPid(data.pid),
      state: asState(data.state),
      grabbed: asBool(data.grabbed, false),
      device_name: asOptionalText(data.device_name, 128),
      device_path: asOptionalText(data.device_path, 240),
      virtual_name: asRequiredText(data.virtual_name, 128),
      target_rect: asRect(data.target_rect),
      flat_accel_applied: asBool(data.flat_accel_applied, false),
      last_error: lastError,
      config_path: asRequiredText(data.config_path, 240)
    }
  };
}

function statusLine(status) {
  if (!status) return "Waiting for lightgun-relmouse status.";
  if (status.state === "active") {
    if (status.grabbed === true && typeof status.device_name === "string" && status.device_name !== "") {
      return "Relative mouse mode is active (grabbed " + status.device_name + ").";
    }
    return "Relative mouse mode is active.";
  }
  if (status.state === "waiting") return "Waiting for a lightgun device.";
  if (status.state === "stopped") return "Relative mouse mode is stopped.";
  if (status.state === "starting") return "Relative mouse mode is starting.";
  if (status.state === "error") {
    if (typeof status.last_error === "string" && status.last_error !== "") {
      return "Relative mouse mode error: " + status.last_error;
    }
    return "Relative mouse mode hit an error.";
  }
  return "Relative mouse mode status is unknown.";
}

function isEngaged(status) {
  if (!status) return false;
  if (status.running === true) return true;
  return status.state === "active" || status.state === "starting" || status.state === "waiting";
}

function sameArgv(left, right) {
  if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return false;
  var i;
  for (i = 0; i < left.length; i++) {
    if (left[i] !== right[i]) return false;
  }
  return true;
}

function buildArgv(action) {
  if (arguments.length !== 1) return null;
  if (action === "status") return TIMEOUT_PREFIX.concat(["status", "--json"]);
  if (action === "toggle") return TIMEOUT_PREFIX.concat(["toggle", "--json"]);
  return null;
}

function acceptedArgv(argv) {
  return sameArgv(argv, buildArgv("status")) || sameArgv(argv, buildArgv("toggle"));
}

// startup and panel refresh a tool that is already present.
// retry is the only probe after a missing result.
// timer never probes. command-done refreshes a tool that is still present.
function shouldProbe(missing, reason) {
  if (reason === "timer") return false;
  if (reason === "retry") return true;
  if (reason === "startup" || reason === "panel" || reason === "command-done") {
    return missing !== true;
  }
  return false;
}

function settleStatusError(input) {
  var kind = input && input.kind;
  var exitCode = input ? input.exitCode : 0;
  var exitStatus = input ? input.exitStatus : 0;
  var capped = !!(input && input.capped);
  var parsedOk = !!(input && input.parsedOk);

  if ((kind === "status" || kind === "command") && exitCode === 0 && !capped) {
    if (kind === "status" && !parsedOk) {
      return {
        statusError: "Could not read lightgun-relmouse status.",
        applyStatus: false
      };
    }
    return {
      statusError: "",
      applyStatus: parsedOk
    };
  }
  if (capped) {
    return {
      statusError: "lightgun-relmouse output was too large.",
      applyStatus: false
    };
  }
  if (exitCode === 124) {
    return {
      statusError: "lightgun-relmouse timed out.",
      applyStatus: false
    };
  }
  if (exitCode !== 0 || exitStatus !== 0) {
    var detail = plainSnippet(input ? input.errText : "");
    return {
      statusError: detail !== "" ? detail : "lightgun-relmouse command failed.",
      applyStatus: false
    };
  }
  return {
    statusError: "",
    applyStatus: false
  };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    MAX_STATUS_BYTES: MAX_STATUS_BYTES,
    TIMEOUT_PREFIX: TIMEOUT_PREFIX,
    parseStatusJson: parseStatusJson,
    statusLine: statusLine,
    isEngaged: isEngaged,
    buildArgv: buildArgv,
    acceptedArgv: acceptedArgv,
    shouldProbe: shouldProbe,
    settleStatusError: settleStatusError,
    plainSnippet: plainSnippet
  };
}
