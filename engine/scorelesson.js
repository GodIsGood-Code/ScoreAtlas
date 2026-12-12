// Builds a lesson section from sheet music instead of a taught playthrough: the score's notes are played by
// the synthesizer, in the order the measures are played (repeats, D.C. and so on), and the page turns come
// from where the score's pages end. The section also remembers which measure each moment belongs to,
// for the measure highlight.

import { FeatureExtractor, FRAME_RATE } from "./features.js";
import { makeLesson } from "./follower.js";
import { playOrder, timeline, sameBars, fitMeters } from "./score.js";
import { synthesize, SYNTH_SETTINGS } from "./synth.js";
import { writtenNotes } from "./notes.js";
import { learnedChroma } from "./lref.js";
import { LEARNED_SOUND } from "./lrefmodel.js";

export const SCORE_SETTINGS = {
  sampleRate: 22050,
  leadBeats: 1, // turn the page this many beats before the new page starts (on top of the follower's own lead)
  // the reference's note names: "synth" (the app's synthesizer) or "learned" (a real piano's sound, engine/lref.js);
  // learnedMix blends the two (1 = learned only). Sections carry the sound they were made with (section.refSound).
  refSound: "synth",
  learnedMix: 1,
  // optional: pedal ("bar": notes held to the end of their bar), voice (overtone strengths per key; from the calibration tried in 0.8), trust (doubtful
  // bars count less: barTrust; tried, not used: 58.6% → 53.4% on the owner's memo), ring (seconds), withNotes
};

// The learned sound a section is made with (settings.model for tests, else the app's), or null for the synth's
const soundOf = (settings) => (settings.refSound === "learned" ? settings.model || LEARNED_SOUND : null);
// What a section made with these settings sounds like, so the app can tell when a piece needs making again
export function soundTag(settings = SCORE_SETTINGS) {
  const m = soundOf(settings);
  return m ? `learned:${m.id || "?"}:${settings.learnedMix ?? 1}` : "synth";
}

// How much each measure's notes can be trusted (1 = fully): a bar whose length doesn't add up to what the bars around it
// hold was probably misread (a missed tuplet, a wrong note value, a lost or extra barline), and its notes with it
export function barTrust(score, { doubtful = 0.5, slack = 0.15 } = {}) {
  const ms = score.measures;
  return ms.map((m, i) => {
    const near = [];
    for (let k = Math.max(0, i - 4); k <= Math.min(ms.length - 1, i + 4); k++) if (k !== i && ms[k].quarters > 0) near.push(ms[k].quarters);
    if (near.length < 3 || !(m.quarters > 0)) return 1;
    near.sort((a, b) => a - b);
    const usual = near[near.length >> 1];
    return Math.abs(m.quarters - usual) > slack * usual ? doubtful : 1;
  });
}

export function scoreSection(score, settings = SCORE_SETTINGS) {
  // bars the reader made too long squeezed back to the meter (score.js fitMeters; fitMeter: false leaves them)
  if (settings.fitMeter !== false) score = fitMeters(score).score;
  const order = playOrder(score);
  if (!order.length) throw new Error("The sheet music has no measures.");
  let { starts, notes, tempoAt } = timeline(score, order);
  // pedaling like the pianist: notes held to the end of their bar (pedal changed with the bar), or ringing longer
  if (settings.pedal === "bar") notes = notes.map((n) => ({ ...n, t1: Math.max(n.t1, starts[n.played + 1] ?? n.t1) }));
  if (!notes.length) throw new Error("No notes were found in the sheet music.");
  const audio = synthesize(notes, settings.sampleRate, settings.ring !== undefined ? { ...SYNTH_SETTINGS, ring: settings.ring } : undefined, settings.voice || null);
  const frames = [];
  const fx = new FeatureExtractor(settings.sampleRate, (f) => frames.push(f));
  // Quiet first, so the extractor learns the room, and a faint hiss throughout like any real
  // recording (pure digital silence would make the extractor take the music itself for the room's background)
  const offset = 1.5; // well past the extractor's half second of learning the room (its first frame comes 0.1 s in)
  const lead = Math.round(offset * settings.sampleRate);
  const all = new Float32Array(lead + audio.length);
  all.set(audio, lead);
  let seed = 12345;
  for (let i = 0; i < all.length; i++) {
    seed = (seed * 1103515245 + 12345) >>> 0;
    all[i] += ((seed / 4294967296) - 0.5) * 0.0006;
  }
  for (let i = 0; i < all.length; i += 2048) fx.push(all.subarray(i, i + 2048));
  // a real piano's note names where the synth sounds (the synth still says when the music sounds and what was just struck)
  const learned = settings.refSound === "learned" ? soundOf(settings) : null;
  if (learned) {
    const ch = learnedChroma(learned, notes, frames.map((f) => f.time - offset)), a = settings.learnedMix ?? 1;
    frames.forEach((f, i) => {
      const c = ch.subarray(i * 12, i * 12 + 12);
      if (!f.sounding || !c.some((x) => x > 0)) return;
      if (a >= 1) { f.chroma = c; return; }
      const m = new Float32Array(12);
      let s = 0;
      for (let q = 0; q < 12; q++) { m[q] = a * c[q] + (1 - a) * f.chroma[q]; s += m[q] * m[q]; }
      s = s > 0 ? 1 / Math.sqrt(s) : 0;
      for (let q = 0; q < 12; q++) m[q] *= s;
      f.chroma = m;
    });
  }

  // the written notes' note names at each frame, for following by notes (engine/notes.js; tests only for now: it lost
  // to following by sound on the owner's memo, 54.9% against 58.6%)
  if (settings.withNotes) {
    const written = writtenNotes(notes, frames.map((f) => f.time - offset - 0.04), undefined, settings.ring !== undefined ? () => settings.ring : settings.ringOf);
    frames.forEach((f, i) => { f.nchroma = written.chroma.subarray(i * 12, i * 12 + 12); f.nonset = written.onset.subarray(i * 12, i * 12 + 12); });
  }
  const frameAt = (t) => {
    const k = frames.findIndex((f) => f.time - offset >= t);
    return k < 0 ? frames.length - 1 : k;
  };
  const pageOf = (k) => score.measures[order[k]].page;
  const turns = [];
  for (let k = 1; k < order.length; k++) {
    if (pageOf(k) === pageOf(k - 1)) continue;
    const lead = (settings.leadBeats * 60) / tempoAt(k);
    turns.push({ frame: frameAt(Math.max(starts[k - 1], starts[k] - lead)), page: pageOf(k) });
  }
  // which played measure each frame belongs to (the frame describes the sound up to its time)
  const playedAt = new Int16Array(frames.length);
  let k = 0;
  frames.forEach((f, i) => {
    const t = f.time - offset - 0.04;
    while (k + 1 < order.length && starts[k + 1] <= t) k++;
    playedAt[i] = k;
  });
  const section = makeLesson(frames, turns, { startPage: pageOf(0), fromScore: true, taughtAt: Date.now() });
  section.measure = new Int16Array(section.length);
  section.played = new Int16Array(section.length); // the played-order index (repeats counted twice)
  const trust = settings.trust ? barTrust(score, settings.trust) : null;
  if (trust) section.trust = new Float32Array(section.length);
  if (settings.keepTimes) section.times = new Float32Array(section.length); // each frame's moment on the timeline
  for (let j = 0; j < section.length; j++) {
    if (settings.keepTimes) section.times[j] = frames[section.source[j]].time - offset;
    section.played[j] = playedAt[section.source[j]];
    section.measure[j] = order[section.played[j]];
    if (trust) section.trust[j] = trust[section.measure[j]];
  }
  // The written notes in played order with the frame where each begins, for following by notes (engine/notematch.js)
  {
    const sorted = [...notes].sort((a, b) => a.t0 - b.t0 || a.midi - b.midi), n = sorted.length, src = section.source;
    const written = { frame: new Int32Array(n), midi: new Uint8Array(n), t: new Float32Array(n) };
    let j = 0, raw = 0;
    for (let i = 0; i < n; i++) {
      // the first frame at or after the onset (a frame describes the sound up to its time, see playedAt)
      while (raw + 1 < frames.length && frames[raw].time - offset < sorted[i].t0 + 0.05) raw++;
      while (j + 1 < src.length && src[j] < raw) j++;
      written.frame[i] = j;
      written.midi[i] = sorted[i].midi;
      written.t[i] = sorted[i].t0;
    }
    section.written = written;
  }
  delete section.source;
  section.sameAs = Int16Array.from(sameBars(score)); // bars with the same notes (see search.js opinions)
  section.refSound = soundTag(settings); // (section.sound is the per-frame "music sounding" flags)
  return section;
}
