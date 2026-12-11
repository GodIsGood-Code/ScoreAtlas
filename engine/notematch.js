// Following by notes (1.2): the notes heard (Basic Pitch) lined up with the written notes.
// The written notes are grouped into events (notes that begin together). The notes heard, oldest first, are placed on
// events in order (pitch-in-chord, after Peter, Hu & Widmer 2025): each note sits on an event; a note whose pitch the
// event doesn't hold costs `miss` (an octave off: `octave`); moving on skips the events between at `skip` each; a new
// onset on the same event (a repeat, an arpeggio) costs half a skip. row() gives, for every event, the cost (per note
// heard) of the best placing that ends there: low where the last notes heard were most likely played.
// Octaves matter: matching by note names only found the right place a third as often on the owner's memos.

export const MATCH_SETTINGS = {
  miss: 1, // a note heard that its event doesn't hold
  octave: 0.5, // ... but the event holds it an octave up or down
  skip: 1, // each written event passed over
  chord: 0.05, // notes heard within this many seconds of the one before count as one chord
  window: 2.5, // seconds of notes heard that are lined up (used by the belief)
};

export class NoteMatcher {
  // written: { frame: Int32Array, midi: Uint8Array, t: Float32Array } (see scorelesson.js), sorted by t;
  // offset: added to every frame (where the section starts in a flattened lesson)
  constructor(written, settings = MATCH_SETTINGS, offset = 0) {
    this.cfg = settings;
    const n = written.t.length, frame = [], t = [], pitches = [];
    for (let i = 0; i < n; i++) {
      const k = t.length - 1;
      if (k >= 0 && Math.abs(written.t[i] - t[k]) < 0.001) pitches[k].add(written.midi[i]);
      else { frame.push(written.frame[i] + offset); t.push(written.t[i]); pitches.push(new Set([written.midi[i]])); }
    }
    const M = t.length;
    this.events = { frame: Int32Array.from(frame), t: Float64Array.from(t), pitches };
    this.length = M;
    // per event and pitch: 2 written, 1 written an octave up or down, 0 not (a flat table: fast lookups)
    const has = new Uint8Array(M * 128);
    for (let j = 0; j < M; j++) for (const m of pitches[j]) {
      has[j * 128 + m] = 2;
      if (m >= 12 && !has[j * 128 + m - 12]) has[j * 128 + m - 12] = 1;
      if (m + 12 < 128 && !has[j * 128 + m + 12]) has[j * 128 + m + 12] = 1;
    }
    this.has = has;
    this.prev = new Float64Array(M);
    this.cur = new Float64Array(M);
  }

  // notes: [{ t, midi }] heard, any order. Returns the cost per note of ending on each event, or null with fewer than 3.
  row(notes) {
    if (!notes || notes.length < 3 || !this.length) return null;
    const q = [...notes].sort((a, b) => a.t - b.t || a.midi - b.midi);
    const { miss, octave, skip, chord } = this.cfg, M = this.length, has = this.has;
    let prev = this.prev, cur = this.cur;
    const costs = [miss, octave, 0];
    let m = q[0].midi;
    for (let j = 0; j < M; j++) prev[j] = costs[has[j * 128 + m]];
    for (let i = 1; i < q.length; i++) {
      const stay = q[i].t - q[i - 1].t < chord ? 0 : skip * 0.5;
      m = q[i].midi;
      let run = Infinity; // the best way to arrive at j from an earlier event, skipping the ones between
      for (let j = 0; j < M; j++) {
        let b = prev[j] + stay;
        if (run < b) b = run;
        cur[j] = b + costs[has[j * 128 + m]];
        run = Math.min(run + skip, prev[j]);
      }
      const x = prev; prev = cur; cur = x;
    }
    const out = new Float64Array(M);
    for (let j = 0; j < M; j++) out[j] = prev[j] / q.length;
    return out;
  }

  // A row as a cost per coarse place of the searcher: the latest event at or before the place (the lowest of the
  // events that fall in the same place); places before any event of their section, or in sections without written
  // notes, cost 1.
  byCoarse(row, searcher) {
    const M = searcher.coarse.length, out = new Float64Array(M).fill(NaN);
    const fr = this.events.frame;
    for (let j = 0; j < this.length; j++) {
      const c = searcher.coarseIndex(fr[j]);
      if (!(out[c] <= row[j])) out[c] = row[j];
    }
    let carry = 1;
    for (let c = 0; c < M; c++) {
      if (c > 0 && searcher.first[c] !== searcher.first[c - 1]) carry = 1; // a new section
      if (Number.isNaN(out[c])) out[c] = carry;
      else carry = lastOf(this, searcher, c, row);
    }
    return out;
  }
}

// The cost of the latest event that falls in coarse place c (carried on to the places after it)
function lastOf(matcher, searcher, c, row) {
  // events are in time (and frame) order: find the last one whose place is c
  const fr = matcher.events.frame, end = searcher.endFrame[c];
  let lo = 0, hi = matcher.length - 1, k = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (fr[mid] <= end) { k = mid; lo = mid + 1; } else hi = mid - 1; }
  return k >= 0 ? row[k] : 1;
}
