// Keeps several guesses alive: a belief (a probability) for every place in the piece, updated twice a second.
//
// The follower used to decide from one look at the last 2.5 s of playing at a time. That look is often wrong on
// its own (another place sounds about as alike), but wrong places rarely stay ahead look after look while the
// right one does, moving on with the music. So every half second the belief moves forward with the playing (at a
// third to three times the written pace), mixes in a little "the pianist may have jumped anywhere", and is
// multiplied by how well the last 2.5 s fit each place (the search's row, relative to its background). After a
// pause a restart anywhere is more likely, and the page the pianist is looking at (plus the first bars of the next
// one) more likely still.
//
// The follower (follower.js, `belief`) still tracks note by note and keeps its common-sense rules; the belief only moves
// it somewhere else when that place has become far likelier than where it is, the last seconds fit there clearly
// better, and the usual page rules allow it (beliefAssist). Measured on the owner's whole-session Schumann memos
// (43 min of practice, 1.0 test): the right bar 58.7% → 64.9% of the time (each half better: 66.3 → 71.6, 50.8 →
// 57.8); the earlier Schumann memo, never tuned on: 58.4% → 62.2%; synthetic suites unchanged. Letting the belief
// decide alone was a little better on the memos (66.8%) but hopped between identical copies of the music (run-throughs
// 24/24 → 11/24). The page prior (pageB/nextB, the owner's "this page and the start of the next") made no measurable
// difference (64.3–65.5% for 0, 10 and 100), nor did narrowing the page anchor to it.

import { FRAME_RATE } from "./features.js";

export const BELIEF_SETTINGS = {
  every: 0.5, // seconds of playing between updates
  tau: 0.1, // how sharply the fit counts: likelihood exp(-(cost / background) / tau)
  slow: 0.3, // the belief moves forward at this much of the written pace ...
  fast: 3, // ... up to this much
  eps: 0.002, // share of the belief that may jump anywhere at each update (practice: restarts without a pause)
  rho: 0.6, // ... and after a pause
  pageB: 10, // a place on the page showing is this much more likely (plus 1) for a restart ...
  nextB: 10, // ... and the first `nextBars` bars of the next page (the pianist flipped to where they'll start)
  nextBars: 4,
  window: 2, // seconds: the belief within this of the best place counts toward the confidence
};

export class Belief {
  // searcher: the follower's Searcher (its coarse copy of the lesson); lesson: the flattened lesson
  constructor(searcher, lesson, settings = {}) {
    this.cfg = { ...BELIEF_SETTINGS, ...settings };
    const se = searcher, M = se.coarse.length;
    this.se = se;
    this.M = M;
    this.page = new Int32Array(M);
    this.played = new Int32Array(M);
    for (let j = 0; j < M; j++) {
      this.page[j] = lesson.pageAt[se.endFrame[j]];
      this.played[j] = lesson.played ? lesson.played[se.endFrame[j]] : -1;
    }
    // the first played bar of each page (sheet music), for "the first bars of the next page"
    this.pageFirst = new Map();
    for (let j = 0; j < M; j++) if (this.played[j] >= 0 && !this.pageFirst.has(this.page[j])) this.pageFirst.set(this.page[j], this.played[j]);
    this.b = new Float64Array(M).fill(1 / Math.max(1, M));
    this.nb = new Float64Array(M);
    this.cs = new Float64Array(M + 1);
    this.prior = new Float64Array(M);
    this.shown = null;
    this.setPage(null);
    this.restartDue = true;
    this.flipped = false;
    this.played0 = 0; // frames played since the last update
  }

  // The page showing (the prior for restarts)
  setPage(page) {
    if (page === this.shown && this.priorReady) return;
    this.shown = page;
    this.priorReady = true;
    const { cfg, M, se } = this;
    const C = se.coarse;
    const nextFirst = page != null && this.pageFirst.has(page + 1) ? this.pageFirst.get(page + 1) : null;
    let s = 0;
    for (let j = 0; j < M; j++) {
      let v = C.sound[j] ? 1 : 0.05;
      if (page != null) {
        if (this.page[j] === page) v += cfg.pageB;
        else if (nextFirst !== null && this.page[j] === page + 1 && this.played[j] >= 0 && this.played[j] < nextFirst + cfg.nextBars) v += cfg.nextB;
      }
      this.prior[j] = v;
      s += v;
    }
    for (let j = 0; j < M; j++) this.prior[j] /= s || 1;
  }

  // After a pause (or a page flip: the pianist is about to play from that page)
  restart(flip) {
    this.restartDue = true;
    if (flip) this.flipped = true;
  }

  // A frame of playing went by (sounding, not talk)
  tick() { this.played0++; }

  // row/background: the search's cost of the last seconds ending at each coarse place
  update(row, background) {
    const { cfg, M, se } = this;
    let b = this.b, nb = this.nb;
    if (this.restartDue) {
      const r = cfg.rho;
      for (let j = 0; j < M; j++) b[j] = (1 - r) * b[j] + r * this.prior[j];
      this.restartDue = false;
      this.flipped = false;
    }
    // move forward with the playing: coarse steps played since the last update, at slow..fast of the written pace
    const n = Math.max(1, this.played0 / se.factor);
    this.played0 = 0;
    const lo = Math.max(0, Math.floor(n * cfg.slow)), hi = Math.max(lo, Math.ceil(n * cfg.fast));
    const w = 1 / (hi - lo + 1), cs = this.cs, first = se.first;
    for (let j = 0; j < M; j++) cs[j + 1] = cs[j] + b[j];
    for (let j = 0; j < M; j++) {
      // (never from one taught section into another)
      // (at a section's start there is nothing before: the stretch that exists counts as the whole)
      const a0 = Math.max(first[j], j - hi), a1 = Math.max(a0, j - lo);
      nb[j] = (cs[a1 + 1] - cs[a0]) * (j - hi >= first[j] ? w : 1 / (a1 - a0 + 1));
    }
    const bg = background > 0 ? background : 1;
    let s = 0;
    for (let j = 0; j < M; j++) {
      const v = ((1 - cfg.eps) * nb[j] + cfg.eps * this.prior[j]) * Math.exp(-(row[j] / bg) / cfg.tau);
      nb[j] = v;
      s += v;
    }
    if (!(s > 0) || !Number.isFinite(s)) { nb.set(this.prior); s = 1; }
    for (let j = 0; j < M; j++) nb[j] /= s;
    this.b = nb;
    this.nb = b;
    return this.estimate();
  }

  // The belief within `window` seconds of coarse place c
  massNear(c) {
    const { M, se, b } = this;
    const r = Math.max(1, Math.round((this.cfg.window * FRAME_RATE) / se.factor));
    let m = 0;
    for (let j = Math.max(se.first[c], c - r); j <= Math.min(M - 1, c + r); j++) m += b[j];
    return m;
  }

  // The likeliest place: { coarse, frame (lesson frame), conf (share of the belief near it) }
  estimate() {
    const { M, se, b } = this;
    const r = Math.max(1, Math.round((this.cfg.window * FRAME_RATE) / se.factor));
    const cs = this.cs;
    for (let j = 0; j < M; j++) cs[j + 1] = cs[j] + b[j];
    let best = -1, bestMass = -1;
    for (let j = 0; j < M; j++) {
      if (b[j] < 1e-9) continue;
      const lo = Math.max(se.first[j], j - r), hi = Math.min(M - 1, j + r);
      const mass = cs[hi + 1] - cs[lo];
      if (mass > bestMass) { bestMass = mass; best = j; }
    }
    if (best < 0) return null;
    // the likeliest single place within that stretch
    const lo = Math.max(se.first[best], best - r), hi = Math.min(M - 1, best + r);
    let top = best;
    for (let j = lo; j <= hi; j++) if (b[j] > b[top]) top = j;
    return { coarse: top, frame: se.endFrame[top], conf: bestMass };
  }
}
