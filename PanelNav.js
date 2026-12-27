"use strict";

// Pure keyboard navigation for the Lightgun panel. No QML imports.
// Node tests load this file through module.exports. Quickshell imports
// the top-level functions. Nothing here reads the environment or spawns.
//
// A control is { id, x, y, width, height, visible, enabled, kind, order }.
// kind "stepper" is one stop: horizontal movement adjusts it, and activation
// does not fire. Hidden, disabled, and zero-size controls are not stops.
// Positions are visual. Positive dx moves toward a larger x.

var MAX_CONTROLS = 128;

function isFiniteNumber(value) {
  return typeof value === "number" && isFinite(value);
}

function isNavigable(control) {
  if (!control || typeof control.id !== "string" || control.id.length < 1)
    return false;
  if (control.visible !== true || control.enabled === false)
    return false;
  if (!isFiniteNumber(control.x) || !isFiniteNumber(control.y))
    return false;
  if (!isFiniteNumber(control.width) || !isFiniteNumber(control.height))
    return false;
  if (control.width <= 0 || control.height <= 0)
    return false;
  return true;
}

function normalize(control) {
  return {
    id: control.id,
    x: control.x,
    y: control.y,
    width: control.width,
    height: control.height,
    kind: control.kind === "stepper" ? "stepper" : "button",
    order: isFiniteNumber(control.order) ? control.order : 0
  };
}

function uniqueNavigable(controls) {
  var list = [];
  var seen = {};
  var source = Array.isArray(controls) ? controls : [];
  var i;
  for (i = 0; i < source.length && list.length < MAX_CONTROLS; i++) {
    var control = source[i];
    if (!isNavigable(control) || seen[control.id])
      continue;
    seen[control.id] = true;
    list.push(normalize(control));
  }
  return list;
}

function sameRow(a, b) {
  var top = a.y > b.y ? a.y : b.y;
  var aBottom = a.y + a.height;
  var bBottom = b.y + b.height;
  var bottom = aBottom < bBottom ? aBottom : bBottom;
  var overlap = bottom - top;
  if (overlap <= 0)
    return false;
  var minHeight = a.height < b.height ? a.height : b.height;
  return overlap + 0.001 >= minHeight * 0.5;
}

function groupRows(list) {
  var sorted = list.slice().sort(function(a, b) {
    if (a.y !== b.y)
      return a.y - b.y;
    if (a.x !== b.x)
      return a.x - b.x;
    return a.order - b.order;
  });
  var rows = [];
  var i;
  var r;
  for (i = 0; i < sorted.length; i++) {
    var item = sorted[i];
    var placed = false;
    for (r = 0; r < rows.length; r++) {
      if (sameRow(rows[r][0], item)) {
        rows[r].push(item);
        placed = true;
        break;
      }
    }
    if (!placed)
      rows.push([item]);
  }
  for (r = 0; r < rows.length; r++) {
    rows[r].sort(function(a, b) {
      if (a.x !== b.x)
        return a.x - b.x;
      return a.order - b.order;
    });
  }
  rows.sort(function(a, b) {
    if (a[0].y !== b[0].y)
      return a[0].y - b[0].y;
    return a[0].order - b[0].order;
  });
  return rows;
}

function readingOrder(controls) {
  var rows = groupRows(uniqueNavigable(controls));
  var flat = [];
  var r;
  var c;
  for (r = 0; r < rows.length; r++) {
    for (c = 0; c < rows[r].length; c++)
      flat.push(rows[r][c]);
  }
  return flat;
}

function findById(list, id) {
  if (typeof id !== "string" || id.length < 1)
    return null;
  var i;
  for (i = 0; i < list.length; i++) {
    if (list[i].id === id)
      return list[i];
  }
  return null;
}

function rowIndexOf(rows, id) {
  var r;
  var c;
  for (r = 0; r < rows.length; r++) {
    for (c = 0; c < rows[r].length; c++) {
      if (rows[r][c].id === id)
        return r;
    }
  }
  return -1;
}

function indexInRow(row, id) {
  var i;
  for (i = 0; i < row.length; i++) {
    if (row[i].id === id)
      return i;
  }
  return -1;
}

function centerX(control) {
  return control.x + control.width / 2;
}

function centerY(control) {
  return control.y + control.height / 2;
}

function xOverlap(a, b) {
  var left = a.x > b.x ? a.x : b.x;
  var right = (a.x + a.width) < (b.x + b.width) ? (a.x + a.width) : (b.x + b.width);
  return right > left ? right - left : 0;
}

function centerDist2(a, b) {
  var dx = centerX(a) - centerX(b);
  var dy = centerY(a) - centerY(b);
  return dx * dx + dy * dy;
}

function closerHorizontally(candidate, best, current) {
  var candidateOverlap = xOverlap(candidate, current);
  var bestOverlap = xOverlap(best, current);
  if (candidateOverlap > bestOverlap + 0.5)
    return true;
  if (bestOverlap > candidateOverlap + 0.5)
    return false;
  var candidateDist = Math.abs(centerX(candidate) - centerX(current));
  var bestDist = Math.abs(centerX(best) - centerX(current));
  if (candidateDist < bestDist - 0.5)
    return true;
  if (bestDist < candidateDist - 0.5)
    return false;
  return candidate.order < best.order;
}

function bestInRow(row, current) {
  var best = row[0];
  var i;
  for (i = 1; i < row.length; i++) {
    if (closerHorizontally(row[i], best, current))
      best = row[i];
  }
  return best;
}

function stay(current) {
  return {
    id: current.id,
    adjust: "",
    activate: false,
    cursorActive: true
  };
}

function directionOf(value) {
  if (!isFiniteNumber(value) || value === 0)
    return 0;
  return value > 0 ? 1 : -1;
}

function moveHorizontal(list, current, direction) {
  if (current.kind === "stepper") {
    return {
      id: current.id,
      adjust: direction < 0 ? "decrease" : "increase",
      activate: false,
      cursorActive: true
    };
  }
  var rows = groupRows(list);
  var rowAt = rowIndexOf(rows, current.id);
  if (rowAt < 0)
    return stay(current);
  var row = rows[rowAt];
  var index = indexInRow(row, current.id);
  var next = index + direction;
  if (index < 0 || next < 0 || next >= row.length)
    return stay(current);
  return {
    id: row[next].id,
    adjust: "",
    activate: false,
    cursorActive: true
  };
}

function moveVertical(list, current, direction) {
  var rows = groupRows(list);
  var rowAt = rowIndexOf(rows, current.id);
  if (rowAt < 0)
    return stay(current);
  var next = rowAt + direction;
  if (next < 0 || next >= rows.length)
    return stay(current);
  var target = bestInRow(rows[next], current);
  return {
    id: target.id,
    adjust: "",
    activate: false,
    cursorActive: true
  };
}

function firstControlId(controls) {
  var ordered = readingOrder(controls);
  return ordered.length > 0 ? ordered[0].id : "";
}

function beginCursor(controls) {
  return {
    id: firstControlId(controls),
    adjust: "",
    activate: false,
    cursorActive: true
  };
}

function moveCursor(controls, focusedId, dx, dy) {
  var list = uniqueNavigable(controls);
  var current = findById(list, focusedId);
  if (!current) {
    return {
      id: firstControlId(controls),
      adjust: "",
      activate: false,
      cursorActive: true
    };
  }
  var vertical = directionOf(dy);
  if (vertical !== 0)
    return moveVertical(list, current, vertical);
  var horizontal = directionOf(dx);
  if (horizontal !== 0)
    return moveHorizontal(list, current, horizontal);
  return stay(current);
}

function activationDecision(controls, focusedId, cursorActive, autoRepeat) {
  var id = typeof focusedId === "string" ? focusedId : "";
  if (autoRepeat === true || cursorActive !== true) {
    return { id: id, adjust: "", activate: false, cursorActive: cursorActive === true };
  }
  var current = findById(uniqueNavigable(controls), id);
  if (!current || current.kind === "stepper") {
    return {
      id: current ? current.id : "",
      adjust: "",
      activate: false,
      cursorActive: true
    };
  }
  return { id: current.id, adjust: "", activate: true, cursorActive: true };
}

function validRect(rect) {
  if (!rect)
    return null;
  if (!isFiniteNumber(rect.x) || !isFiniteNumber(rect.y))
    return null;
  if (!isFiniteNumber(rect.width) || !isFiniteNumber(rect.height))
    return null;
  if (rect.width <= 0 || rect.height <= 0)
    return null;
  return {
    id: "",
    x: rect.x,
    y: rect.y,
    width: rect.width,
    height: rect.height,
    kind: "button",
    order: -1
  };
}

function closerToRect(candidate, best, anchor) {
  var candidateRow = sameRow(candidate, anchor);
  var bestRow = sameRow(best, anchor);
  if (candidateRow !== bestRow)
    return candidateRow;
  var candidateDist = centerDist2(candidate, anchor);
  var bestDist = centerDist2(best, anchor);
  if (candidateDist < bestDist - 0.5)
    return true;
  if (bestDist < candidateDist - 0.5)
    return false;
  return candidate.order < best.order;
}

function retainCursor(controls, focusedId, lastRect, cursorActive) {
  if (cursorActive !== true) {
    return { id: "", adjust: "", activate: false, cursorActive: false };
  }
  var list = uniqueNavigable(controls);
  if (findById(list, focusedId)) {
    return { id: focusedId, adjust: "", activate: false, cursorActive: true };
  }
  if (list.length === 0)
    return { id: "", adjust: "", activate: false, cursorActive: true };
  var anchor = validRect(lastRect);
  if (!anchor)
    return beginCursor(controls);
  var best = list[0];
  var i;
  for (i = 1; i < list.length; i++) {
    if (closerToRect(list[i], best, anchor))
      best = list[i];
  }
  return { id: best.id, adjust: "", activate: false, cursorActive: true };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    readingOrder: readingOrder,
    beginCursor: beginCursor,
    moveCursor: moveCursor,
    activationDecision: activationDecision,
    retainCursor: retainCursor
  };
}
