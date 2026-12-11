// Notes from Transkun's interval scores (option 1: Transkun 2.0, MIT, Yujia Yan; its network runs on the iPad as
// `transkun.onnx` and gives, for each of the 88 keys, a score for every interval [begin, end] of frames in a 16 s
// clip; this is its decoder, the semi-Markov Viterbi of transkun/CRF/NeuralSemiCRFInterval.py, written out). The
// Swift side (native/plugins/transkun) runs the same steps; this copy is the reference the tests check it against.

export const TRANSKUN = {
  fs: 44100, hop: 1024, win: 4096, seconds: 16, keys: 88, lowest: 21, // A0
};
export const FRAMES = Math.ceil((TRANSKUN.seconds * TRANSKUN.fs) / TRANSKUN.hop) + 1; // 691
export const FRAME_SECONDS = TRANSKUN.hop / TRANSKUN.fs;
export const CLIP = TRANSKUN.seconds * TRANSKUN.fs; // 705600 samples
export const MELS = 229, WINDOWS = 6, BINS = TRANSKUN.win / 2 + 1; // 2049

// The tables of transkun-front.bin (tools/transkun_export.py): 6 analysis windows of 4096, then mel filters [2049][229]
export function frontTables(bytes) {
  const all = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4);
  const wins = all.subarray(0, WINDOWS * TRANSKUN.win), mels = all.subarray(WINDOWS * TRANSKUN.win);
  if (mels.length !== BINS * MELS) throw new Error("transkun-front.bin has the wrong size");
  // each band's nonzero bins (the filters are triangles), for a quick product
  const lo = new Int32Array(MELS), hi = new Int32Array(MELS);
  for (let b = 0; b < MELS; b++) {
    lo[b] = BINS; hi[b] = -1;
    for (let k = 0; k < BINS; k++) if (mels[k * MELS + b] !== 0) { if (k < lo[b]) lo[b] = k; hi[b] = k; }
  }
  return { wins, mels, lo, hi };
}

// The network's input from 16 s of sound (CLIP samples at 44.1 kHz, oldest first): frame i holds the 4096 samples
// centered on sample i*1024 (zeros outside the clip); all frames scaled to mean 0 and standard deviation 1 together;
// each frame through the 6 windows, the power spectrum (orthonormal FFT), the mel filters and a log scale.
// Returns Float32Array [frame][band][window] (691 * 229 * 6).
export function features(clip, tables, fft) {
  const { win, hop } = TRANSKUN, T = FRAMES, half = win / 2;
  const at = (f, j) => { const s = f * hop - half + j; return s >= 0 && s < clip.length ? clip[s] : 0; };
  let sum = 0, sum2 = 0;
  for (let f = 0; f < T; f++) for (let j = 0; j < win; j++) { const v = at(f, j); sum += v; sum2 += v * v; }
  const n = T * win, mean = sum / n, std = Math.sqrt(Math.max(0, (sum2 - n * mean * mean) / (n - 1)));
  const scale = 1 / (std + 1e-8);
  const out = new Float32Array(T * MELS * WINDOWS), buf = new Float64Array(win), power = new Float64Array(BINS);
  const eps = 1e-5, logEps = Math.log(eps);
  for (let f = 0; f < T; f++) {
    for (let w = 0; w < WINDOWS; w++) {
      const wv = tables.wins.subarray(w * win, (w + 1) * win);
      for (let j = 0; j < win; j++) buf[j] = (at(f, j) - mean) * scale * wv[j];
      fft.power(buf, power);
      for (let b = 0; b < MELS; b++) {
        let m = 0;
        for (let k = tables.lo[b]; k <= tables.hi[b]; k++) m += power[k] * tables.mels[k * MELS + b];
        m /= win; // orthonormal scaling of the power
        out[(f * MELS + b) * WINDOWS + w] = (Math.log(m + eps) - logEps) / -logEps;
      }
    }
  }
  return out;
}

// The interval scores from the network's outputs (q, k: [88][T][d], diag: [88][T]): S[key][end][begin] =
// q.k * |end - begin|, plus diag on end = begin. 32-bit, as the iPad does it.
export function scores(q, k, diag, T = FRAMES, d = 256, keys = TRANSKUN.keys) {
  const S = new Float32Array(keys * T * T);
  for (let key = 0; key < keys; key++) {
    const base = key * T * d;
    for (let e = 0; e < T; e++) {
      const row = key * T * T + e * T;
      for (let b = 0; b < T; b++) {
        let dot = 0;
        for (let j = 0; j < d; j++) dot += q[base + e * d + j] * k[base + b * d + j];
        S[row + b] = dot * Math.abs(e - b) + (e === b ? diag[key * T + e] : 0);
      }
    }
  }
  return S;
}

// The best set of non-overlapping intervals for one key. S: scores laid out [end][begin] (T*T, from `offset`);
// an interval [b, e] scores S[e][b], a single-frame note S[e][e] (taken when positive), a frame with no note 0.
// Returns [[b, e], ...] in time order.
export function viterbi(S, T, offset = 0) {
  const v = new Float64Array(T), ptr = new Int32Array(T);
  const s00 = S[offset];
  v[0] = s00 > 0 ? s00 : 0;
  for (let i = 1; i < T; i++) {
    const row = offset + i * T;
    let best = v[i - 1], sel = -1; // skip
    for (let b = 0; b < i; b++) {
      const c = v[b] + S[row + b];
      if (c > best) { best = c; sel = b; }
    }
    ptr[i] = sel;
    const d = S[row + i];
    v[i] = best + (d > 0 ? d : 0);
  }
  const out = [];
  let j = T - 1;
  while (j > 0) {
    const sel = ptr[j];
    if (S[offset + j * T + j] > 0) out.push([j, j]);
    if (sel < 0) j--;
    else { out.push([sel, j]); j = sel; }
  }
  if (s00 > 0) out.push([0, 0]);
  return out.reverse();
}

// All keys: notes { t, midi, dur } in seconds from the clip's start, sorted by time. Notes already sounding when the
// clip begins (interval from frame 0) are left out: only their end is in the clip.
export function decodeNotes(S, T = FRAMES) {
  const notes = [];
  for (let k = 0; k < TRANSKUN.keys; k++) {
    const midi = TRANSKUN.lowest + k;
    for (const [b, e] of viterbi(S, T, k * T * T)) {
      if (b === 0) continue;
      notes.push({ t: b * FRAME_SECONDS, midi, dur: Math.max(e - b, 1) * FRAME_SECONDS });
    }
  }
  return notes.sort((a, b) => a.t - b.t || a.midi - b.midi);
}
