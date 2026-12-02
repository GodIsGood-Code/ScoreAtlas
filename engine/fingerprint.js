// Piano fingerprint (calibration): how each key of the pianist's own piano sounds through their iPad's microphone in
// their room (how strong each overtone is, how loud the key is), so the sheet music can be played by a synthesizer
// that sounds like that piano instead of a textbook one.
//
// Learned from any playing where it's known which notes sound when (a calibration scale, or a passage followed with
// confidence): the per-pitch energies the listening engine measures (features.js `energy`, 76 pitches from A1) are
// explained as a sum of one template per key, weighted by how strongly that key sounds (the note-recognition model's
// activations), solved by non-negative least squares (multiplicative updates). From each template come the strengths
// of its first overtones, which the synthesizer then uses (synth.js `voice`).
const MIN_MIDI = 33, PITCHES = 76, KEYS = 88, PARTIALS = 10;
const binOf = (midi, h) => Math.round(midi + 12 * Math.log2(h)) - MIN_MIDI;

// energy: [Float32Array(76)] per frame; acts: [Float32Array(88)] per frame (0..1, which keys sound). Returns templates
// as Float32Array(88*76) (row = key from A0) and how much evidence each key had.
export function learnTemplates(energy, acts, { iters = 40, floor = 0.15, maxKeys = 88 } = {}) {
  const n = energy.length;
  const T = new Float32Array(KEYS * PITCHES);
  // start from a plain harmonic comb
  for (let k = 0; k < KEYS; k++) for (let h = 1; h <= PARTIALS; h++) { const b = binOf(k + 21, h); if (b >= 0 && b < PITCHES) T[k * PITCHES + b] += 1 / h; }
  // the frames and keys that count (something sounding, keys clearly on)
  const rows = [];
  const support = new Float32Array(KEYS);
  for (let i = 0; i < n; i++) {
    const keys = [];
    for (let k = 0; k < KEYS; k++) if (acts[i][k] > floor) { keys.push([k, acts[i][k]]); support[k] += acts[i][k]; }
    if (!keys.length || keys.length > maxKeys) continue; // (a calibration scale: one key at a time is cleanest)
    let e = 0;
    for (let p = 0; p < PITCHES; p++) e += energy[i][p];
    if (e <= 0) continue;
    rows.push({ keys, E: energy[i], scale: 1 / e }); // each frame normalized: loudness differs, the colour shouldn't
  }
  const num = new Float32Array(KEYS * PITCHES), den = new Float32Array(KEYS * PITCHES), model = new Float32Array(PITCHES);
  for (let it = 0; it < iters; it++) {
    num.fill(0); den.fill(0);
    for (const r of rows) {
      model.fill(0);
      for (const [k, a] of r.keys) for (let p = 0; p < PITCHES; p++) model[p] += a * T[k * PITCHES + p];
      for (const [k, a] of r.keys) {
        for (let p = 0; p < PITCHES; p++) {
          num[k * PITCHES + p] += a * r.E[p] * r.scale;
          den[k * PITCHES + p] += a * model[p] * r.scale;
        }
      }
    }
    for (let j = 0; j < T.length; j++) if (den[j] > 0) T[j] *= num[j] / den[j];
  }
  return { templates: T, support };
}

// The synthesizer's voice from the templates: overtone strengths per key (Float32Array(88*10)), the key's own loudness
// folded in. Keys with little evidence borrow from the nearest well-heard key (shifted), else keep the textbook shape.
// shape: keep each key's tone colour (overtones relative to each other) but not its loudness; blend: how much of the
// learned voice to use (the rest the textbook 1/h)
export function voiceFrom({ templates: T, support }, { minSupport = 20, shape = false, blend = 1 } = {}) {
  const amps = new Float32Array(KEYS * PARTIALS);
  const good = [];
  for (let k = 0; k < KEYS; k++) if (support[k] >= minSupport) good.push(k);
  const raw = (k, h) => { const b = binOf(k + 21, h); return b >= 0 && b < PITCHES ? Math.sqrt(Math.max(0, T[k * PITCHES + b])) : 0; };
  let ref = 0;
  for (const k of good) ref += raw(k, 1) + raw(k, 2);
  ref = good.length ? ref / (2 * good.length) : 1;
  for (let k = 0; k < KEYS; k++) {
    let src = k;
    if (support[k] < minSupport) {
      if (!good.length) src = -1;
      else src = good.reduce((a, b) => (Math.abs(b - k) < Math.abs(a - k) ? b : a));
    }
    for (let h = 1; h <= PARTIALS; h++) {
      // (a borrowed key: the same overtone of the nearest heard key; below the lowest pitch measured, the textbook)
      const v = src >= 0 ? raw(src, h) / (ref || 1) : 0;
      amps[k * PARTIALS + h - 1] = src >= 0 && (raw(src, 1) > 0 || h > 1) ? v : 1 / h;
    }
  }
  const book = Array.from({ length: PARTIALS }, (_, h) => 1 / (h + 1)), bookSum = book.reduce((a, b) => a + b, 0);
  for (let k = 0; k < KEYS; k++) {
    const row = amps.subarray(k * PARTIALS, (k + 1) * PARTIALS);
    if (shape) { const sum = row.reduce((a, b) => a + b, 0); if (sum > 0) for (let h = 0; h < PARTIALS; h++) row[h] *= bookSum / sum; }
    if (blend < 1) for (let h = 0; h < PARTIALS; h++) row[h] = blend * row[h] + (1 - blend) * book[h];
  }
  return { amps, partials: PARTIALS, learnedKeys: good.length };
}
