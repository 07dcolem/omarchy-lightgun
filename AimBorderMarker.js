"use strict";

// Pure helpers for the bar-icon marker. No QML imports, no process spawn.
// Coordinates are global logical pixels. The plugin does not multiply by
// devicePixelRatio; aimborder applies the output scale when it paints.

var TIMEOUT_PREFIX = ["/usr/bin/timeout", "-k", "2", "5", "aimborder"];
var MONITOR_RE = /^[A-Za-z0-9._:-]{1,64}$/;

function validMonitor(name) {
  if (typeof name !== "string") return false;
  if (name.length < 1 || name.length > 64) return false;
  if (name.charAt(0) === "-") return false;
  return MONITOR_RE.test(name);
}

function finite(value) {
  return typeof value === "number" && isFinite(value);
}

function intIn(value, min, max) {
  return finite(value) && Math.floor(value) === value && value >= min && value <= max;
}

// screen: {name, x, y, width, height} in logical pixels.
// point: icon origin inside the bar window's contentItem.
// icon: {width, height}.
// edge: "top", "bottom", "left", or "right".
// windowSize: bar window size. A bottom or right layer does not start at the
// screen origin, so the icon is shifted by the gap above or to the left.
function globalRect(screen, point, icon, edge, windowSize) {
  if (!screen || !point || !icon) return null;
  if (!validMonitor(screen.name)) return null;
  if (!finite(screen.x) || !finite(screen.y)) return null;
  if (!finite(point.x) || !finite(point.y)) return null;
  if (!finite(icon.width) || !finite(icon.height)) return null;
  if (edge !== "top" && edge !== "bottom" && edge !== "left" && edge !== "right") return null;

  var extraX = 0;
  var extraY = 0;
  if (edge === "bottom" && windowSize && finite(windowSize.height) && finite(screen.height)) {
    extraY = Math.max(0, screen.height - windowSize.height);
  } else if (edge === "right" && windowSize && finite(windowSize.width) && finite(screen.width)) {
    extraX = Math.max(0, screen.width - windowSize.width);
  }

  var x = Math.round(screen.x + point.x + extraX);
  var y = Math.round(screen.y + point.y + extraY);
  var w = Math.round(icon.width);
  var h = Math.round(icon.height);
  if (!intIn(x, -100000, 100000) || !intIn(y, -100000, 100000)) return null;
  if (!intIn(w, 1, 512) || !intIn(h, 1, 512)) return null;
  return { monitor: screen.name, x: x, y: y, w: w, h: h };
}

function rectKey(rect) {
  if (!rect || !validMonitor(rect.monitor)) return "";
  return rect.monitor + ":" + rect.x + ":" + rect.y + ":" + rect.w + ":" + rect.h;
}

function markerArgv(action, rect, pid) {
  var prefix = TIMEOUT_PREFIX.slice();
  if (action === "clear") {
    var name = typeof rect === "string" ? rect : rect && rect.monitor;
    if (!validMonitor(name)) return null;
    return prefix.concat(["marker", "clear", "--monitor", name]);
  }
  if (action !== "set" || !rect || !validMonitor(rect.monitor)) return null;
  if (!intIn(rect.x, -100000, 100000) || !intIn(rect.y, -100000, 100000)) return null;
  if (!intIn(rect.w, 1, 512) || !intIn(rect.h, 1, 512)) return null;
  if (!intIn(pid, 2, 4294967295)) return null;
  return prefix.concat([
    "marker",
    "set",
    "--monitor",
    rect.monitor,
    "--x",
    String(rect.x),
    "--y",
    String(rect.y),
    "--width",
    String(rect.w),
    "--height",
    String(rect.h),
    "--pid",
    String(pid)
  ]);
}

// First 4096 characters of /proc/self/status. Pid 0 and 1 are refused.
function parsePid(text) {
  if (typeof text !== "string" || text.length === 0) return 0;
  var slice = text.length > 4096 ? text.slice(0, 4096) : text;
  var lines = slice.split("\n");
  var i;
  for (i = 0; i < lines.length; i++) {
    if (lines[i].indexOf("Pid:") !== 0) continue;
    var rest = lines[i].slice(4).replace(/[ \t]/g, "");
    if (!/^[0-9]+$/.test(rest)) return 0;
    var pid = Number(rest);
    return intIn(pid, 2, 4294967295) ? pid : 0;
  }
  return 0;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    globalRect: globalRect,
    rectKey: rectKey,
    markerArgv: markerArgv,
    parsePid: parsePid,
    validMonitor: validMonitor
  };
}
