// Learn from my playing (engine/hindsight.js), on synthetic performances of the A A B A piece (sheet music, no
// teaching): three sessions are followed as the app does (PracticeLog), each looked back on with hindsight; every take's
// bar labels are checked against the performance's own beat times (A's three identical copies included: hindsight must
// pick the copy the playing went through), then other performances are followed with the takes as a second opinion:
// page turns must stay on time with no stray turns, and the takes must not cost any where nothing was learned.
//   Needs the files of score-eval.js (see its top).   node tests/hindsight-eval.js
import fs from "node:fs";
import path from "node:path";
import { featuresOf } from "./engine-eval.js";
import { readScore, playOrder } from "../engine/score.js";
import { scoreSection } from "../engine/scorelesson.js";
import { Follower, FOLLOW_SETTINGS } from "../engine/follower.js";
import { heardFeeder } from "./heard.js";
import { PracticeLog } from "../engine/practice.js";
import { hindsightTakes, keepTakes } from "../engine/hindsight.js";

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

for (const file of ["aba_repeat.musicxml", "omr/aba_repeat.mxl"]) {
  const score = readScore(fs.readFileSync(path.join(SCORES, file)));
  const order = playOrder(score);
  const sec = scoreSection(score);
  sec.order = order;
  let takes = [], frames = 0, wrongFrames = 0, t0 = Date.now(), at = 0;
  for (const take of ["faster", "slower", "pause"]) {
    const T = JSON.parse(fs.readFileSync(path.join(PERF, take + ".json"), "utf8"));
    const fol = new Follower({ version: 2, sections: [sec] }, { page: 1 });
    const log = new PracticeLog(fol.lesson, order, score.measures, (f, j) => fol.cost(f, j));
    for (const f of featuresOf(path.join(PERF, take + ".wav"))) {
      fol.push(f);
      log.record(f, fol.status === "following" ? fol.position : -1, fol.moves || 0);
    }
    let pauses = 0;
    const fresh = await hindsightTakes(log, sec, FOLLOW_SETTINGS, { pause: async () => { pauses++; } });
    if (!pauses) check(`${file}: hindsight lets the page breathe`, false);
    // each take frame's bar against the performance's beats, within one bar: map take frames back to the log by
    // matching features (takes keep the session's frames in order, quiet squeezed)
    for (const t of fresh) {
      let i = 0;
      for (let j = 0; j < t.length; j += 10) {
        while (i < log.n && !(log.chroma[i * 12] === t.chroma[j * 12] && log.chroma[i * 12 + 5] === t.chroma[j * 12 + 5] && log.onset[i * 12 + 3] === t.onset[j * 12 + 3])) i++;
        if (i >= log.n) break;
        frames++;
        const bar = Math.floor(interp(T.times, T.beats, log.time[i]) / 4);
        if (Math.abs(bar - t.played[j]) > 1) wrongFrames++;
      }
    }
    takes = keepTakes([...takes, ...fresh.map((t) => ({ ...t, at: at++ }))]);
  }
  const seconds = takes.reduce((n, t) => n + t.length, 0) / 50;
  check(`${file}: takes learned from three sessions`, seconds > 30, `${takes.length} takes, ${seconds.toFixed(0)} s, ${((Date.now() - t0) / 1000).toFixed(1)} s of work`);
  check(`${file}: takes labeled at the right bars`, frames > 0 && wrongFrames / frames < 0.02, `${wrongFrames} of ${frames} checked frames more than a bar off`);
  for (const live of ["voicing", "mistakes", "no_pedal"]) {
    const T = JSON.parse(fs.readFileSync(path.join(PERF, live + ".json"), "utf8"));
    const expected = [64, 96].map((b, i) => ({ t: interp(T.beats, T.times, b), page: [2, 3][i] }));
    const changes = [];
    let now = 0;
    const fol = new Follower({ version: 2, sections: [sec] }, { page: 1, opinions: takes, onTurn: (page, why) => changes.push({ t: now, page, why }) });
    const hear = heardFeeder(path.join(PERF, live + ".wav"));
    for (const f of featuresOf(path.join(PERF, live + ".wav"))) { now = f.time; fol.push(f); hear(fol, now); }
    const errs = expected.map(({ t, page }) => { const hit = changes.find((c) => c.page === page && c.t >= t - 2.6 && c.t <= t + 0.3); return hit ? hit.t - t : null; });
    const extra = changes.filter((c) => !expected.some(({ t, page }) => c.page === page && c.t >= t - 2.6 && c.t <= t + 0.3));
    check(`${file} / ${live} with the takes: page turns on time`, errs.every((e) => e !== null) && !extra.length,
      `${errs.map((e) => (e === null ? "missed" : `${e >= 0 ? "+" : ""}${e.toFixed(2)}s`)).join(", ")}${extra.length ? "; extra " + extra.map((c) => `${c.t.toFixed(1)}s→p${c.page}`).join(" ") : ""}`);
  }
}
console.log(results.join("\n"));
if (results.some((r) => r.startsWith("FAIL"))) process.exitCode = 1;
