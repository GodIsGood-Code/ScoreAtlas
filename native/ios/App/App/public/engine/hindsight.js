// Learn from my playing (since 1.1): after a session with sheet music, the app looks back over the whole session with
// hindsight and keeps the stretches it is sure of as "takes" of the pianist's own playing, labeled bar by bar. While
// following, the takes are a second opinion on the sheet music's places (see opinions in search.js): real playing
// fits real playing far better than synthesized sheet music does. Takes never become places of their own, so a wrong
// take can only shift how a place fits, never send the follower somewhere the sheet music doesn't have.
//
// Hindsight: several guesses kept alive over the whole session (as the follower's belief, engine/belief.js), every
// 0.5 s of playing from a 2.5 s search of the sheet music alone, then a backward pass, so each moment is judged
// knowing what came after it too (forward-backward). Measured on the owner's Schumann memos: the right place 69.7% of
// the time against 65.5% following live; at confidence 0.9 about 4 in 5 places right.
//
// Memory: the forward pass keeps its belief only at the start of every block of updates; the backward pass redoes
// each block's searches (twice the searches of a session, but a few MB instead of hundreds).
import { FRAME_RATE } from "./features.js";
import { makeLesson, flatten } from "./follower.js";
import { Searcher } from "./search.js";

export const HINDSIGHT_SETTINGS = {
  tau: 0.06, // how sharply the fit decides (exp(-(cost / background) / tau))
  eps: 0.002, // share of belief that may jump anywhere at each update
  rho: 0.6, // ... after a pause (the pianist may start anywhere)
  pause: 12, // coarse steps (4 frames) of quiet that count as a pause
  query: 2.5, // seconds of playing searched at each update
  every: 0.5, // seconds of playing between updates
  slow: 0.5, // the place moves on at 0.5-2x the written pace
  fast: 2,
  conf: 0.9, // a take is kept only where the bar (+-2) holds this share of the belief at every update
  minUpdates: 8, // at least this many updates in a row (4 s)
  maxGap: 40, // frames between updates in a take
  maxQuiet: 50, // frames of quiet in a row inside a take
  maxStep: 2, // played bars moved on per update
  minFrames: 100, // a take's length after long quiet is squeezed out
  block: 64, // updates per block (memory, see above)
  maxSeconds: 1200, // takes kept per piece (newest first; each minute of takes adds about 2.5% to the search's work for a 30-minute piece)
};

// log: { n, chroma, onset, sound, flag } (the session's PracticeLog: flag 1 = speech or the metronome, left out);
// scoreSection: the sheet music's section (with played and measure per frame); settings: the follower's;
// opts.bar(measureIndex): the printed bar number (confidence counts bars +-2), opts.pause(): awaited after every update
// (keeps a page responsive). Returns takes [{ length, chroma, onset, sound, played, measure, from, to }].
export async function hindsightTakes(log, scoreSection, settings, opts = {}, cfg = HINDSIGHT_SETTINGS) {
  const bar = opts.bar || ((m) => m), pause = opts.pause || null;
  const lesson = flatten({ version: 2, sections: [scoreSection] });
  const se = new Searcher(lesson, settings), C = se.coarse, M = C.length;
  if (!M || !log || !log.n) return [];
  const playedOf = Int32Array.from(se.endFrame, (f) => lesson.played[f]);
  const barOf = Int32Array.from(se.endFrame, (f) => (lesson.played[f] >= 0 && lesson.measure ? bar(lesson.measure[f]) : -1));
  const prior = new Float64Array(M);
  { let s = 0; for (let j = 0; j < M; j++) { prior[j] = C.sound[j] ? 1 : 0.05; s += prior[j]; } for (let j = 0; j < M; j++) prior[j] /= s; }
  const measureOf = new Map(); // played bar -> score measure
  for (let f = 0; f < lesson.length; f++) if (lesson.played[f] >= 0 && !measureOf.has(lesson.played[f])) measureOf.set(lesson.played[f], lesson.measure[f]);
  const frameAt = (i) => ({ chroma: log.chroma.subarray(i * 12, i * 12 + 12), onset: log.onset.subarray(i * 12, i * 12 + 12), sounding: log.sound[i] === 1 });

  // the updates: when, how many coarse steps of playing since the last, after a pause?, and which frames were searched
  const Q = Math.round(cfg.query * FRAME_RATE), every = Math.round(cfg.every * FRAME_RATE);
  const pushed = new Int32Array(log.n); // frames that went into the recent playing, in order
  let np = 0, resetAt = 0, quiet = 0, restart = true, since = 0, steps = 0, acc = 0, loud = 0;
  const ups = []; // { i, n, restart, q0, q1 }
  for (let i = 0; i < log.n; i++) {
    const speech = log.flag[i] === 1, sounding = log.sound[i] === 1;
    if (!speech) { acc++; if (sounding) loud++; }
    if (acc === 4) {
      const snd = loud * 2 >= 4;
      acc = 0; loud = 0;
      if (!snd) { quiet++; if (quiet >= cfg.pause) { restart = true; resetAt = np; } } else { quiet = 0; steps++; }
    }
    if (!speech && (sounding || quiet < cfg.pause)) pushed[np++] = i;
    if (!speech && sounding && ++since >= every) {
      const q0 = Math.max(resetAt, np - Q);
      let loudIn = 0;
      for (let k = q0; k < np; k++) if (log.sound[pushed[k]] === 1) loudIn++;
      if (loudIn < 40) continue;
      since = 0;
      ups.push({ i, n: Math.max(1, steps), restart, q0, q1: np });
      steps = 0;
      restart = false;
    }
  }
  const T = ups.length;
  if (!T) return [];
  const emission = (t) => {
    const u = ups[t], recent = [];
    for (let k = u.q0; k < u.q1; k++) recent.push(frameAt(pushed[k]));
    const { row, background } = se.search(recent);
    const e = new Float32Array(M);
    for (let j = 0; j < M; j++) e[j] = Math.exp(-(row[j] / background) / cfg.tau);
    return e;
  };
  const band = (n) => { const lo = Math.max(0, Math.floor(n * cfg.slow)), hi = Math.ceil(n * cfg.fast); return { lo, hi, w: 1 / (hi - lo + 1) }; };
  const cs = new Float64Array(M + 1);
  const predict = (b, n) => {
    const { lo, hi, w } = band(n);
    for (let j = 0; j < M; j++) cs[j + 1] = cs[j] + b[j];
    const nb = new Float64Array(M);
    for (let j = 0; j < M; j++) { const a0 = Math.max(0, j - hi), a1 = j - lo; nb[j] = (1 - cfg.eps) * (a1 < 0 ? 0 : (cs[a1 + 1] - cs[a0]) * w) + cfg.eps * prior[j]; }
    return nb;
  };
  const predictBack = (h, n) => {
    const { lo, hi, w } = band(n);
    for (let j = 0; j < M; j++) cs[j + 1] = cs[j] + h[j];
    let ph = 0;
    for (let j = 0; j < M; j++) ph += prior[j] * h[j];
    const out = new Float64Array(M);
    for (let j = 0; j < M; j++) { const a0 = Math.min(M, j + lo), a1 = Math.min(M - 1, j + hi); out[j] = (1 - cfg.eps) * (a1 < a0 ? 0 : (cs[a1 + 1] - cs[a0]) * w) + cfg.eps * ph; }
    return out;
  };
  // one forward update: the belief after update t, from the belief before it
  const forward = (b, t, e) => {
    const u = ups[t];
    if (u.restart && t > 0) for (let j = 0; j < M; j++) b[j] = (1 - cfg.rho) * b[j] + cfg.rho * prior[j];
    const nb = t > 0 ? predict(b, u.n) : Float64Array.from(prior);
    let s = 0;
    for (let j = 0; j < M; j++) { nb[j] *= e[j]; s += nb[j]; }
    for (let j = 0; j < M; j++) nb[j] /= s || 1;
    return nb;
  };

  // forward pass, keeping the belief entering each block
  const B = cfg.block, checkpoints = [];
  let b = Float64Array.from(prior);
  for (let t = 0; t < T; t++) {
    if (t % B === 0) checkpoints.push(Float64Array.from(b));
    b = forward(b, t, emission(t));
    if (pause) await pause();
  }
  // backward pass, block by block (each block's forward redone from its checkpoint)
  const post = new Array(T);
  let beta = new Float64Array(M).fill(1);
  for (let k = checkpoints.length - 1; k >= 0; k--) {
    const t0 = k * B, t1 = Math.min(T, t0 + B), es = [], as = [];
    let a = Float64Array.from(checkpoints[k]);
    for (let t = t0; t < t1; t++) {
      const e = emission(t);
      a = forward(a, t, e);
      es.push(e);
      as.push(Float32Array.from(a));
      if (pause) await pause();
    }
    for (let t = t1 - 1; t >= t0; t--) {
      const at = as[t - t0], e = es[t - t0], g = new Float64Array(M);
      let s = 0;
      for (let j = 0; j < M; j++) { g[j] = at[j] * beta[j]; s += g[j]; }
      for (let j = 0; j < M; j++) g[j] /= s || 1;
      post[t] = summarize(g);
      if (t === 0) break;
      const h = new Float64Array(M);
      for (let j = 0; j < M; j++) h[j] = e[j] * beta[j];
      const nb = predictBack(h, ups[t].n);
      if (ups[t].restart) { let ps = 0; for (let j = 0; j < M; j++) ps += prior[j] * nb[j]; for (let j = 0; j < M; j++) nb[j] = (1 - cfg.rho) * nb[j] + cfg.rho * ps; }
      let m = 0;
      for (let j = 0; j < M; j++) if (nb[j] > m) m = nb[j];
      for (let j = 0; j < M; j++) nb[j] /= m || 1;
      beta = nb;
    }
  }
  // the most likely bar and how sure: the belief within 2 bars of it
  function summarize(v) {
    const byBar = new Map();
    for (let j = 0; j < M; j++) if (v[j] > 1e-7 && barOf[j] >= 0) byBar.set(barOf[j], (byBar.get(barOf[j]) || 0) + v[j]);
    let bb = -1, bv = -1;
    for (const [x, m] of byBar) if (m > bv) { bv = m; bb = x; }
    let conf = 0;
    for (let d = -2; d <= 2; d++) conf += byBar.get(bb + d) || 0;
    let pj = -1, pv = -1;
    for (let j = 0; j < M; j++) if (barOf[j] === bb && v[j] > pv) { pv = v[j]; pj = j; }
    return { conf, played: pj >= 0 ? playedOf[pj] : -1 };
  }

  // takes: runs of sure updates moving on steadily; each frame labeled with the played bar between its updates
  const takes = [];
  let run = [];
  const flush = () => {
    if (run.length >= cfg.minUpdates) {
      const frames = [], lab = [];
      for (let q = 0; q + 1 < run.length; q++) {
        const A = run[q], Z = run[q + 1];
        for (let i = A.i; i < Z.i; i++) {
          if (log.flag[i] === 1) continue;
          frames.push(frameAt(i));
          lab.push(Math.round(A.played + ((Z.played - A.played) * (i - A.i)) / (Z.i - A.i)));
        }
      }
      if (frames.some((f) => f.sounding)) {
        const s = makeLesson(frames, [], {}, settings);
        if (s.length > cfg.minFrames) {
          const played = new Int16Array(s.length), measure = new Int16Array(s.length);
          for (let j = 0; j < s.length; j++) { played[j] = lab[s.source[j]]; measure[j] = measureOf.has(played[j]) ? measureOf.get(played[j]) : -1; }
          takes.push({ length: s.length, chroma: s.chroma, onset: s.onset, sound: s.sound, played, measure, from: played[0], to: played[s.length - 1] });
        }
      }
    }
    run = [];
  };
  for (let t = 0; t < T; t++) {
    const u = { i: ups[t].i, played: post[t].played, conf: post[t].conf }, last = run[run.length - 1];
    let q = 0;
    if (last) for (let i = last.i; i < u.i; i++) { if (log.sound[i] !== 1 && log.flag[i] !== 1) { if (++q > cfg.maxQuiet) break; } else q = 0; }
    if (u.conf < cfg.conf || u.played < 0) { flush(); continue; }
    const step = last ? u.played - last.played : 0;
    if (last && u.i - last.i <= cfg.maxGap && q <= cfg.maxQuiet && step >= 0 && step <= cfg.maxStep) run.push(u);
    else { flush(); run.push(u); }
  }
  flush();
  return takes;
}

// Newest takes first, up to maxSeconds in all (each take: { length, ... }, with `at`, the time it was learned)
export function keepTakes(takes, cfg = HINDSIGHT_SETTINGS) {
  const out = [], max = cfg.maxSeconds * FRAME_RATE;
  let total = 0;
  for (const t of [...takes].sort((a, b) => (b.at || 0) - (a.at || 0))) {
    if (total + t.length > max) continue;
    out.push(t);
    total += t.length;
  }
  return out;
}
