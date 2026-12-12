// The sound of a real piano, learned from recordings (tools/lref/train.py; the model is engine/lrefmodel.js): what each
// key's sound looks like to the FeatureExtractor's 76 pitch energies (T), how it fades while held (G, per register, by
// time since the press), after the key comes up (H: dampers, or the pedal keeping them up, by time since the release)
// and, in models that have it, how each partial fades at its own rate (D, by register and distance above the key).
// scoreSection uses it for the reference's note names (chroma) in place of the synth's, which sound unlike a real
// pedaled piano (the synth stays for everything else: when the music sounds, just-struck notes, the room's hiss).
//   notes: [{ midi, t0, t1 }] in seconds; times: each frame's moment on the notes' timeline (a frame's time is its
//   window's end). Returns Float32Array(frames * 12): unit chroma, all zero where the model has nothing sounding.
export function learnedChroma(model, notes, times) {
  const { P, MIN, center, AK, RK, REG, T, G, H, floor, D, OFF0 } = model;
  const regOf = (k) => { let r = 0; while (r + 1 < REG.length - 1 && k + 21 >= REG[r + 1]) r++; return r; };
  const interp = (K, V, x) => {
    if (x <= K[0]) return V[0];
    if (x >= K[K.length - 1]) return V[V.length - 1];
    let i = 0;
    while (K[i + 1] <= x) i++;
    const w = (x - K[i]) / (K[i + 1] - K[i]);
    return V[i] * (1 - w) + V[i + 1] * w;
  };
  const ns = notes.filter((n) => n.midi >= 21 && n.midi <= 108).sort((a, b) => a.t0 - b.t0);
  // the melody (the highest note starting together, as the synth finds it) may sound louder: model.topGain
  const topGain = model.topGain || 1, hiAt = new Map();
  if (topGain !== 1) for (const n of ns) { const k = Math.round(n.t0 * 50); if (!(hiAt.get(k) >= n.midi)) hiAt.set(k, n.midi); }
  const out = new Float32Array(times.length * 12), E = new Float64Array(P), C = new Float64Array(12);
  let next = 0;
  const active = [];
  for (let f = 0; f < times.length; f++) {
    const c = times[f] - center;
    while (next < ns.length && ns[next].t0 - 0.06 <= c) active.push(ns[next++]);
    E.fill(0);
    for (let i = active.length - 1; i >= 0; i--) {
      const n = active[i];
      if (c > Math.min(n.t1 + 4, n.t0 + 10)) { active.splice(i, 1); continue; } // as in training: silent by then
      const k = n.midi - 21, r = regOf(k), a = c - n.t0;
      let env = interp(AK, G[r], a);
      if (c >= n.t1) env *= interp(RK, H[r], c - n.t1);
      if (topGain !== 1 && hiAt.get(Math.round(n.t0 * 50)) === n.midi) env *= topGain;
      const t = T[k];
      if (D) {
        const Dr = D[r], age = Math.max(a, 0), kp = k + 21 - MIN, last = Dr.length - 1;
        for (let p = 0; p < P; p++) {
          const o = Math.min(last, Math.max(0, p - kp + OFF0));
          E[p] += env * t[p] * Math.exp(-age * Dr[o]);
        }
      } else for (let p = 0; p < P; p++) E[p] += env * t[p];
    }
    let mx = 0;
    for (let p = 0; p < P; p++) if (E[p] > mx) mx = E[p];
    if (mx <= 1e-12) continue;
    // as the FeatureExtractor makes chroma: loudness compressed against the loudest pitch, by note name
    C.fill(0);
    for (let p = 0; p < P; p++) { const e = E[p] - floor * mx; if (e > 0) C[(p + MIN) % 12] += Math.log1p((30 * e) / mx); }
    let s = 0;
    for (let q = 0; q < 12; q++) s += C[q] * C[q];
    if (s <= 1e-20) continue;
    s = 1 / Math.sqrt(s);
    for (let q = 0; q < 12; q++) out[f * 12 + q] = C[q] * s;
  }
  return out;
}
