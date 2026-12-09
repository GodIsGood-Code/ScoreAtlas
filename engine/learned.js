// The trained comparison (1.1): a small model trained on real grand-piano recordings (MAESTRO) that turns what the
// microphone hears and what the sheet music says into 12 numbers each, so they can be compared without the app's own
// synthesized piano sound in between. Used only for SEARCHING (finding where the pianist is at the start, after a pause
// or a jump); following from moment to moment keeps the chroma, which tells neighbouring moments apart better.
//
// Audio side: the 76 pitch energies (MIDI 33–108, from FeatureExtractor's keepEnergy) of the last 5 frames, each frame
// scaled to its loudest pitch and log-compressed, through a 380 → 192 → 96 → 11 network.
// Score side: for every pitch, whether a written note is held, how recently it was struck (0.1 s and 1.5 s decays) and
// how recently it ended (0.4 s, up to 3 s), over the last 8 s, folded into MIDI 33–108 by octaves: 304 → 192 → 96 → 11.
// Both are made unit length, scaled by √scale, and a constant 12th number √(1 − scale) is added, so one minus their
// dot product is scale × (1 − cosine): about the size of a chroma cost, which the follower's fixed margins expect.

export const LO = 33, HI = 108, P = 76;
export const LEARNED = { scale: 0.5 };
const pidx = (m) => { while (m < LO) m += 12; while (m > HI) m -= 12; return m - LO; };

// model: { ctx, audio: [[W, b] ×3], score: [[W, b] ×3], consts: { STRIKE, AGE, REL, LOOK, RELMAX } }, W as rows
export function prepareModel(model) {
  const layers = (L) => L.map(([W, b]) => {
    const rows = W.length, cols = W[0].length, flat = new Float32Array(rows * cols);
    W.forEach((r, i) => flat.set(r, i * cols));
    return { W: flat, b: Float32Array.from(b), rows, cols };
  });
  const m = { ctx: model.ctx, consts: model.consts, audio: layers(model.audio), score: layers(model.score) };
  // the score side's input is mostly zeros: its first layer is kept by input (column) for a sparse product
  const l = m.score[0], T = new Float32Array(l.rows * l.cols);
  for (let i = 0; i < l.rows; i++) for (let j = 0; j < l.cols; j++) T[j * l.rows + i] = l.W[i * l.cols + j];
  m.scoreT = T;
  return m;
}

function finish(v, scale) {
  let n = 0;
  for (let i = 0; i < v.length; i++) n += v[i] * v[i];
  n = Math.sqrt(n) || 1;
  const out = new Float32Array(12), k = Math.sqrt(scale) / n;
  for (let i = 0; i < 11; i++) out[i] = v[i] * k;
  out[11] = Math.sqrt(1 - scale);
  return out;
}

function dense({ W, b, rows, cols }, x, relu) {
  const o = new Float32Array(rows);
  for (let i = 0; i < rows; i++) {
    let s = b[i];
    const r = i * cols;
    for (let j = 0; j < cols; j++) s += W[r + j] * x[j];
    o[i] = relu && s < 0 ? 0 : s;
  }
  return o;
}

// The vector for a moment with nothing written (or nothing heard): only the constant part
export function blank(scale = LEARNED.scale) {
  const v = new Float32Array(12);
  v[11] = Math.sqrt(1 - scale);
  return v;
}

export class AudioEncoder {
  constructor(model, scale = LEARNED.scale) {
    this.m = model;
    this.scale = scale;
    this.hist = new Float32Array(model.ctx * P); // oldest first
    this.x = new Float32Array(model.ctx * P);
  }

  // frame: a FeatureExtractor frame with `energy`; returns its 12 numbers (blank when quiet)
  push(frame) {
    const E = frame.energy, h = this.hist;
    h.copyWithin(0, P);
    const last = h.subarray(h.length - P);
    last.fill(0);
    if (E && frame.sounding) {
      let mx = 0;
      for (let p = 0; p < P; p++) if (E[p] > mx) mx = E[p];
      if (mx > 0) for (let p = 0; p < P; p++) last[p] = Math.log1p((30 * E[p]) / mx);
    }
    if (!E || !frame.sounding) return blank(this.scale);
    const [a, b, c] = this.m.audio;
    return finish(dense(c, dense(b, dense(a, h, true), true), false), this.scale);
  }
}

// notes: [{ midi, t0, t1 }] in seconds, sorted by t0; times: moments in seconds → one Float32Array(12) per moment
export function scoreEmbeddings(model, notes, times, scale = LEARNED.scale) {
  const { STRIKE, AGE, REL, LOOK, RELMAX } = model.consts;
  const [l1, l2, l3] = model.score, T = model.scoreT, H = l1.rows;
  const x = new Float32Array(4 * P), h = new Float32Array(H);
  const out = new Array(times.length);
  let lo = 0;
  for (let k = 0; k < times.length; k++) {
    const t = times[k];
    x.fill(0);
    while (lo < notes.length && notes[lo].t0 < t - LOOK) lo++;
    let any = false;
    for (let i = lo; i < notes.length && notes[i].t0 <= t; i++) {
      const n = notes[i], p = pidx(n.midi), d = t - n.t0;
      if (t < n.t1) {
        any = true;
        x[p] = 1;
        x[p + P] = Math.max(x[p + P], Math.exp(-d / STRIKE));
        x[p + 2 * P] = Math.max(x[p + 2 * P], Math.exp(-d / AGE));
      } else if (t - n.t1 < RELMAX) {
        any = true;
        x[p + 3 * P] = Math.max(x[p + 3 * P], Math.exp(-(t - n.t1) / REL));
      }
    }
    if (!any) { out[k] = blank(scale); continue; }
    h.set(l1.b);
    for (let j = 0; j < x.length; j++) {
      const q = x[j];
      if (q === 0) continue;
      const o = j * H;
      for (let i = 0; i < H; i++) h[i] += q * T[o + i];
    }
    for (let i = 0; i < H; i++) if (h[i] < 0) h[i] = 0;
    out[k] = finish(dense(l3, dense(l2, h, true), false), scale);
  }
  return out;
}
