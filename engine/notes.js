// Following by notes: instead of comparing the microphone's sound with a synthesized piano, compare the notes a
// note-recognition model hears (Basic Pitch, see pitch.js) with the notes written in the sheet music. A real piano
// and the synthesizer sound different; the notes they play don't. On the Schumann memo this found the right place
// more often (lookups 52% → 58%).
//
// Both sides become the same kind of frame as features.js gives (50 a second, 12 note names): `chroma` (which note
// names are sounding) and `onset` (which were just struck), so the follower works unchanged.
//  - heard: from the model's note activations (88 keys, about 86 frames a second): activations over `floor` count
//  - written: from the sheet music's notes laid out in time (scorelesson's timeline): a note sounds for its written
//    length and rings softly a little longer (`ring`), as a piano does

export const NOTE_SETTINGS = {
  floor: 0.2, // model activations below this are taken for noise (0.05: 16% right, 0.15: 57%, 0.2: 58% on the memo)
  ring: 0.6, // seconds a written note keeps sounding (at half strength, fading) after its written end
  onsetDecay: 0.85, // how long a struck note stays "just struck" (per frame), as in features.js
  modelRate: 22050 / 256, // the model's frames per second
  hop: 0.5, // live: seconds between runs of the model (each run hears the last 2 s)
  delay: 0.75, // live: seconds the notes lag behind the sound (hop, the model's own time, margin)
};

const unit = (v) => {
  let s = 0;
  for (let i = 0; i < v.length; i++) s += v[i] * v[i];
  if (s < 1e-20) { v.fill(0); return v; }
  s = 1 / Math.sqrt(s);
  for (let i = 0; i < v.length; i++) v[i] *= s;
  return v;
};

// Heard notes: turns the model's frames into note-name frames. Feed model frames with push(time, acts, onsets);
// at(time) gives { chroma, onset } for a moment (the nearest model frame at or before it).
export class HeardNotes {
  constructor(cfg = NOTE_SETTINGS) {
    this.cfg = cfg;
    this.frames = []; // [{ t, chroma, onset }] in time order (raw onset strengths, before the decay)
    this.env = new Float32Array(12);
    this.lastAt = -1;
  }
  push(t, acts, onsets) {
    const { floor } = this.cfg;
    const c = new Float32Array(12), o = new Float32Array(12);
    for (let p = 0; p < 88; p++) {
      const q = (p + 21) % 12;
      if (acts[p] > floor) c[q] += acts[p] - floor;
      if (onsets[p] > floor) o[q] = Math.max(o[q], onsets[p] - floor);
    }
    if (this.frames.length && t <= this.frames[this.frames.length - 1].t) {
      // a later run of the model re-hears the same moment: keep the newer word
      while (this.frames.length && this.frames[this.frames.length - 1].t >= t - 1e-6) this.frames.pop();
    }
    this.frames.push({ t, chroma: unit(c), onset: o });
    if (this.frames.length > 4000) this.frames.splice(0, 1000);
  }
  // the newest moment heard
  get until() { return this.frames.length ? this.frames[this.frames.length - 1].t : -Infinity; }
  // note-name frame for `time`; call with increasing times (the "just struck" envelope runs forward)
  at(time) {
    const F = this.frames;
    let lo = 0, hi = F.length - 1, k = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (F[m].t <= time) { k = m; lo = m + 1; } else hi = m - 1; }
    const f = k >= 0 ? F[k] : null;
    const env = this.env;
    for (let q = 0; q < 12; q++) env[q] = Math.max(f && k !== this.lastAt ? f.onset[q] : 0, env[q] * this.cfg.onsetDecay);
    this.lastAt = k;
    return { chroma: f ? f.chroma : new Float32Array(12), onset: unit(Float32Array.from(env)) };
  }
}

// Written notes: note-name frames for given times (seconds on the timeline of `notes`: [{ midi, t0, t1 }]).
// Returns { chroma: Float32Array(n*12), onset: Float32Array(n*12) } for times[0..n-1] (increasing).
export function writtenNotes(notes, times, cfg = NOTE_SETTINGS, ringOf = null) {
  const n = times.length, rate = 50;
  const t0 = times.length ? times[0] : 0, span = Math.ceil(((times[n - 1] || 0) - t0) * rate) + 2;
  // on a 50-a-second grid first, then sampled at the asked times
  const act = new Float32Array(span * 12), on = new Float32Array(span * 12);
  for (const nt of notes) {
    const q = nt.midi % 12;
    const a = Math.round((nt.t0 - t0) * rate), len = Math.max(1, Math.round((nt.t1 - nt.t0) * rate));
    const ringSec = ringOf ? ringOf(nt) : cfg.ring, ring = Math.max(1, Math.round(ringSec * rate));
    for (let i = Math.max(0, a); i < Math.min(span, a + len + ring); i++) {
      const k = i - a, w = k < len ? 1 : 0.5 * (1 - (k - len) / ring);
      if (w > act[i * 12 + q]) act[i * 12 + q] = w;
    }
    if (a >= 0 && a < span) on[a * 12 + q] = 1;
  }
  const chroma = new Float32Array(n * 12), onset = new Float32Array(n * 12);
  const env = new Float32Array(12);
  let g = 0;
  for (let i = 0; i < n; i++) {
    const target = Math.round((times[i] - t0) * rate);
    for (; g <= target && g < span; g++) for (let q = 0; q < 12; q++) env[q] = Math.max(on[g * 12 + q], env[q] * cfg.onsetDecay);
    const gi = Math.min(span - 1, Math.max(0, target));
    const c = act.slice(gi * 12, gi * 12 + 12);
    chroma.set(unit(c), i * 12);
    onset.set(unit(Float32Array.from(env)), i * 12);
  }
  return { chroma, onset };
}

// A lesson in which every section's note-name frames (nchroma/nonset) take the place of the sound's, for following by
// notes; null when a section has none (taught before notes were heard), then the piece is followed by sound.
export function noteView(lesson) {
  if (!lesson) return null;
  const sections = lesson.version >= 2 ? lesson.sections : [lesson];
  if (!sections.length || sections.some((s) => !s.nchroma || !s.nonset)) return null;
  return { version: 2, sections: sections.map((s) => ({ ...s, chroma: s.nchroma, onset: s.nonset })) };
}
