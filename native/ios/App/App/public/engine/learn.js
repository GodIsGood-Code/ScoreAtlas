// Learn from my playing: passages the pianist plays while following from sheet music become taught-like sections,
// so the follower matches their own piano and touch instead of the synthesized sheet music (on the Schumann memo a
// passage from another take fit at 0.35 of the background against 0.61 for the sheet music, and found the right place
// 6 times out of 6 against 1).
//
// Learning the wrong thing would make following worse, so a passage is learned only when every guard agrees:
//  - the place: the stretch, searched against the sheet music alone over the whole piece, lands where the follower put
//    it, fits like real playing, and no other place (a look-alike copy: a recapitulation, a refrain) comes close;
//  - the playing: a stretch played straight through (at least `minBars` bars and `minSeconds`), with no pause, no bar
//    much slower than its neighbors, a steady tempo, and never the first or last bar of a run (where jumps and stops
//    are); speech, the metronome and one-hand practice are left out by the app;
//  - twice: a candidate is only kept as "pending" until a second take of the same bars (another run, or another day)
//    matches it closely (mistakes rarely repeat note for note); only the bars both takes share are learned.
// Page turns in learned sections still come from the sheet music's bars, never from where the pianist happened to be.
import { FRAME_RATE } from "./features.js";
import { makeLesson, flatten } from "./follower.js";
import { Searcher } from "./search.js";

export const LEARN_SETTINGS = {
  minBars: 4, // a stretch must cover at least this many whole bars ...
  minSeconds: 6, // ... and last this long
  steady: 0.6, // each bar's tempo within this share of the stretch's usual tempo
  slower: 1.4, // a bar this much slower per beat than its neighbors is a hesitation
  pause: 0.6, // seconds of silence inside a bar that break a stretch
  ownRatio: 0.72, // the stretch fits the sheet music at most this much of the background (real playing, not noodling)
  aloneRatio: 0.8, // the best other place in the piece must fit worse than the stretch by at least 1 / this
  agreeCost: 0.075, // two takes of the same bars must match each other this closely (taught matches: 0.03–0.06)
  maxPendingSeconds: 600, // candidates waiting for a second take (oldest dropped)
  maxLearnedSeconds: 1200, // learned playing kept per piece (oldest dropped)
  leadBeats: 1, // page turns, as for sheet music: a beat before the new page's first bar
};

const sliceFeatures = (log, i0, i1) => {
  const n = i1 - i0 + 1;
  return {
    chroma: log.chroma.slice(i0 * 12, (i1 + 1) * 12),
    onset: log.onset.slice(i0 * 12, (i1 + 1) * 12),
    sound: log.sound.slice(i0, i1 + 1),
    n,
  };
};
const why = (globalThis.process && globalThis.process.env && globalThis.process.env.LEARN_DEBUG) ? (...a) => console.log("learn:", ...a) : () => {};
const frameOf = (f, k) => ({ chroma: f.chroma.subarray(k * 12, k * 12 + 12), onset: f.onset.subarray(k * 12, k * 12 + 12), sounding: f.sound[k] === 1 });

// The stretches of a finished session that may be learned: [{ played0, played1, feats, played (per frame), t0 }]
//   log: the session's PracticeLog; scoreSection: the sheet music's section (with played per frame); order: played
//   index -> measure; measures: the score's measures; settings: the follower's; skip(i): true for live frames to leave out (speech, metronome)
export function candidates(log, scoreSection, order, measures, settings, skip = () => false, cfg = LEARN_SETTINGS) {
  const L = log.lesson, out = [];
  const quarters = (p) => Math.max(0.25, (measures[order[p]] && measures[order[p]].quarters) || 4);
  const score = flatten({ version: 2, sections: [scoreSection] });
  const searcher = new Searcher(score, settings);
  for (const run of log.runs()) {
    const path = log.path(run, true);
    // bar entry frames along the run
    const entries = []; // { p, i } live frame where played bar p began
    let lastP = -1;
    for (let k = 0; k < path.length; k++) {
      const p = L.played[path[k]];
      if (p < 0) continue;
      if (p !== lastP) { if (lastP >= 0 && p !== lastP + 1) entries.push({ p: -1, i: run.i0 + k }); entries.push({ p, i: run.i0 + k }); lastP = p; }
    }
    why(`run ${run.i0}-${run.i1} (${((run.i1 - run.i0) / FRAME_RATE).toFixed(1)} s), ${entries.length} bar entries`);
    // whole bars: from one entry to the next, consecutive; the run's first and last bars are left out
    const bars = [];
    for (let e = 1; e + 1 < entries.length; e++) {
      const a = entries[e], b = entries[e + 1];
      if (a.p < 0 || b.p !== a.p + 1) continue;
      let silent = 0, longest = 0, skipped = false;
      for (let i = a.i; i < b.i; i++) { silent = log.sound[i] ? 0 : silent + 1; longest = Math.max(longest, silent); if (skip(i)) skipped = true; }
      const seconds = (b.i - a.i) / FRAME_RATE;
      bars.push({ p: a.p, i0: a.i, i1: b.i - 1, seconds, perBeat: seconds / quarters(a.p), pause: longest / FRAME_RATE, skipped });
    }
    // cut at anything that isn't smooth playing
    const good = bars.map((b, k) => {
      if (b.skipped || b.pause >= cfg.pause) return false;
      const around = bars.slice(Math.max(0, k - 3), k + 4).filter((x) => x !== b).map((x) => x.perBeat).sort((x, y) => x - y);
      if (around.length >= 2 && b.perBeat > cfg.slower * around[around.length >> 1]) return false;
      return true;
    });
    for (let k = 0; k < bars.length;) {
      if (!good[k]) { k++; continue; }
      let z = k;
      while (z + 1 < bars.length && good[z + 1] && bars[z + 1].p === bars[z].p + 1) z++;
      const seg = bars.slice(k, z + 1);
      k = z + 1;
      // a steady tempo through the stretch
      const pb = seg.map((b) => b.perBeat).sort((x, y) => x - y), usual = pb[pb.length >> 1];
      const steady = seg.every((b) => Math.abs(b.perBeat - usual) <= cfg.steady * usual);
      const i0 = seg[0].i0, i1 = seg[seg.length - 1].i1;
      if (!steady || seg.length < cfg.minBars || (i1 - i0 + 1) / FRAME_RATE < cfg.minSeconds) { why(`  stretch ${seg.length} bars ${((i1 - i0 + 1) / FRAME_RATE).toFixed(1)} s steady ${steady}: too short or unsteady`); continue; }
      // the place, checked against the sheet music alone
      const query = [];
      for (let i = i0; i <= i1; i++) query.push(log.frameAt(i));
      const { candidates: found, background } = searcher.search(query);
      if (!found || !found.length || !(background > 0)) continue;
      const best = found[0], endP = seg[seg.length - 1].p;
      // a rival place is one outside the stretch's own bars (a shorter fit inside them is the same music, partly)
      const other = found.slice(1).find((c) => score.played[c.frame] < seg[0].p - 1 || score.played[c.frame] > endP + 1);
      why(`  stretch bars ${seg[0].p}-${endP}: search best ${score.played[best.frame]} fit ${(best.cost / background).toFixed(2)}, other ${other ? (other.cost / background).toFixed(2) : "-"}`);
      if (Math.abs(score.played[best.frame] - endP) > 1) continue; // the sheet music puts it elsewhere
      if (best.cost > cfg.ownRatio * background) continue; // doesn't sound like this music
      if (other && other.cost * cfg.aloneRatio < best.cost) continue; // a look-alike place fits about as well
      // ... and bar by bar, as the follower looks things up (the last 2.5 s): a bar whose recent playing fits a place
      // elsewhere about as well (a copy of the music: a refrain, a recapitulation) is left out, or learning it would pull
      // the follower to this copy whenever the other one is played
      const q = Math.round(settings.queryLength * FRAME_RATE);
      const clear = seg.map((b) => {
        const qs = [];
        for (let i = Math.max(i0, b.i1 - q + 1); i <= b.i1; i++) qs.push(log.frameAt(i));
        const { row, background: bg } = searcher.search(qs);
        if (!row) return false;
        let right = Infinity, rival = Infinity;
        for (let c = 0; c < row.length; c++) {
          const pp = score.played[searcher.endFrame[c]];
          if (pp === b.p) right = Math.min(right, row[c]);
          else if (pp < b.p - 2 || pp > b.p + 2) rival = Math.min(rival, row[c]);
        }
        return right <= cfg.ownRatio * bg && right < cfg.aloneRatio * rival;
      });
      why(`  bars clear: ${clear.map((x) => (x ? "+" : "-")).join("")}`);
      for (let a = 0; a < seg.length;) {
        if (!clear[a]) { a++; continue; }
        let z = a;
        while (z + 1 < seg.length && clear[z + 1]) z++;
        const part = seg.slice(a, z + 1);
        a = z + 1;
        const j0 = part[0].i0, j1 = part[part.length - 1].i1;
        if (part.length < cfg.minBars || (j1 - j0 + 1) / FRAME_RATE < cfg.minSeconds) continue;
        const played = new Int16Array(j1 - j0 + 1);
        for (const b of part) played.fill(b.p, b.i0 - j0, b.i1 - j0 + 1);
        out.push({ played0: part[0].p, played1: part[part.length - 1].p, feats: sliceFeatures(log, j0, j1), played, t0: log.time[j0] });
      }
    }
  }
  return out;
}

// Does take `b` match take `a` on the bars they share? Returns the shared bars { from, to } or null.
export function agree(a, b, cfg = LEARN_SETTINGS, settings) {
  const from = Math.max(a.played0, b.played0), to = Math.min(a.played1, b.played1);
  if (to - from + 1 < cfg.minBars) return null;
  const part = (t) => {
    let k0 = -1, k1 = -1;
    for (let k = 0; k < t.played.length; k++) if (t.played[k] >= from && t.played[k] <= to) { if (k0 < 0) k0 = k; k1 = k; }
    return [k0, k1];
  };
  const [a0, a1] = part(a), [b0, b1] = part(b);
  if (a0 < 0 || b0 < 0) return null;
  const sec = {
    length: a1 - a0 + 1,
    chroma: a.feats.chroma.subarray(a0 * 12, (a1 + 1) * 12), onset: a.feats.onset.subarray(a0 * 12, (a1 + 1) * 12), sound: a.feats.sound.subarray(a0, a1 + 1),
  };
  const searcher = new Searcher(sec, settings);
  const query = [];
  for (let k = b0; k <= b1; k++) query.push(frameOf(b.feats, k));
  const best = searcher.search(query).candidates[0];
  // the whole of b's share must fit, ending near the end of a's share
  if (!best || best.cost > cfg.agreeCost || best.frame < sec.length - Math.round(1.5 * FRAME_RATE)) return null;
  return { from, to };
}

// A section made from take `t` over played bars from..to, with page turns from the sheet music
export function learnedSection(t, from, to, order, measures, cfg = LEARN_SETTINGS) {
  let k0 = -1, k1 = -1;
  for (let k = 0; k < t.played.length; k++) if (t.played[k] >= from && t.played[k] <= to) { if (k0 < 0) k0 = k; k1 = k; }
  const frames = [];
  for (let k = k0; k <= k1; k++) {
    const f = frameOf(t.feats, k);
    frames.push({ chroma: Float32Array.from(f.chroma), onset: Float32Array.from(f.onset), sounding: f.sounding });
  }
  const pageOf = (p) => measures[order[p]].page;
  const turns = [];
  for (let k = k0 + 1; k <= k1; k++) {
    const p = t.played[k];
    if (p === t.played[k - 1] || pageOf(p) === pageOf(t.played[k - 1])) continue;
    // a beat before the new page's first bar, at the pianist's own pace in the bar before
    let a = k - 1;
    while (a > k0 && t.played[a - 1] === t.played[k - 1]) a--;
    const beat = ((k - a) / Math.max(0.25, measures[order[t.played[k - 1]]].quarters || 4)) * cfg.leadBeats;
    turns.push({ frame: Math.max(0, Math.round(k - k0 - beat)), page: pageOf(p) });
  }
  const sec = makeLesson(frames, turns, { startPage: pageOf(t.played[k0]), learned: true, learnedAt: Date.now(), bars: [from, to] });
  sec.played = new Int16Array(sec.length);
  sec.measure = new Int16Array(sec.length);
  for (let j = 0; j < sec.length; j++) { sec.played[j] = t.played[k0 + sec.source[j]]; sec.measure[j] = order[sec.played[j]]; }
  delete sec.source;
  return sec;
}

// After a session: new candidates are compared with the pending ones (earlier takes); agreeing pairs become learned
// sections (replacing older learned sections of mostly the same bars). Returns { sections (learned, all), pending,
// added: [{ from, to }] }.
export function learn({ fresh, pending = [], learned = [], order, measures, settings, cfg = LEARN_SETTINGS }) {
  const added = [];
  let sections = learned.slice();
  const stillPending = pending.slice();
  for (const c of fresh) {
    let done = false;
    for (const old of stillPending) {
      if (old.t0 === c.t0) continue;
      const shared = agree(old, c, cfg, settings);
      if (!shared) continue;
      const sec = learnedSection(c, shared.from, shared.to, order, measures, cfg);
      // newer playing replaces older learned playing of mostly the same bars
      sections = sections.filter((s) => {
        const [a, b] = s.bars, overlap = Math.min(b, shared.to) - Math.max(a, shared.from) + 1;
        return overlap < 0.5 * (b - a + 1);
      });
      sections.push(sec);
      added.push(shared);
      done = true;
      break;
    }
    stillPending.push(c); // kept either way: a third take can agree with it later
    if (done) continue;
  }
  // limits
  const secs = (x) => x.feats.sound.length / FRAME_RATE;
  while (stillPending.reduce((s, x) => s + secs(x), 0) > cfg.maxPendingSeconds) stillPending.shift();
  sections.sort((a, b) => a.learnedAt - b.learnedAt);
  while (sections.reduce((s, x) => s + x.length / FRAME_RATE, 0) > cfg.maxLearnedSeconds) sections.shift();
  return { sections, pending: stillPending, added };
}

// Bars for learning, from the sheet music's section: [{ page, quarters }] per measure (quarters from barInfo)
export function barsOf(scoreSection, barInfo) {
  const flat = flatten({ version: 2, sections: [scoreSection] });
  const out = barInfo.map((b) => ({ page: 0, quarters: b.quarters || 4 }));
  for (let j = flat.length - 1; j >= 0; j--) { const m = flat.measure[j]; if (m >= 0 && out[m]) out[m].page = flat.pageAt[j]; }
  return out;
}
