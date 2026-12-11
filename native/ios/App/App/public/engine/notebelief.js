// Following by notes (1.2): a probability for every coarse place of the follower's search, moved by the notes heard.
// Each update (after the prototype sym/hmm.mjs, 79.9% right on the owner's memos with good notes):
//   motion: the belief moves forward by `slow`..`fast` times the frames played since the last update (within a section)
//   jumps:  `eps` of it may jump anywhere (`rho` after a pause with no notes for `pause` s), `pageB` times more likely
//           to a place on the page showing
//   notes:  multiplied by exp(-(cost - lowest)/tau), cost = the note matcher's row for the notes of the last `window` s
// The notes arrive late (a transcriber needs some sound after a note to hear it): the belief says where the pianist was
// at `upTo`; estimateFrame moves that on by the frames played since.
import { MATCH_SETTINGS } from "./notematch.js";

export const NOTE_BELIEF = { tau: 0.05, slow: 0.3, fast: 2.5, eps: 0.01, rho: 0.5, pause: 1.5, pageB: 10, radius: 12, rel: 0, every: 0 };
// every: the look interval tau was tuned for (s; 0: off). Each look's notes overlap the last ones (`window` s of notes);
// looks further apart overlap less, so each counts more: tau × every / (time since the last update, at most `window`).

export class NoteBelief {
  // searcher: the follower's Searcher (coarse places); lesson: the flattened lesson (pageAt); matcher: a NoteMatcher
  // whose event frames are in the flattened lesson's frames
  constructor(searcher, lesson, matcher, settings = NOTE_BELIEF) {
    this.s = searcher;
    this.L = lesson;
    this.m = matcher;
    this.cfg = settings;
    const M = searcher.coarse.length;
    this.M = M;
    this.b = new Float64Array(M).fill(1 / M);
    this.next = new Float64Array(M);
    this.cs = new Float64Array(M + 1);
    this.page = 0;
    this.pending = 0; // frames played since the last update
    this.lastNote = -Infinity; // time of the newest note heard so far
    this.gap = true; // a pause (or the start) since the last update: a restart is likely
    this.upTo = -Infinity; // the time the belief describes
    this.updates = 0;
    this.sinceUpTo = 0; // frames played since upTo (for estimateFrame)
    // the page of each place, and where each place's section starts
    this.pageOf = new Int16Array(M);
    for (let c = 0; c < M; c++) this.pageOf[c] = lesson.pageAt ? lesson.pageAt[searcher.endFrame[c]] : 0;
  }

  setPage(page) { this.page = page; }

  // The pianist flipped a page or showed where they are: a restart is likely at the next update
  restart() { this.gap = true; }

  // frames of playing heard by the follower (call for every live frame that counts as playing, or in batches)
  played(frames = 1) { this.pending += frames; this.sinceUpTo += frames; }

  // notes: [{ t, midi }] heard (any that were heard; the last `window` seconds before upTo are used); upTo: the time
  // up to which notes have been heard (on the same clock); playedFrames: frames of playing since the last call, if
  // not counted with played(). Returns true when the belief was updated.
  hear(notes, upTo, playedFrames = 0) {
    if (playedFrames) this.played(playedFrames);
    const { cfg } = this, win = (this.m.cfg && this.m.cfg.window) || MATCH_SETTINGS.window;
    const q = [];
    for (const n of notes) {
      if (n.t > upTo) continue;
      if (n.t > this.lastNote) {
        if (n.t - this.lastNote > cfg.pause) this.gap = true;
        this.lastNote = n.t;
      }
      if (n.t > upTo - win) q.push(n);
    }
    if (q.length < 3 || upTo - this.lastNote >= cfg.pause) return false; // too few notes, or quiet: nothing to go on
    const row = this.m.row(q);
    if (!row) return false;
    const cost = this.m.byCoarse(row, this.s);
    const { M, b, next, cs, s } = this;
    // motion
    const f = s.factor, lo = Math.max(1, Math.round((cfg.slow * this.pending) / f)), hi = Math.max(lo, Math.round((cfg.fast * this.pending) / f));
    this.pending = 0;
    cs[0] = 0;
    for (let c = 0; c < M; c++) cs[c + 1] = cs[c] + b[c];
    // jumps, toward the page showing
    const jump = this.gap ? cfg.rho : cfg.eps;
    this.restarted = this.gap; // (this update followed a pause: a restart elsewhere is likely)
    this.gap = false;
    let pw = 0;
    for (let c = 0; c < M; c++) pw += this.pageOf[c] === this.page ? cfg.pageB : 1;
    let low = Infinity;
    for (let c = 0; c < M; c++) if (cost[c] < low) low = cost[c];
    // (rel: when even the best place fits poorly, differences between places count less)
    let tau = cfg.rel > 0 ? cfg.tau * Math.max(1, low / cfg.rel) : cfg.tau;
    if (cfg.every > 0 && this.upTo > -Infinity) tau *= cfg.every / Math.min(win, Math.max(cfg.every / 4, upTo - this.upTo));
    let total = 0;
    for (let c = 0; c < M; c++) {
      const first = s.first[c];
      const from = Math.max(first, c - hi), to = c - lo + 1; // places that move here (not across a section's start)
      let moved = to > from ? (cs[to] - cs[from]) / (hi - lo + 1) : 0;
      // (the end of a section keeps what would move past it: the pianist stopped at the end, or holds the last chord)
      if (c + 1 === M || s.first[c + 1] !== first) {
        for (let k = Math.max(first, c - hi + 1); k <= c; k++) {
          const past = hi - Math.max(lo, c - k + 1) + 1; // steps from k that would land past c
          if (past > 0) moved += (b[k] * past) / (hi - lo + 1);
        }
      }
      const pred = (1 - jump) * moved + (jump * (this.pageOf[c] === this.page ? cfg.pageB : 1)) / pw;
      next[c] = pred * Math.exp(-(cost[c] - low) / tau);
      total += next[c];
    }
    if (!(total > 0)) return false;
    this.cost = cost; // the notes' fit at each place (cost per note), and the best fit
    this.low = low;
    for (let c = 0; c < M; c++) b[c] = next[c] / total;
    this.upTo = upTo;
    this.sinceUpTo = 0;
    this.updates++;
    return true;
  }

  // The place holding the most belief, and the belief within `radius` places of it
  best() {
    const { b, M } = this;
    let k = 0;
    for (let c = 1; c < M; c++) if (b[c] > b[k]) k = c;
    return { coarse: k, mass: this.massNear(k) };
  }

  massNear(coarse, radius = this.cfg.radius) {
    const { b, s } = this, first = s.first[coarse];
    let m = 0;
    for (let c = Math.max(0, coarse - radius); c <= Math.min(this.M - 1, coarse + radius); c++) if (s.first[c] === first) m += b[c];
    return m;
  }

  // The lesson frame the pianist is most likely at now: the best place moved on by `lagFrames` (default: the frames
  // played since the notes it describes), not past its section's end
  estimateFrame(lagFrames = this.sinceUpTo) {
    const { coarse } = this.best(), s = this.s;
    const frame = s.endFrame[coarse] + Math.round(lagFrames);
    const L = this.L;
    const end = L.endOf ? L.endOf[s.endFrame[coarse]] - 1 : L.length - 1;
    return Math.min(end, frame);
  }
}
