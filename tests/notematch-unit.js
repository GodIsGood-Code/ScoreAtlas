// Following by notes (1.2): written notes in score sections, the note matcher. node tests/notematch-unit.js
import fs from "node:fs";
import { readScore, playOrder, timeline } from "../engine/score.js";
import { scoreSection } from "../engine/scorelesson.js";
import { NoteMatcher, MATCH_SETTINGS } from "../engine/notematch.js";
import { Searcher } from "../engine/search.js";
import { FOLLOW_SETTINGS } from "../engine/follower.js";

let fails = 0;
const check = (name, ok, detail = "") => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`); };

const score = readScore(fs.readFileSync(new URL("./fixtures/aba_dc.mxl", import.meta.url)));
const sec = scoreSection(score, { sampleRate: 22050, leadBeats: 1 });
const order = playOrder(score);
const { notes } = timeline(score, order);

// Task 1: written notes follow the played order
{
  const w = sec.written;
  check("written notes exist", !!w && w.t.length > 0);
  if (w) {
    let mono = true, inside = true, playedOk = true;
    const sorted = [...notes].sort((a, b) => a.t0 - b.t0 || a.midi - b.midi);
    for (let i = 0; i < w.t.length; i++) {
      if (i && (w.t[i] < w.t[i - 1] || w.frame[i] < w.frame[i - 1])) mono = false;
      if (w.frame[i] < 0 || w.frame[i] >= sec.length) inside = false;
      if (sec.played[w.frame[i]] !== sorted[i].played) playedOk = false;
    }
    check("written notes in time order", mono);
    check("written notes inside the section", inside);
    check("each note's frame is in its played bar", playedOk);
    check("one entry per note", w.t.length === notes.length, `${w.t.length} vs ${notes.length}`);
  }
}

// Task 2: the note matcher
{
  // made-up music: 24 single notes, all different, 0.2 s apart
  const n = 24, w = { frame: new Int32Array(n), midi: new Uint8Array(n), t: new Float32Array(n) };
  for (let i = 0; i < n; i++) { w.frame[i] = i * 10; w.midi[i] = 48 + ((i * 7) % 24); w.t[i] = i * 0.2; }
  const m = new NoteMatcher(w);
  const heard = (from, to) => { const q = []; for (let i = from; i <= to; i++) q.push({ t: 5 + i * 0.21, midi: w.midi[i] }); return q; };
  const argmin = (row) => { let b = 0; for (let j = 1; j < row.length; j++) if (row[j] < row[b]) b = j; return b; };
  let row = m.row(heard(10, 20));
  check("exact notes end at the right event", argmin(row) === 20 && row[20] === 0, `${argmin(row)} ${row[20]}`);
  let q = heard(10, 20); q[4] = { ...q[4], midi: q[4].midi + 12 };
  row = m.row(q);
  check("an octave off costs half", Math.abs(row[20] - 0.5 / 11) < 1e-9, row[20]);
  q = heard(10, 20); q[4] = { ...q[4], midi: 100 };
  row = m.row(q);
  check("one wrong note in eleven costs 1/11", Math.abs(row[20] - 1 / 11) < 1e-9 && argmin(row) === 20, row[20]);
  check("fewer than 3 notes give no row", m.row(heard(3, 4)) === null);
  // a chord heard note by note (arpeggio) stays on its event
  const c = new NoteMatcher({ frame: Int32Array.from([0, 0, 0, 5, 9]), midi: Uint8Array.from([60, 64, 67, 62, 65]), t: Float32Array.from([0, 0, 0, 0.5, 1]) });
  row = c.row([{ t: 1, midi: 60 }, { t: 1.01, midi: 64 }, { t: 1.02, midi: 67 }, { t: 1.5, midi: 62 }]);
  check("a chord is one event", c.length === 3 && argmin(row) === 1 && row[1] === 0, `${c.length} ${row && [...row]}`);

  // the real section: exact notes of events 10-20 end on event 20 or a written copy of it
  const s = new NoteMatcher(sec.written), E = s.events;
  q = []; for (let j = 10; j <= 20; j++) for (const p of E.pitches[j]) q.push({ t: 3 + j * 0.3, midi: p });
  row = s.row(q);
  const best = Math.min(...row), same = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));
  let copiesOnly = true; for (let j = 0; j < s.length; j++) if (row[j] === best && !same(E.pitches[j], E.pitches[20])) copiesOnly = false;
  check("real section: exact notes end at event 20 or a copy", best === 0 && row[20] === 0 && copiesOnly);

  // byCoarse: each event's coarse place costs at most that event, places before the first event cost 1
  const searcher = new Searcher(sec, { ...FOLLOW_SETTINGS, ...FOLLOW_SETTINGS.score });
  const by = s.byCoarse(row, searcher);
  let ok = by.length === searcher.coarse.length;
  for (let j = 0; j < s.length; j++) if (!(by[searcher.coarseIndex(E.frame[j])] <= row[j])) ok = false;
  for (let c2 = 0; c2 < searcher.coarseIndex(E.frame[0]); c2++) if (by[c2] !== 1) ok = false;
  check("byCoarse maps each event to its coarse place", ok);

  // speed: 60 notes over a concerto-sized piece (5000 events)
  const N = 5000, big = { frame: new Int32Array(N), midi: new Uint8Array(N), t: new Float32Array(N) };
  for (let i = 0; i < N; i++) { big.frame[i] = i * 8; big.midi[i] = 36 + ((i * 7) % 48); big.t[i] = i * 0.15; }
  const bm = new NoteMatcher(big), bq = []; for (let i = 0; i < 60; i++) bq.push({ t: i * 0.04, midi: 36 + ((i * 5) % 48) });
  bm.row(bq);
  const t0 = performance.now(); for (let r = 0; r < 20; r++) bm.row(bq); const ms = (performance.now() - t0) / 20;
  check("60 notes over 5000 events under 10 ms", ms < 10, `${ms.toFixed(1)} ms`);
  console.log(`      (${ms.toFixed(1)} ms; window ${MATCH_SETTINGS.window} s)`);
}

console.log(fails ? `${fails} FAILED` : "all passed");
process.exitCode = fails ? 1 : 0;
