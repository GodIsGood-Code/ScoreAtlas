// Learn from my playing, on synthetic performances of the A A B A piece (sheet music, no teaching):
//   two sessions are followed and learned from (faster, then slower), every learned passage is checked against the
//   performances' own beat times (a passage learned at the wrong bars fails), A's three identical copies must never be
//   learned (the look-alike guard), then other performances are followed with the learned sections: page turns must stay
//   on time with no stray turns.
//   Needs the files of score-eval.js (see its top).   node tests/learn-eval.js
import fs from "node:fs";
import path from "node:path";
import { featuresOf } from "./engine-eval.js";
import { readScore, playOrder } from "../engine/score.js";
import { scoreSection } from "../engine/scorelesson.js";
import { Follower, FOLLOW_SETTINGS } from "../engine/follower.js";
import { PracticeLog } from "../engine/practice.js";
import { candidates, learn, barsOf } from "../engine/learn.js";

const PERF = process.env.PERF_DIR || "tests/output/perf";
const SCORES = process.env.SCORES_DIR || "tests/output/scores";
const results = [];
const check = (name, ok, extra = "") => results.push(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  (" + extra + ")" : ""}`);
const interp = (xs, ys, x) => {
  if (x <= xs[0]) return ys[0];
  const i = xs.findIndex((v) => v >= x);
  if (i < 0) return ys[ys.length - 1];
  return ys[i - 1] + ((x - xs[i - 1]) / (xs[i] - xs[i - 1])) * (ys[i] - ys[i - 1]);
};
const beatAt = (T, t) => interp(T.times, T.beats, t);

for (const file of ["aba_repeat.musicxml", "omr/aba_repeat.mxl"]) {
  const score = readScore(fs.readFileSync(path.join(SCORES, file)));
  const order = playOrder(score);
  const sec = scoreSection(score);
  sec.order = order;
  const measures = barsOf(sec, score.measures.map((m) => ({ quarters: m.quarters })));
  let pending = [], learned = [], wrong = 0, inA = 0, total = 0;
  for (const take of ["faster", "slower", "pause"]) {
    const T = JSON.parse(fs.readFileSync(path.join(PERF, take + ".json"), "utf8"));
    const fol = new Follower({ version: 2, sections: [sec, ...learned] }, { page: 1 });
    const log = new PracticeLog(fol.lesson, order, score.measures, (f, j) => fol.cost(f, j));
    for (const f of featuresOf(path.join(PERF, take + ".wav"))) {
      fol.push(f);
      const sure = fol.status === "following" && !fol.unsure;
      log.record(f, sure ? fol.position : -1, fol.moves || 0);
    }
    const fresh = candidates(log, sec, order, measures, FOLLOW_SETTINGS);
    for (const c of fresh) {
      total++;
      // every frame's bar against the performance's own beats (played bar = beat / 4), within one bar
      let bad = 0;
      for (let k = 0; k < c.played.length; k += 10) {
        const bar = Math.floor(beatAt(T, c.t0 + k / 50) / 4);
        if (Math.abs(bar - c.played[k]) > 1) bad++;
      }
      if (bad) wrong++;
      // inside one of A's three identical copies (played bars 0–7, 8–15, 24–31): could be any of them
      if ([[0, 7], [8, 15], [24, 31]].some(([a, b]) => c.played0 >= a && c.played1 <= b)) inA++;
    }
    const r = learn({ fresh, pending, learned, order, measures, settings: FOLLOW_SETTINGS });
    pending = r.pending;
    learned = r.sections;
  }
  check(`${file}: no candidate at the wrong bars`, wrong === 0, `${total} candidates, ${wrong} wrong`);
  check(`${file}: a passage inside one of A's identical copies never becomes a candidate`, inA === 0, `${inA} in A`);
  check(`${file}: something was learned (B, heard in three takes)`, learned.length > 0, learned.map((s) => `bars ${s.bars[0] + 1}–${s.bars[1] + 1}, ${(s.length / 50).toFixed(1)} s`).join("; "));
  // follow other performances with the learned sections
  for (const live of ["voicing", "mistakes", "no_pedal"]) {
    const T = JSON.parse(fs.readFileSync(path.join(PERF, live + ".json"), "utf8"));
    const expected = [64, 96].map((b, i) => ({ t: interp(T.beats, T.times, b), page: [2, 3][i] }));
    const changes = [];
    let now = 0;
    const fol = new Follower({ version: 2, sections: [sec, ...learned] }, { page: 1, onTurn: (page, why) => changes.push({ t: now, page, why }) });
    for (const f of featuresOf(path.join(PERF, live + ".wav"))) { now = f.time; fol.push(f); }
    const errs = expected.map(({ t, page }) => { const hit = changes.find((c) => c.page === page && c.t >= t - 2.6 && c.t <= t + 0.3); return hit ? hit.t - t : null; });
    const extra = changes.filter((c) => !expected.some(({ t, page }) => c.page === page && c.t >= t - 2.6 && c.t <= t + 0.3));
    check(`${file} / ${live} with what was learned: page turns on time`, errs.every((e) => e !== null) && !extra.length,
      `${errs.map((e) => (e === null ? "missed" : `${e >= 0 ? "+" : ""}${e.toFixed(2)}s`)).join(", ")}${extra.length ? "; extra " + extra.map((c) => `${c.t.toFixed(1)}s→p${c.page}`).join(" ") : ""}`);
  }
}
console.log(results.join("\n"));
if (results.some((r) => r.startsWith("FAIL"))) process.exitCode = 1;
