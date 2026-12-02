// The sound translation (engine/translate.js) and the strict auto-correct rules (engine/autocorrect.js) on made-up data.
//   node tests/run2-unit.js
import { addPairs, translationFrom, applyTranslation } from "../engine/translate.js";
import { addEvidence, corrections, applyCorrections } from "../engine/autocorrect.js";
const results = [];
const check = (name, ok, extra = "") => results.push(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  (" + extra + ")" : ""}`);

// translation: each note heard as itself plus 40% of its fifth
const pairs = [];
for (let i = 0; i < 1200; i++) { const r = new Float32Array(12); r[i % 12] = 1; const l = new Float32Array(12); l[i % 12] = 0.9; l[(i + 7) % 12] = 0.4; pairs.push({ ref: r, live: l }); }
const half = addPairs(null, pairs.slice(0, 600));
check("too little to go on: no table", translationFrom(addPairs(null, pairs.slice(0, 100))) === null);
const T = translationFrom(addPairs(half, pairs.slice(600), 1));
check("learns that a note also sounds as its fifth", T[7 * 12 + 0] > 0.15 && T[0] > 0.7, `${T[0].toFixed(2)}, fifth ${T[7 * 12].toFixed(2)}`);
const c = new Float32Array(12); c[0] = 1;
const out = applyTranslation(c, T);
check("applied: C now has some G, and stays unit length", out[7] > 0.1 && Math.abs(out.reduce((a, x) => a + x * x, 0) - 1) < 1e-4);

// auto-correct
const note = (status, instead = null, t = 0) => ({ notes: [{ measure: 4, beat: 1, midi: 64, status, instead, t }] });
let ev = {};
ev = addEvidence(ev, note("wrong", 65, 10), { session: "a", day: "2026-12-01" });
ev = addEvidence(ev, note("wrong", 65, 50), { session: "a", day: "2026-12-01" });
check("two passes: nothing", corrections(ev).length === 0);
ev = addEvidence(ev, note("wrong", 65, 90), { session: "b", day: "2026-12-01" });
check("three passes on one day: nothing", corrections(ev).length === 0);
ev = addEvidence(ev, note("wrong", 65, 20), { session: "c", day: "2026-12-02" });
const f = corrections(ev);
check("four passes on two days, always the same note: corrected to it", f.length === 1 && f[0].to === 65 && f[0].measure === 4, JSON.stringify(f));
let ev2 = addEvidence(ev, note("ok", null, 70), { session: "d", day: "2026-12-03" });
check("played as written once: never corrected", corrections(ev2).length === 0);
let ev3 = addEvidence(ev, note("wrong", 66, 70), { session: "d", day: "2026-12-03" });
check("a different note in its place once: not corrected", corrections(ev3).length === 0);
let ev4 = {};
for (const [s, d] of [["a", "1"], ["b", "1"], ["c", "2"]]) ev4 = addEvidence(ev4, note("missed", null, 5), { session: s, day: d });
check("always missing, 3 passes, 2 days: taken out", corrections(ev4).length === 1 && corrections(ev4)[0].to === null);
let ev5 = addEvidence(ev4, { notes: [{ ...note("unsure").notes[0], status: "unsure" }] }, { session: "e", day: "3" });
check("unsure moments (timing) don't count either way", corrections(ev5).length === 1);
const score = { measures: [0, 1, 2, 3, 4].map(() => ({ notes: [{ start: 1, midi: 64 }, { start: 0, midi: 60 }] })) };
const fixed = applyCorrections(score, [{ measure: 4, beat: 1, midi: 64, to: 65 }]);
check("the correction is made in that bar only", fixed.measures[4].notes.some((n) => n.midi === 65) && fixed.measures[3].notes.some((n) => n.midi === 64));
console.log(results.join("\n"));
if (results.some((r) => r.startsWith("FAIL"))) process.exitCode = 1;
