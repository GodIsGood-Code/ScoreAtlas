// Transkun's decoder (engine/transkun.js) on hand-made interval scores. The real model's scores were checked against
// Transkun's own decoding separately (all 88 keys identical on a 16 s clip of real playing).
import fs from "node:fs";
import { viterbi, decodeNotes, features, frontTables, scores, FRAMES, FRAME_SECONDS, CLIP, MELS, WINDOWS, TRANSKUN } from "../engine/transkun.js";
import { FFT } from "../engine/fft.js";

let failed = 0;
const check = (name, ok, info = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}${info ? `  (${info})` : ""}`); if (!ok) failed++; };
const grid = (T, cells, fill = -1) => { const S = new Float32Array(T * T).fill(fill); for (const [e, b, v] of cells) S[e * T + b] = v; return S; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

let T = 10;
check("one long note", same(viterbi(grid(T, [[7, 2, 5]]), T), [[2, 7]]));
check("nothing scores above zero: no notes", same(viterbi(grid(T, []), T), []));
check("a single-frame note", same(viterbi(grid(T, [[4, 4, 1]]), T), [[4, 4]]));
check("two notes on one key, back to back", same(viterbi(grid(T, [[4, 1, 3], [8, 4, 3]]), T), [[1, 4], [4, 8]]));
check("the better of two overlapping intervals", same(viterbi(grid(T, [[6, 1, 3], [8, 3, 5]]), T), [[3, 8]]));
check("a tie keeps the skip", same(viterbi(grid(T, [[5, 2, 0]]), T), []));
check("from the first frame", same(viterbi(grid(T, [[3, 0, 2]]), T), [[0, 3]]));

// All keys: a note on key 40 (C#4, MIDI 61) and one from frame 0 on key 0 (left out: only its end is in the clip)
T = 12;
const S = new Float32Array(88 * T * T).fill(-1);
S[40 * T * T + 9 * T + 3] = 4;
S[0 * T * T + 5 * T + 0] = 4;
const notes = decodeNotes(S, T);
check("notes from all keys, a note already sounding left out", notes.length === 1 && notes[0].midi === 61 && Math.abs(notes[0].t - 3 * FRAME_SECONDS) < 1e-9 && Math.abs(notes[0].dur - 6 * FRAME_SECONDS) < 1e-9, JSON.stringify(notes));
check("16 s at 44.1 kHz is 691 frames", FRAMES === 691);

// The front end against Transkun's own (values printed by tools/transkun_export.py for this test signal)
const EXPECTED = [[0, 0, 0, 1.274566], [10, 30, 0, 0.422244], [100, 60, 1, 0.059616], [200, 100, 2, 0.043731], [300, 150, 3, 0.543107], [400, 200, 4, 0.057254], [500, 228, 5, 0.053201], [690, 5, 0, 0.818365], [345, 77, 2, 0.767721], [172, 128, 1, 0.376983], [43, 12, 5, 0.803402], [600, 99, 3, 0.570313]];
const x = new Float32Array(CLIP);
for (let i = 0; i < CLIP; i++) {
  const t = i / TRANSKUN.fs;
  x[i] = 0.3 * Math.sin(2 * Math.PI * 261.6256 * t) + 0.2 * Math.sin(2 * Math.PI * 440 * t) * (t > 4) + 0.1 * Math.sin(2 * Math.PI * 1318.51 * t) * (t > 9) + 0.5 * Math.exp(-((t % 1) * 30));
}
const tables = frontTables(fs.readFileSync(new URL("../native/plugins/transkun/Sources/TranskunPlugin/Resources/transkun-front.bin", import.meta.url)));
const t0 = performance.now();
const feat = features(x, tables, new FFT(TRANSKUN.win));
const worst = Math.max(...EXPECTED.map(([f, b, w, v]) => Math.abs(feat[(f * MELS + b) * WINDOWS + w] - v)));
check("front end matches Transkun's (12 places)", worst < 1e-4, `largest difference ${worst.toExponential(2)}, ${Math.round(performance.now() - t0)} ms`);

// Scores from q, k, diag on a small case
{
  const T = 3, d = 2, keys = 1, q = Float32Array.from([1, 0, 0, 1, 1, 1]), k = Float32Array.from([2, 0, 0, 3, 1, 1]), diag = Float32Array.from([5, 6, 7]);
  const S = scores(q, k, diag, T, d, keys);
  // S[e][b] = q_e.k_b * |e-b| + diag on e = b
  check("scores from q, k and diag", same(Array.from(S), [5, 0, 2, 0, 6, 1, 4, 3, 7]), Array.from(S).join(","));
}

console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
