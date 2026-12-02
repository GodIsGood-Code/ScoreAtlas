// Sound translation: how the reference's note names come out through the pianist's piano and microphone. From moments
// where the follower was sure where the pianist was, pairs of (reference frame, live frame) give a 12 × 12 table:
// live ≈ table × reference (ridge least squares, nothing negative). Applied to the whole reference, every passage
// sounds more like the pianist's piano, including ones never played to the app.
const solve = (A, b) => { // Gaussian elimination, A n×n (array of rows), b n
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    const d = M[c][c] || 1e-12;
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / d; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map((r, i) => r[n] / (r[i] || 1e-12));
};

// What is kept between sessions: sums over pairs (so sessions add up without keeping the frames). `keep` (0..1) lets
// older sessions count less (a new room or piano takes over).
export function addPairs(stats, pairs, keep = 0.9) {
  const out = stats ? { n: stats.n * keep, RR: stats.RR.map((x) => x * keep), LR: stats.LR.map((x) => x * keep) } : { n: 0, RR: new Array(144).fill(0), LR: new Array(144).fill(0) };
  for (const { ref, live } of pairs) {
    for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) { out.RR[i * 12 + j] += ref[i] * ref[j]; out.LR[i * 12 + j] += live[i] * ref[j]; }
    out.n++;
  }
  return out;
}

// pairs: [{ ref: Float32Array(12), live: Float32Array(12) }] (sounding frames). Returns Float32Array(144) (row = live
// note name), or null with too little to go on.
export function learnTranslation(pairs, opts = {}) {
  return translationFrom(addPairs(null, pairs), opts);
}

export function translationFrom(stats, { ridge = 0.5, minPairs = 500 } = {}) {
  if (!stats || stats.n < minPairs) return null;
  const RR = Array.from({ length: 12 }, (_, i) => Float64Array.from(stats.RR.slice(i * 12, i * 12 + 12)));
  const LR = Array.from({ length: 12 }, (_, i) => Float64Array.from(stats.LR.slice(i * 12, i * 12 + 12)));
  const n = stats.n;
  // the pull toward "the same note" is relative to how strongly a note name sounds on average
  let tr = 0;
  for (let i = 0; i < 12; i++) tr += RR[i][i];
  ridge *= tr / n / 12;
  const T = new Float32Array(144);
  for (let i = 0; i < 12; i++) {
    // row i: live_i ≈ Σ_j T[i][j] ref_j, pulled toward "the same note" (identity) by the ridge
    const A = RR.map((r, a) => Array.from(r, (x, b) => x / n + (a === b ? ridge : 0)));
    const b = Array.from(LR[i], (x, j) => x / n + (i === j ? ridge : 0));
    const row = solve(A, b);
    for (let j = 0; j < 12; j++) T[i * 12 + j] = Math.max(0, row[j]);
  }
  return T;
}

// the table applied to frames of note names (Float32Array(n*12)), each frame unit length again
export function applyTranslation(chroma, T) {
  const out = new Float32Array(chroma.length), v = new Float64Array(12);
  for (let o = 0; o < chroma.length; o += 12) {
    let s = 0;
    for (let i = 0; i < 12; i++) { let x = 0; for (let j = 0; j < 12; j++) x += T[i * 12 + j] * chroma[o + j]; v[i] = x; s += x * x; }
    s = s > 1e-20 ? 1 / Math.sqrt(s) : 0;
    for (let i = 0; i < 12; i++) out[o + i] = v[i] * s;
  }
  return out;
}
