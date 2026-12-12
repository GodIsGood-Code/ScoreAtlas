// Finds where in a taught piece the last couple of seconds of playing fit best, searching the whole piece.
// The follower uses it when the pianist starts mid-piece, after a pause, and to notice a jump elsewhere.
// It works on a coarse copy of the lesson (groups of 4 frames averaged), so even a long piece searches quickly.
//
// Method: subsequence dynamic time warping. The recent playing may begin anywhere in the lesson and may run
// slower or faster (up to 3x); for every lesson moment we get the cost of the best way the recent playing
// could have ended there.

import { FRAME_RATE } from "./features.js";

// Cost of matching row a of table A with row b of table B. Tables hold chroma, onset (12 per row) and sound.
export function pairCost(A, a, B, b, cfg, onsetWeight = cfg.onsetWeight) {
  const sa = A.sound[a] === 1, sb = B.sound[b] === 1;
  if (!sa && !sb) return 0;
  if (sa !== sb) return cfg.silenceCost;
  const ia = a * 12, ib = b * 12;
  let dc = 0, don = 0, oa = 0, ob = 0;
  for (let q = 0; q < 12; q++) {
    dc += A.chroma[ia + q] * B.chroma[ib + q];
    don += A.onset[ia + q] * B.onset[ib + q];
    oa += A.onset[ia + q];
    ob += B.onset[ib + q];
  }
  const onsetDist = oa > 0 && ob > 0 ? 1 - don : oa > 0 || ob > 0 ? 0.6 : 0;
  return (1 - onsetWeight) * (1 - dc) + onsetWeight * onsetDist;
}

function unit(v, o) {
  let s = 0;
  for (let q = 0; q < 12; q++) s += v[o + q] * v[o + q];
  if (s <= 1e-20) return;
  const k = 1 / Math.sqrt(s);
  for (let q = 0; q < 12; q++) v[o + q] *= k;
}

// Average groups of `factor` rows. get(i) returns { chroma, onset, sounding } for row i of the source.
function coarsen(count, factor, get, fromEnd) {
  const n = Math.floor(count / factor) || 0;
  const t = { length: n, chroma: new Float32Array(n * 12), onset: new Float32Array(n * 12), sound: new Uint8Array(n) };
  const start = fromEnd ? count - n * factor : 0;
  for (let g = 0; g < n; g++) {
    let loud = 0;
    for (let k = 0; k < factor; k++) {
      const f = get(start + g * factor + k);
      if (f.sounding) loud++;
      for (let q = 0; q < 12; q++) {
        t.chroma[g * 12 + q] += f.chroma[q];
        t.onset[g * 12 + q] += f.onset[q];
      }
    }
    unit(t.chroma, g * 12);
    unit(t.onset, g * 12);
    t.sound[g] = loud * 2 >= factor ? 1 : 0;
    if (!t.sound[g]) {
      t.chroma.fill(0, g * 12, g * 12 + 12);
      t.onset.fill(0, g * 12, g * 12 + 12);
    }
  }
  return t;
}

export class Searcher {
  // lesson: a flattened lesson (see follower.js), or a single section; each section is searched on its own
  // opinions: takes of the pianist's own playing ({ length, chroma, onset, sound, played }, see hindsight.js), a second
  // opinion on the sheet music's places (see search)
  constructor(lesson, settings, opinions = null) {
    this.cfg = settings;
    this.factor = settings.searchFactor;
    const L = lesson, f = this.factor;
    const starts = L.starts || [0], ends = L.ends || [L.length];
    const frame = { chroma: null, onset: null, sounding: false };
    const parts = starts.map((start, k) => {
      const len = ends[k] - start;
      // pad each section so its last partial group still counts
      return coarsen(Math.ceil(len / f) * f, f, (i) => {
        const j = start + Math.min(i, len - 1);
        frame.chroma = L.chroma.subarray(j * 12, j * 12 + 12);
        frame.onset = L.onset.subarray(j * 12, j * 12 + 12);
        frame.sounding = L.sound[j] === 1;
        return frame;
      }, false);
    });
    const M = parts.reduce((n, p) => n + p.length, 0);
    const C = { length: M, chroma: new Float32Array(M * 12), onset: new Float32Array(M * 12), sound: new Uint8Array(M) };
    this.first = new Int32Array(M); // where each coarse position's section starts (coarse index)
    this.endFrame = new Int32Array(M); // the lesson frame each coarse position ends on
    this.coarseStart = []; // per section
    let at = 0;
    parts.forEach((p, k) => {
      C.chroma.set(p.chroma, at * 12);
      C.onset.set(p.onset, at * 12);
      C.sound.set(p.sound, at);
      this.coarseStart.push(at);
      for (let g = 0; g < p.length; g++) {
        this.first[at + g] = at;
        this.endFrame[at + g] = Math.min(ends[k] - 1, starts[k] + g * f + f - 1);
      }
      at += p.length;
    });
    // how much onsets count at each coarse position: less where the section was made from sheet music (see
    // scoreOnsetWeight in follower.js)
    this.onsetWeight = new Float32Array(M).fill(settings.onsetWeight);
    // how much each coarse position's notes can be trusted (doubtful readings less: see follower.js trust)
    this.trust = null;
    if (L.trust) {
      this.trust = new Float32Array(M).fill(1);
      for (let j = 0; j < M; j++) this.trust[j] = L.trust[this.endFrame[j]];
      if (this.trust.every((x) => x === 1)) this.trust = null;
    }
    if (L.fromScore && settings.scoreOnsetWeight !== undefined) {
      for (let j = 0; j < M; j++) if (L.fromScore[this.endFrame[j]]) this.onsetWeight[j] = settings.scoreOnsetWeight;
    }
    this.coarse = C;
    this.opinion = opinions && opinions.length && L.played && L.fromScore ? this.opinionTable(L, opinions) : null;
    this.starts = starts;
    this.ends = ends;
    this.prev = new Float64Array(M);
    this.cur = new Float64Array(M);
    // After a restart, the playing begins at the start of a bar far more often than in the middle of one: the first
    // step of a search that begins where the playing (re)started costs `barStartCost` more away from a bar's start
    // (coarse positions within one of a bar's first frame; places without bars, taught sections, are never penalized)
    this.cacheRows = !!settings.searchCache; // (see search)
    this.barStartCost = settings.barStartCost || 0;
    this.barStart = null;
    if (this.barStartCost > 0 && L.played) {
      const bs = new Uint8Array(M);
      let any = false;
      for (let f = 0; f < L.length; f++) {
        if (!(L.played[f] >= 0)) { bs[this.coarseIndex(f)] = 1; continue; }
        if (f > 0 && L.played[f] !== L.played[f - 1]) {
          any = true;
          const c = this.coarseIndex(f);
          for (let d = -1; d <= 1; d++) if (c + d >= 0 && c + d < M) bs[c + d] = 1;
        }
      }
      this.barStart = any ? bs : null;
    }
  }

  // The pianist's takes, coarsened like the lesson, each coarse position mapped (foldTo) to the sheet music's coarse
  // position at the same share of the same played bar (-1: that bar isn't in the sheet music)
  opinionTable(L, opinions) {
    const f = this.factor, M = this.coarse.length;
    const runs = new Map(); // played bar -> the sheet music's coarse positions in it (the first sheet music section only)
    for (let j = 0; j < M; j++) {
      const e = this.endFrame[j], p = L.played[e];
      if (p < 0 || !L.fromScore[e]) continue;
      const r = runs.get(p);
      if (!r) runs.set(p, { first: this.first[j], list: [j] });
      else if (r.first === this.first[j]) r.list.push(j);
    }
    // bars the sheet music has note for note more than once (repeats, written-out copies, a recapitulation): a take of
    // one is a take of all of them, or a copy the pianist happened to record would win over its untaken twins
    const twins = new Map(); // played bar -> the runs of all its twins (its own included)
    {
      const groups = new Map();
      for (const [p, r] of runs) {
        const m = L.measure[this.endFrame[r.list[0]]];
        if (m < 0) continue;
        const k = L.sameAs && m < L.sameAs.length ? L.sameAs[m] : m;
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(r.list);
      }
      for (const [p, r] of runs) {
        const m = L.measure[this.endFrame[r.list[0]]];
        const g = m >= 0 ? groups.get(L.sameAs && m < L.sameAs.length ? L.sameAs[m] : m) : null;
        if (g && g.length > 1) twins.set(p, g);
      }
    }
    let firstBar = Infinity, lastBar = -1;
    for (const p of runs.keys()) { if (p < firstBar) firstBar = p; if (p > lastBar) lastBar = p; }
    const frame = { chroma: null, onset: null, sounding: false };
    const parts = opinions.map((o) => coarsen(Math.ceil(o.length / f) * f, f, (i) => {
      const j = Math.min(i, o.length - 1);
      frame.chroma = o.chroma.subarray(j * 12, j * 12 + 12);
      frame.onset = o.onset.subarray(j * 12, j * 12 + 12);
      frame.sounding = o.sound[j] === 1;
      return frame;
    }, false));
    const N = parts.reduce((n, p) => n + p.length, 0);
    const T = { length: N, chroma: new Float32Array(N * 12), onset: new Float32Array(N * 12), sound: new Uint8Array(N) };
    const first = new Int32Array(N), foldTo = new Int32Array(N).fill(-1);
    const extra = []; // [take coarse position, the sheet music's position in a twin bar]
    let at = 0;
    parts.forEach((p, k) => {
      const o = opinions[k];
      T.chroma.set(p.chroma, at * 12);
      T.onset.set(p.onset, at * 12);
      T.sound.set(p.sound, at);
      const playedAt = (g) => o.played[Math.min(o.length - 1, g * f + f - 1)];
      first.fill(at, at, at + p.length);
      const bars = []; // the take's runs of one played bar: { pl, g, h }
      for (let g = 0; g < p.length;) {
        const pl = playedAt(g);
        let h = g;
        while (h + 1 < p.length && playedAt(h + 1) === pl) h++;
        bars.push({ pl, g, h });
        g = h + 1;
      }
      bars.forEach(({ pl, g, h }, b) => {
        const main = runs.get(pl), R = h - g + 1;
        if (!main) return;
        const L = main.list.length;
        // a whole bar is spread over the sheet music's bar; a take's first and last bars are only partly played (and
        // their edges may hold a moment of what came before or after), so they're left out, except the piece's very
        // first and last bars (nothing else can cover them): those are placed from the bar's end (first) or start
        // (last) at the tempo of the whole bar beside them
        let at0 = null;
        if (bars.length > 1 && (b === 0 || b === bars.length - 1)) {
          const nb = bars[b === 0 ? 1 : b - 1], nm = runs.get(nb.pl);
          if (!nm || bars.length === 2 || pl !== (b === 0 ? firstBar : lastBar)) return;
          const rate = nm.list.length / (nb.h - nb.g + 1); // the sheet music's positions per take position
          at0 = (q) => { const k = b === 0 ? L - 1 - Math.floor((h - q + 0.5) * rate) : Math.floor((q - g + 0.5) * rate); return k >= 0 && k < L ? k : -1; };
        } else if (bars.length === 1) return;
        for (let q = g; q <= h; q++) {
          const k = at0 ? at0(q) : Math.min(L - 1, Math.floor(((q - g + 0.5) / R) * L));
          if (k < 0) continue;
          foldTo[at + q] = main.list[k];
          for (const list of twins.get(pl) || []) if (list !== main.list) extra.push(at + q, list[Math.min(list.length - 1, Math.floor(((k + 0.5) / L) * list.length))]);
        }
      });
      at += p.length;
    });
    return { table: T, first, foldTo, extra: Int32Array.from(extra), prev: new Float64Array(N), cur: new Float64Array(N) };
  }

  // The coarse position that lesson frame `frame` falls in
  coarseIndex(frame) {
    let k = 0;
    while (k + 1 < this.starts.length && frame >= this.starts[k + 1]) k++;
    return Math.min(this.coarse.length - 1, this.coarseStart[k] + Math.floor((frame - this.starts[k]) / this.factor));
  }

  // frames: recent live frames, oldest first. Returns up to 5 distinct candidate places, best first,
  // each { frame (lesson frame where the recent playing ends), cost (average per step, lower is better) },
  // plus the cost of ending at every coarse lesson position (`row`) for costNear.
  // (opts.fromStart: the frames begin where the playing (re)started, see barStartCost)
  // pairCost of query row i against every coarse place, a row at a time (the same arithmetic as pairCost, in one
  // loop: searches spend most of their time here), with doubtful bars' trust applied
  pairRow(Q) {
    const C = this.coarse, M = C.length, cfg = this.cfg, ow = this.onsetWeight, tr = this.trust, dcost = cfg.doubtCost;
    const Cs = C.sound, Cc = C.chroma, Co = C.onset, sil = cfg.silenceCost;
    if (!this.onsetSum || this.onsetSum.length !== M) {
      const ob = new Float64Array(M);
      for (let j = 0; j < M; j++) { let s = 0; for (let q = 0; q < 12; q++) s += Co[j * 12 + q]; ob[j] = s; }
      this.onsetSum = ob;
    }
    const ob = this.onsetSum;
    if (!this.pcOut || this.pcOut.length !== M) this.pcOut = new Float64Array(M);
    const out = this.pcOut;
    return (i) => {
      const sa = Q.sound[i] === 1, ia = i * 12;
      let oa = 0;
      for (let q = 0; q < 12; q++) oa += Q.onset[ia + q];
      const a0 = Q.chroma[ia], a1 = Q.chroma[ia + 1], a2 = Q.chroma[ia + 2], a3 = Q.chroma[ia + 3], a4 = Q.chroma[ia + 4], a5 = Q.chroma[ia + 5];
      const a6 = Q.chroma[ia + 6], a7 = Q.chroma[ia + 7], a8 = Q.chroma[ia + 8], a9 = Q.chroma[ia + 9], a10 = Q.chroma[ia + 10], a11 = Q.chroma[ia + 11];
      const o0 = Q.onset[ia], o1 = Q.onset[ia + 1], o2 = Q.onset[ia + 2], o3 = Q.onset[ia + 3], o4 = Q.onset[ia + 4], o5 = Q.onset[ia + 5];
      const o6 = Q.onset[ia + 6], o7 = Q.onset[ia + 7], o8 = Q.onset[ia + 8], o9 = Q.onset[ia + 9], o10 = Q.onset[ia + 10], o11 = Q.onset[ia + 11];
      for (let j = 0; j < M; j++) {
        const sb = Cs[j] === 1;
        let c;
        if (!sa && !sb) c = 0;
        else if (sa !== sb) c = sil;
        else {
          const ib = j * 12;
          let dc = 0, don = 0;
          dc += a0 * Cc[ib]; dc += a1 * Cc[ib + 1]; dc += a2 * Cc[ib + 2]; dc += a3 * Cc[ib + 3]; dc += a4 * Cc[ib + 4]; dc += a5 * Cc[ib + 5];
          dc += a6 * Cc[ib + 6]; dc += a7 * Cc[ib + 7]; dc += a8 * Cc[ib + 8]; dc += a9 * Cc[ib + 9]; dc += a10 * Cc[ib + 10]; dc += a11 * Cc[ib + 11];
          don += o0 * Co[ib]; don += o1 * Co[ib + 1]; don += o2 * Co[ib + 2]; don += o3 * Co[ib + 3]; don += o4 * Co[ib + 4]; don += o5 * Co[ib + 5];
          don += o6 * Co[ib + 6]; don += o7 * Co[ib + 7]; don += o8 * Co[ib + 8]; don += o9 * Co[ib + 9]; don += o10 * Co[ib + 10]; don += o11 * Co[ib + 11];
          const obj = ob[j], w = ow[j];
          const onsetDist = oa > 0 && obj > 0 ? 1 - don : oa > 0 || obj > 0 ? 0.6 : 0;
          c = (1 - w) * (1 - dc) + w * onsetDist;
        }
        out[j] = tr && tr[j] < 1 ? tr[j] * c + (1 - tr[j]) * dcost : c;
      }
      return out;
    };
  }

  search(frames, opts = {}) {
    const { cfg, factor, coarse: C } = this;
    // quiet before the playing began says nothing about where it is, but would count against places that come after
    // sound in the piece and for places after rests (and the very start of the piece has nothing before it at all)
    let lead = 0;
    while (lead < frames.length && !frames[lead].sounding) lead++;
    const resumed = lead > 0 && frames.length - lead >= 40;
    if (resumed) frames = frames.slice(lead);
    // With searchCache, frames the follower numbered (frame.__s, see follower.js) are grouped by their numbers (groups
    // start where __s % factor is 0; only whole groups), so consecutive searches share groups and each group's row of
    // pair costs is computed once. Otherwise groups are counted back from the newest frame.
    let Q, keys = null;
    if (this.cacheRows && frames.length && frames[0].__s !== undefined) {
      const st = [];
      for (let i = 0; i + factor <= frames.length; ) {
        const s0 = frames[i].__s;
        if (s0 % factor === 0 && frames[i + factor - 1].__s === s0 + factor - 1) { st.push(i); i += factor; } else i++;
      }
      Q = coarsen(st.length * factor, factor, (k) => frames[st[Math.floor(k / factor)] + (k % factor)], false);
      keys = st.map((i) => frames[i].__s);
    } else Q = coarsen(frames.length, factor, (i) => frames[i], true);
    const n = Q.length, M = C.length;
    if (n === 0 || M === 0) return { candidates: [], row: null };
    let prev = this.prev, cur = this.cur;
    const pcRow0 = this.pairRow(Q);
    let pcRow = pcRow0;
    if (keys) {
      const cache = (this.rowCache ||= new Map());
      pcRow = (i) => {
        let r = cache.get(keys[i]);
        if (!r) { r = Float32Array.from(pcRow0(i)); cache.set(keys[i], r); }
        return r;
      };
      // (the last 15 s of groups are kept)
      const newest = keys[keys.length - 1];
      for (const k of cache.keys()) { if (k < newest - 750) cache.delete(k); else break; }
    }
    let pr = pcRow(0);
    for (let j = 0; j < M; j++) prev[j] = pr[j];
    if ((resumed || opts.fromStart) && this.barStart) for (let j = 0; j < M; j++) if (!this.barStart[j]) prev[j] += this.barStartCost;
    const first = this.first;
    for (let i = 1; i < n; i++) {
      pr = pcRow(i);
      for (let j = 0; j < M; j++) {
        // a match may not run from one taught section into another
        const f0 = first[j];
        let b = prev[j] + cfg.stayCost;
        if (j - 1 >= f0 && prev[j - 1] < b) b = prev[j - 1];
        if (j - 2 >= f0 && prev[j - 2] + cfg.skip2Cost < b) b = prev[j - 2] + cfg.skip2Cost;
        if (j - 3 >= f0 && prev[j - 3] + cfg.skip3Cost < b) b = prev[j - 3] + cfg.skip3Cost;
        cur[j] = b + pr[j];
      }
      const t = prev;
      prev = cur;
      cur = t;
    }
    const row = new Float64Array(M);
    for (let j = 0; j < M; j++) row[j] = prev[j] / n;
    // The pianist's own takes as a second opinion on the sheet music's places: real playing fits real playing better
    // than synthesized sheet music does, so their costs are first scaled to the sheet music's typical cost; then where a
    // take covers a place, the place's cost is the mean of the sheet music's and the best take's (so a take can count
    // for a place, and also against one where the sheet music happens to sound alike). Takes never become places.
    let takes = null; // the best take's cost at each place it covers (Infinity elsewhere), scaled like the row
    if (this.opinion) {
      const o = this.opinion, T = o.table, N = T.length, fst = o.first, ow0 = cfg.onsetWeight;
      let op = o.prev, oc = o.cur;
      for (let j = 0; j < N; j++) op[j] = pairCost(Q, 0, T, j, cfg, ow0);
      for (let i = 1; i < n; i++) {
        for (let j = 0; j < N; j++) {
          const f0 = fst[j];
          let b = op[j] + cfg.stayCost;
          if (j - 1 >= f0 && op[j - 1] < b) b = op[j - 1];
          if (j - 2 >= f0 && op[j - 2] + cfg.skip2Cost < b) b = op[j - 2] + cfg.skip2Cost;
          if (j - 3 >= f0 && op[j - 3] + cfg.skip3Cost < b) b = op[j - 3] + cfg.skip3Cost;
          oc[j] = b + pairCost(Q, i, T, j, cfg, ow0);
        }
        const t = op;
        op = oc;
        oc = t;
      }
      const med = (a) => { const x = Float64Array.from(a).sort(); return x[x.length >> 1]; };
      const orow = new Float64Array(N);
      for (let j = 0; j < N; j++) orow[j] = op[j] / n;
      const bS = med(row), bO = med(orow);
      if (bO > 0) {
        const k = bS / bO, best = new Float64Array(M).fill(Infinity), w = cfg.opinionWeight;
        for (let j = 0; j < N; j++) { const m = o.foldTo[j]; if (m >= 0 && orow[j] < best[m]) best[m] = orow[j]; }
        for (let q = 0; q < o.extra.length; q += 2) { const j = o.extra[q], m = o.extra[q + 1]; if (orow[j] < best[m]) best[m] = orow[j]; }
        for (let m = 0; m < M; m++) if (best[m] < Infinity) row[m] = (1 - w) * row[m] + w * best[m] * k;
        for (let m = 0; m < M; m++) best[m] *= k;
        takes = best;
      }
    }

    // Pick distinct places: the best, then the best at least `separation` seconds away from those chosen
    const sep = Math.round((cfg.separation * FRAME_RATE) / factor);
    const taken = [];
    const candidates = [];
    for (let k = 0; k < 5; k++) {
      let best = Infinity, bj = -1;
      for (let j = 0; j < M; j++) {
        if (row[j] < best && taken.every((t) => Math.abs(t - j) > sep)) { best = row[j]; bj = j; }
      }
      if (bj < 0) break;
      taken.push(bj);
      candidates.push({ frame: this.endFrame[bj], cost: best });
    }
    // How well a typical place fits: a real match stands out far below this; random playing doesn't
    const sorted = Float64Array.from(row).sort();
    const background = sorted[Math.floor(sorted.length / 2)];
    return { candidates, row, background, takes };
  }

  // Best cost of ending within `radius` lesson frames of `frame`
  costNear(row, frame, radius) {
    if (!row) return Infinity;
    const c = this.coarseIndex(frame), r = Math.ceil(radius / this.factor);
    const lo = Math.max(this.first[c], c - r), hi = Math.min(row.length - 1, c + r);
    let best = Infinity;
    for (let j = lo; j <= hi; j++) if (row[j] < best) best = row[j];
    return best;
  }
}
