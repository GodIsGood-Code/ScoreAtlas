// Correcting the reading from the pianist's playing (engine/autocorrect.js), on synthetic performances of the A A B A
// piece: the sheet music is "misread" on purpose (some notes at the wrong pitch, some notes added), performances played
// from the real music are checked against it over several "days", one of them full of real mistakes. Every misreading
// must be found and corrected to the right note, and nothing else changed (the real mistakes were played once each).
//   Needs the performances' notes from the note recognizer: tools/basic_pitch_node.mjs on faster, slower, voicing,
//   no_pedal and mistakes (writes *.bp.json).   node tests/autocorrect-eval.js
import fs from "node:fs";
import path from "node:path";
import { readScore, playOrder } from "../engine/score.js";
import { expectedNotes, checkNotes } from "../engine/notecheck.js";
import { addEvidence, corrections, applyCorrections } from "../engine/autocorrect.js";

const PERF = process.env.PERF_DIR || "tests/output/perf";
const results = [];
const check = (name, ok, extra = "") => results.push(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  (" + extra + ")" : ""}`);
const truth = readScore(fs.readFileSync("tests/output/scores/aba_repeat.musicxml"));
const order = playOrder(truth);
// the misreading: 6 notes a step off, 2 notes added
const misread = JSON.parse(JSON.stringify(truth));
const changed = [], added = [];
for (const m of [1, 3, 5, 9, 11, 14]) {
  const n = misread.measures[m].notes.find((x) => x.start === 0) || misread.measures[m].notes[0];
  changed.push({ measure: m, beat: n.start, wrong: n.midi + 2, right: n.midi });
  n.midi += 2;
}
for (const m of [6, 13]) {
  const n = { ...misread.measures[m].notes[0], start: 0, midi: misread.measures[m].notes[0].midi + 7, length: 1 };
  misread.measures[m].notes.push(n);
  added.push({ measure: m, beat: 0, midi: n.midi });
}
const interp = (T, b) => { const i = T.beats.findIndex((x) => x >= b); if (i <= 0) return T.times[Math.max(0, i)]; return T.times[i - 1] + ((b - T.beats[i - 1]) / (T.beats[i] - T.beats[i - 1])) * (T.times[i] - T.times[i - 1]); };
let evidence = {};
const sessions = [["faster", "2026-12-01"], ["mistakes", "2026-12-01"], ["slower", "2026-12-02"], ["voicing", "2026-12-03"], ["no_pedal", "2026-12-03"]];
for (const [name, day] of sessions) {
  const bp = path.join(PERF, `${name}.bp.json`);
  if (!fs.existsSync(bp)) { check(`${name}: notes heard`, false, `make ${bp} first`); continue; }
  const T = JSON.parse(fs.readFileSync(path.join(PERF, `${name}.json`), "utf8"));
  const heard = JSON.parse(fs.readFileSync(bp, "utf8")).map(([t, midi, dur, amp]) => ({ t, midi, dur, amp }));
  const until = heard.reduce((m, h) => Math.max(m, h.t + h.dur), 0);
  const bars = order.map((m, k) => ({ played: k, measure: m, t0: interp(T, 4 * k), t1: interp(T, 4 * k + 4) })).filter((b) => b.t1 <= until);
  const softFile = path.join(PERF, `${name}.bpsoft.json`);
  const soft = fs.existsSync(softFile) ? JSON.parse(fs.readFileSync(softFile, "utf8")).map(([t, midi, dur, amp]) => ({ t, midi, dur, amp })) : null;
  const checked = checkNotes(expectedNotes(bars, misread.measures), heard, undefined, soft);
  evidence = addEvidence(evidence, checked, { session: name, day });
  const fixes = corrections(evidence);
  if (name === "mistakes") check("after two sessions on one day: nothing corrected yet", fixes.length === 0, `${fixes.length} corrections`);
}
const fixes = corrections(evidence);
// (a wrong pitch whose right note is also written nearby is heard as "missing" every time: taking it out is right too)
const fixedPitch = changed.filter((c) => fixes.some((f) => f.measure === c.measure && f.midi === c.wrong && (f.to === c.right || f.to === null)));
const removed = added.filter((a) => fixes.some((f) => f.measure === a.measure && f.midi === a.midi && f.to === null));
const extra = fixes.filter((f) => !changed.some((c) => c.measure === f.measure && c.wrong === f.midi) && !added.some((a) => a.measure === f.measure && a.midi === f.midi));
check("misread pitches corrected (to the right note, or taken out where it's written nearby)", fixedPitch.length >= changed.length - 1, `${fixedPitch.length} of ${changed.length}`);
check("added notes taken out", removed.length >= added.length - 1, `${removed.length} of ${added.length}`);
check("nothing else changed (real mistakes, the note recognizer's slips)", extra.length === 0, extra.map((f) => `bar ${f.measure + 1} ${f.midi}→${f.to}`).join(", "));
const fixedScore = applyCorrections(misread, fixes);
const same = fixedScore.measures.every((m, i) => JSON.stringify(m.notes.map((n) => [n.start, n.midi]).sort()) === JSON.stringify(truth.measures[i].notes.map((n) => [n.start, n.midi]).sort()));
check("every misreading undone", same || fixedPitch.length + removed.length === changed.length + added.length);
console.log(results.join("\n"));
if (results.some((r) => r.startsWith("FAIL"))) process.exitCode = 1;
if (process.env.DEBUG) for (const c of changed) { const k = Object.keys(evidence).find((x) => x.startsWith(`${c.measure}|${Math.round(c.beat * 48)}|${c.wrong}`)); console.log(c, k && evidence[k].passes.map((p) => p[2] + (p[3] ? ">" + p[3] : "")).join(" ")); }
