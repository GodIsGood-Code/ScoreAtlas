// Following by notes (1.2): the note belief on the A A B A piece (D.C. al Fine), with notes taken from its own
// written notes as if played at the written pace and heard 1 s late. node tests/notebelief-unit.js
import fs from "node:fs";
import { readScore } from "../engine/score.js";
import { scoreSection } from "../engine/scorelesson.js";
import { NoteMatcher } from "../engine/notematch.js";
import { NoteBelief, NOTE_BELIEF } from "../engine/notebelief.js";
import { Searcher } from "../engine/search.js";
import { FOLLOW_SETTINGS, flatten } from "../engine/follower.js";

let fails = 0;
const check = (name, ok, detail = "") => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`); };

const score = readScore(fs.readFileSync(new URL("./fixtures/aba_dc.mxl", import.meta.url)));
const sec = scoreSection(score, { sampleRate: 22050, leadBeats: 1 });
const flat = flatten({ version: 2, sections: [sec] });
const settings = { ...FOLLOW_SETTINGS, ...FOLLOW_SETTINGS.score };
const W = sec.written, LAT = 1, STEP = 0.25, RATE = 50;
// the played-order index -> its frames
const firstFrame = (p) => flat.played.indexOf(p);

// A performance: segments { from, to } of played indices (to exclusive), each starting `after` s after the last ends.
// Returns notes [{ t, midi }] and truth(t): the frame being played at time t (-1 when quiet).
function perform(segments) {
  const notes = [], spans = [];
  let at = 0.5;
  for (const { from, to, after = 0 } of segments) {
    at += after;
    const f0 = firstFrame(from), f1 = to >= 32 ? flat.length : firstFrame(to);
    for (let i = 0; i < W.t.length; i++) if (W.frame[i] >= f0 && W.frame[i] < f1) notes.push({ t: at + (W.frame[i] - f0) / RATE, midi: W.midi[i] });
    spans.push({ t0: at, t1: at + (f1 - f0) / RATE, f0 });
    at += (f1 - f0) / RATE;
  }
  notes.sort((a, b) => a.t - b.t);
  const truth = (t) => { for (const s of spans) if (t >= s.t0 && t < s.t1) return s.f0 + Math.round((t - s.t0) * RATE); return -1; };
  return { notes, truth, end: at };
}

// Run the belief over a performance; calls look(t, upTo, belief) after every update step
function run(perf, look, { page = 1, pageAt = null } = {}) {
  const lesson = pageAt ? { ...flat, pageAt } : flat;
  const searcher = new Searcher(lesson, settings);
  const bel = new NoteBelief(searcher, lesson, new NoteMatcher(W), NOTE_BELIEF);
  bel.setPage(page);
  for (let t = STEP; t <= perf.end + LAT; t += STEP) {
    const upTo = t - LAT;
    const playing = perf.truth(upTo) >= 0 ? STEP * RATE : 0;
    const heard = perf.notes.filter((n) => n.t <= upTo);
    bel.hear(heard, upTo, playing);
    look(t, upTo, bel, searcher);
  }
}
const measureAt = (frame) => flat.measure[frame];
const near = (a, b) => a >= 0 && b >= 0 && Math.abs(measureAt(a) - measureAt(b)) <= 1;

// straight through: right (within a bar) once 3 s have been heard
{
  const perf = perform([{ from: 0, to: 32 }]);
  let n = 0, ok = 0; const bad = [];
  run(perf, (t, upTo, bel, s) => {
    const tr = perf.truth(upTo);
    if (upTo < 3.5 || tr < 0) return;
    n++;
    const got = s.endFrame[bel.best().coarse];
    if (near(got, tr)) ok++; else bad.push(`${upTo.toFixed(2)}s m${measureAt(got)} vs m${measureAt(tr)}`);
  });
  check("follows straight playing", n > 50 && ok / n >= 0.95, `${ok}/${n} ${bad.slice(0, 5).join(", ")}`);
}

// a jump from bar 3 to bar 13 (played index 20, in B): right within 3 s of the jump's notes
{
  const perf = perform([{ from: 0, to: 3 }, { from: 20, to: 24 }]);
  let firstRight = null; let jumpT = null;
  run(perf, (t, upTo, bel, s) => {
    const tr = perf.truth(upTo);
    if (tr < 0) return;
    if (flat.played[tr] >= 20 && jumpT === null) jumpT = upTo;
    if (jumpT !== null && firstRight === null && near(s.endFrame[bel.best().coarse], tr)) firstRight = upTo;
  });
  check("finds a jump", jumpT !== null && firstRight !== null && firstRight - jumpT <= 3, `jump ${jumpT} found ${firstRight}`);
}

// a pause, then a restart elsewhere: found within 2 s
{
  const perf = perform([{ from: 0, to: 4 }, { from: 18, to: 22, after: 2 }]);
  let restart = null, found = null;
  run(perf, (t, upTo, bel, s) => {
    const tr = perf.truth(upTo);
    if (tr < 0) return;
    if (flat.played[tr] >= 18 && restart === null) restart = upTo;
    if (restart !== null && found === null && near(s.endFrame[bel.best().coarse], tr)) found = upTo;
  });
  check("a pause makes a restart likely", restart !== null && found !== null && found - restart <= 2, `restart ${restart} found ${found}`);
}

// copies: A is played three times; the last time is shown as page 3 here. A restart into A after a pause picks the
// copy on the page showing.
{
  const pageAt = Int16Array.from(flat.pageAt);
  for (let f = 0; f < flat.length; f++) if (flat.played[f] >= 24) pageAt[f] = 3;
  const perf = perform([{ from: 18, to: 21 }, { from: 2, to: 5, after: 2 }]);
  const pick = (page) => {
    let last = -1;
    run(perf, (t, upTo, bel, s) => { if (perf.truth(upTo) >= 0 && flat.played[perf.truth(upTo)] < 8) last = flat.played[s.endFrame[bel.best().coarse]]; }, { page, pageAt });
    return last;
  };
  const on3 = pick(3), on1 = pick(1);
  check("prefers the page showing for copies", on3 >= 24 && on1 >= 0 && on1 < 24, `page 3 -> played ${on3}, page 1 -> played ${on1}`);
}

console.log(fails ? `${fails} FAILED` : "all passed");
process.exitCode = fails ? 1 : 0;
