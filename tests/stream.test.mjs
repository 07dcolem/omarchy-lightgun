import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const {
  STREAM_CAP,
  beginStream,
  beginMarker,
  takeStream,
  finishStream,
  parseStatusJson,
  plainSnippet,
  settleStatusError,
} = require("../AimBorderCli.js");
const {
  parseStatusJson: parseRelStatus,
  plainSnippet: plainRel,
  settleStatusError: settleRel,
} = require("../RelMouseCli.js");

// 0.4.1 joined newline-delimited lines with "\n". A trailing newline did
// not become an extra line, and a final partial line was kept.
function oldJoined(raw) {
  let stored = "";
  let line = "";
  for (const ch of raw) {
    if (ch === "\n") {
      stored += stored.length > 0 ? "\n" + line : line;
      line = "";
      continue;
    }
    line += ch;
  }
  if (line.length > 0)
    stored += stored.length > 0 ? "\n" + line : line;
  return stored;
}

function collect(which, parts, marker) {
  const run = marker ? beginMarker() : beginStream();
  let signals = 0;
  for (const part of parts) {
    if (takeStream(run, which, part) === true)
      signals += 1;
  }
  return { ...finishStream(run), signals };
}

test("text under the cap is kept", () => {
  const ended = collect("out", ["hel", "lo"]);
  assert.equal(ended.capped, false);
  assert.equal(ended.signals, 0);
  assert.equal(ended.text, "hello");
  assert.equal(ended.errText, "");
});

test("exactly the cap is kept and one more overflows", () => {
  assert.equal(STREAM_CAP, 65536);
  const exact = collect("out", ["a".repeat(STREAM_CAP - 3), "aaa"]);
  assert.equal(exact.capped, false);
  assert.equal(exact.signals, 0);
  assert.equal(exact.text, "a".repeat(STREAM_CAP));

  const over = collect("out", ["a".repeat(STREAM_CAP), "b"]);
  assert.equal(over.capped, true);
  assert.equal(over.signals, 1);
  assert.equal(over.text, "");

  const oneChunk = collect("out", ["a".repeat(STREAM_CAP + 1)]);
  assert.equal(oneChunk.capped, true);
  assert.equal(oneChunk.signals, 1);
  assert.equal(oneChunk.text, "");

  const newlineCounts = collect("out", ["a".repeat(STREAM_CAP) + "\n"]);
  assert.equal(newlineCounts.capped, true);
  assert.equal(newlineCounts.text, "");
});

test("overflow drops kept text and later chunks do not ask for another signal", () => {
  const run = beginStream();
  assert.equal(takeStream(run, "out", "kept"), false);
  assert.equal(takeStream(run, "err", "also"), false);
  assert.equal(takeStream(run, "out", "x".repeat(STREAM_CAP)), true);
  assert.equal(run.out, "");
  assert.equal(run.err, "");
  assert.equal(takeStream(run, "out", "later"), false);
  assert.equal(takeStream(run, "err", "nope"), false);
  const ended = finishStream(run);
  assert.equal(ended.capped, true);
  assert.equal(ended.text, "");
  assert.equal(ended.errText, "");
  assert.equal(takeStream(run, "out", "after finish"), false);
});

test("stdout and stderr are counted separately", () => {
  const run = beginStream();
  assert.equal(takeStream(run, "out", "a".repeat(STREAM_CAP)), false);
  assert.equal(takeStream(run, "err", "b".repeat(STREAM_CAP)), false);
  const ended = finishStream(run);
  assert.equal(ended.capped, false);
  assert.equal(ended.text, "a".repeat(STREAM_CAP));
  assert.equal(ended.errText, "b".repeat(STREAM_CAP));

  const overflow = beginStream();
  takeStream(overflow, "out", "kept-out");
  assert.equal(takeStream(overflow, "err", "e".repeat(STREAM_CAP + 1)), true);
  const dropped = finishStream(overflow);
  assert.equal(dropped.capped, true);
  assert.equal(dropped.text, "");
  assert.equal(dropped.errText, "");
});

test("a marker counts each stream and keeps no text", () => {
  const run = beginMarker();
  assert.equal(takeStream(run, "out", "a".repeat(STREAM_CAP)), false);
  assert.equal(run.out, "");
  assert.equal(takeStream(run, "err", "b"), false);
  assert.equal(run.err, "");
  const under = finishStream(run);
  assert.equal(under.capped, false);
  assert.equal(under.text, "");
  assert.equal(under.errText, "");

  const over = beginMarker();
  assert.equal(takeStream(over, "err", "e".repeat(STREAM_CAP)), false);
  assert.equal(over.err, "");
  assert.equal(takeStream(over, "err", "x"), true);
  assert.equal(over.out, "");
  assert.equal(over.err, "");
  assert.equal(takeStream(over, "out", "later"), false);
  const ended = finishStream(over);
  assert.equal(ended.capped, true);
  assert.equal(ended.text, "");
  assert.equal(ended.errText, "");
});

test("one trailing newline is removed and other newlines stay", () => {
  const samples = [
    ["a\nb\nc", "a\nb\nc"],
    ["a\r\nb\r\n", "a\r\nb\r"],
    ["hello\n\nworld\n", "hello\n\nworld"],
    ["\n", ""],
    ["a\n\n", "a\n"],
  ];
  for (const [raw, stored] of samples) {
    assert.equal(collect("out", [raw]).text, stored, JSON.stringify(raw));
    assert.equal(collect("err", [raw]).errText, stored, JSON.stringify(raw));
    for (let i = 0; i <= raw.length; i++) {
      const split = collect("out", [raw.slice(0, i), raw.slice(i)]);
      assert.equal(split.text, stored, `split ${i} of ${JSON.stringify(raw)}`);
      assert.equal(split.capped, false);
    }
  }
});

test("normal status and multi-line errors match the 0.4.1 joined lines", () => {
  const aimRaw = '{"running":true,"visible":false,"aspect":"16:9"}\n';
  const aim = collect("out", [aimRaw.slice(0, 12), aimRaw.slice(12)]);
  assert.equal(aim.text, oldJoined(aimRaw));
  const parsed = parseStatusJson(aim.text);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.status.running, true);
  assert.equal(parsed.status.visible, false);
  assert.deepEqual(parsed, parseStatusJson(oldJoined(aimRaw)));

  const relRaw = JSON.stringify({
    running: false,
    state: "stopped",
    grabbed: false,
    mode: "relmouse",
  }) + "\n";
  const rel = collect("out", [relRaw]);
  assert.equal(rel.text, oldJoined(relRaw));
  const relParsed = parseRelStatus(rel.text);
  assert.equal(relParsed.ok, true);
  assert.equal(relParsed.status.state, "stopped");
  assert.deepEqual(relParsed, parseRelStatus(oldJoined(relRaw)));

  const errRaw = "device busy\nclose the other reader\n";
  const run = beginStream();
  takeStream(run, "err", "device busy\n");
  takeStream(run, "err", "close the other reader\n");
  const ended = finishStream(run);
  assert.equal(ended.errText, oldJoined(errRaw));
  assert.equal(ended.errText, "device busy\nclose the other reader");
  const shown = plainSnippet(ended.errText);
  assert.equal(shown, plainSnippet(oldJoined(errRaw)));
  assert.equal(shown, "device busy close the other reader");
  const aimError = settleStatusError({
    kind: "command",
    exitCode: 1,
    exitStatus: 0,
    capped: ended.capped,
    parsedOk: false,
    errText: ended.errText,
    driverCommand: false,
    holdDriverError: false,
    statusError: "",
  });
  assert.equal(aimError.statusError, shown);
  const relError = settleRel({
    kind: "command",
    exitCode: 1,
    exitStatus: 0,
    capped: ended.capped,
    parsedOk: false,
    errText: ended.errText,
  });
  assert.equal(relError.statusError, plainRel(oldJoined(errRaw)));
});

test("a chunk with no active run is ignored", () => {
  assert.equal(takeStream(null, "out", "x"), false);
  assert.equal(takeStream(undefined, "err", "x"), false);
  const run = beginStream();
  finishStream(run);
  assert.equal(takeStream(run, "out", "late"), false);
  assert.equal(takeStream(run, "out", ""), false);
  assert.equal(takeStream(run, "nope", "abc"), false);
  assert.equal(takeStream(run, "out", 12), false);
  assert.equal(finishStream(run).text, "");
});

test("the cap cannot be raised", () => {
  const run = beginStream();
  assert.equal(takeStream(run, "out", "a".repeat(STREAM_CAP + 1), STREAM_CAP + 1000), true);
  const ended = finishStream(run);
  assert.equal(ended.capped, true);
  assert.equal(ended.text, "");
  const marker = beginMarker();
  assert.equal(takeStream(marker, "err", "m".repeat(STREAM_CAP + 1), 1), true);
  assert.equal(marker.err, "");
  assert.equal(finishStream(marker).capped, true);
});
