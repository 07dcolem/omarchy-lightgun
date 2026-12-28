"use strict";

// Pure helpers for lightgun-relmouse. No QML imports, no process spawn.
// Node tests load this file through module.exports. Quickshell imports
// the top-level functions. Nothing here reads the environment.

var MAX_STATUS_BYTES = 65536;
var MAX_SLOTS = 4;
var TIMEOUT_PREFIX = ["/usr/bin/timeout", "-k", "2", "5", "lightgun-relmouse"];
var HEX_ID_RE = /^[0-9a-fA-F]{1,8}$/;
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

function asMode(value) {
  if (value === null || typeof value === "undefined") return null;
  if (value === "relmouse" || value === "gamepad2p") return value;
  return null;
}

function asHexId(value) {
  if (typeof value !== "string" || !HEX_ID_RE.test(value)) return null;
  return value.toLowerCase();
}

function asSlotState(value) {
  if (value === "active" || value === "waiting" || value === "error" || value === "stopped") return value;
  return "error";
}

function asSlot(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return null;
  var slot = value.slot === "p1" || value.slot === "p2" ? value.slot : "";
  if (slot === "") return null;
  return {
    slot: slot,
    state: asSlotState(value.state),
    device_name: asOptionalText(value.device_name, 128),
    virtual_name: asOptionalText(value.virtual_name, 128),
    vendor_id: asHexId(value.vendor_id),
    product_id: asHexId(value.product_id),
    message: asOptionalText(value.message, 160)
  };
}

function asSlots(value) {
  if (!Array.isArray(value)) return [];
  var out = [];
  var seenP1 = false;
  var seenP2 = false;
  var limit = value.length < MAX_SLOTS ? value.length : MAX_SLOTS;
  var i;
  for (i = 0; i < limit; i++) {
    var slot = asSlot(value[i]);
    if (!slot) continue;
    if (slot.slot === "p1") {
      if (seenP1) continue;
      seenP1 = true;
    } else if (slot.slot === "p2") {
      if (seenP2) continue;
      seenP2 = true;
    }
    out.push(slot);
  }
  return out;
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
      config_path: asRequiredText(data.config_path, 240),
      mode: asMode(data.mode),
      slots: asSlots(data.slots)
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

function cleanHex(value) {
  return typeof value === "string" && /^[0-9a-f]{1,8}$/.test(value) ? value : "";
}

function slotName(slot) {
  var virtualName = plainSnippet(slot && slot.virtual_name, 128);
  if (virtualName !== "") return virtualName;
  return plainSnippet(slot && slot.device_name, 128);
}

function formatSlotLine(slot) {
  if (!slot || (slot.slot !== "p1" && slot.slot !== "p2")) return "";
  var label = slot.slot === "p2" ? "P2" : "P1";
  var state = slot.state;
  if (state !== "active" && state !== "waiting" && state !== "error" && state !== "stopped") state = "error";
  if (state === "waiting") {
    // A waiting slot still names the virtual device it will create. That is
    // not a connected gun, so the line stays the short waiting note.
    var waitingName = plainSnippet(slot.device_name, 128);
    if (waitingName !== "") return label + ": waiting (" + waitingName + ")";
    if (slot.slot === "p2") return "P2: waiting (no second gun)";
    return "P1: waiting (no lightgun)";
  }
  if (state === "active") {
    var vendor = cleanHex(slot.vendor_id);
    var product = cleanHex(slot.product_id);
    var id = vendor !== "" && product !== "" ? vendor + ":" + product : "";
    var name = slotName(slot);
    if (id !== "" && name !== "") return label + ": active (" + id + " -> " + name + ")";
    if (name !== "") return label + ": active (" + name + ")";
    if (id !== "") return label + ": active (" + id + ")";
    return label + ": active";
  }
  if (state === "stopped") return label + ": stopped";
  var message = plainSnippet(slot.message, 160);
  if (message !== "") return label + ": error (" + message + ")";
  return label + ": error";
}

function linesForMode(status) {
  var mode = status && status.mode;
  if (mode !== "relmouse" && mode !== "gamepad2p") return [];
  var wanted = mode === "gamepad2p" ? ["p1", "p2"] : ["p1"];
  var p1 = null;
  var p2 = null;
  var slots = status && Array.isArray(status.slots) ? status.slots : [];
  var i;
  for (i = 0; i < slots.length && i < MAX_SLOTS; i++) {
    var slot = slots[i];
    if (!slot || (slot.slot !== "p1" && slot.slot !== "p2")) continue;
    if (slot.slot === "p1" && !p1) p1 = slot;
    if (slot.slot === "p2" && !p2) p2 = slot;
  }
  var lines = [];
  for (i = 0; i < wanted.length; i++) {
    var id = wanted[i];
    var found = id === "p2" ? p2 : p1;
    if (found) {
      var line = formatSlotLine(found);
      if (line !== "") lines.push(line);
      continue;
    }
    if (id === "p2") {
      lines.push("P2: waiting (no second gun)");
      continue;
    }
    var topState = status.state === "active" || status.state === "stopped" ? status.state : "waiting";
    lines.push(formatSlotLine({
      slot: "p1",
      state: topState,
      device_name: status.device_name,
      virtual_name: null,
      vendor_id: null,
      product_id: null,
      message: null
    }));
  }
  return lines;
}

// Per-gun lines for the running mode. Stopped and older documents with no
// mode return either nothing or one legacy P1 line while the tool is engaged.
function inputStatusLines(status) {
  if (!status) return [];
  if (status.mode === "relmouse" || status.mode === "gamepad2p") return linesForMode(status);
  if (!isEngaged(status)) return [];
  if (status.state === "starting") return ["P1: starting"];
  if (status.state === "waiting") return ["P1: waiting (no lightgun)"];
  if (status.state === "active") {
    var name = plainSnippet(status.device_name, 128);
    if (name === "") name = plainSnippet(status.virtual_name, 128);
    if (name !== "") return ["P1: active (" + name + ")"];
    return ["P1: active"];
  }
  return [];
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

function modeRelmouseCommand() {
  return ["mode", "relmouse"];
}

function modeGamepad2pCommand() {
  return ["mode", "gamepad2p"];
}

function stopCommand() {
  return ["stop"];
}

function toggleCommand() {
  return ["toggle", "--json"];
}

function buildArgv(action) {
  if (arguments.length !== 1) return null;
  if (action === "status") return TIMEOUT_PREFIX.concat(["status", "--json"]);
  if (action === "toggle") return TIMEOUT_PREFIX.concat(toggleCommand());
  if (action === "mode-relmouse") return TIMEOUT_PREFIX.concat(modeRelmouseCommand());
  if (action === "mode-gamepad2p") return TIMEOUT_PREFIX.concat(modeGamepad2pCommand());
  if (action === "stop") return TIMEOUT_PREFIX.concat(stopCommand());
  return null;
}

function acceptedArgv(argv) {
  return sameArgv(argv, buildArgv("status"))
    || sameArgv(argv, buildArgv("toggle"))
    || sameArgv(argv, buildArgv("mode-relmouse"))
    || sameArgv(argv, buildArgv("mode-gamepad2p"))
    || sameArgv(argv, buildArgv("stop"));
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
    formatSlotLine: formatSlotLine,
    inputStatusLines: inputStatusLines,
    isEngaged: isEngaged,
    modeRelmouseCommand: modeRelmouseCommand,
    modeGamepad2pCommand: modeGamepad2pCommand,
    stopCommand: stopCommand,
    toggleCommand: toggleCommand,
    buildArgv: buildArgv,
    acceptedArgv: acceptedArgv,
    shouldProbe: shouldProbe,
    settleStatusError: settleStatusError,
    plainSnippet: plainSnippet
  };
}
