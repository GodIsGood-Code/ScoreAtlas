// The learned piano sound (engine/lref.js): node tests/lref-unit.js
import fs from "node:fs";
import { learnedChroma } from "../engine/lref.js";
import { LEARNED_SOUND } from "../engine/lrefmodel.js";
import { readScore } from "../engine/score.js";
import { scoreSection, SCORE_SETTINGS, soundTag } from "../engine/scorelesson.js";

let fails = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  (" + extra + ")" : ""}`); if (!ok) fails++; };
const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const top3 = (c) => [...c].map((v, q) => [v, q]).sort((a, b) => b[0] - a[0]).slice(0, 3).map((x) => NAMES[x[1]]).sort().join(" ");

// a C major chord held 1 s, then a lone A4 from 2 s to 3 s
const notes = [60, 64, 67].map((midi) => ({ midi, t0: 0.5, t1: 1.5 })).concat([{ midi: 69, t0: 2, t1: 3 }]);
const times = Array.from({ length: 200 }, (_, i) => i * 0.02);
const ch = learnedChroma(LEARNED_SOUND, notes, times);
const at = (t) => ch.subarray(Math.round(t / 0.02) * 12, Math.round(t / 0.02) * 12 + 12);
check("nothing before the first note", at(0.2).every((x) => x === 0));
check("the chord's notes are its strongest names", top3(at(1.0)) === "C E G", top3(at(1.0)));
let norm = 0;
for (const x of at(1.0)) norm += x * x;
check("chroma is a unit vector", Math.abs(norm - 1) < 1e-5, norm.toFixed(6));
check("the A sounds after 2 s", at(2.6).indexOf(Math.max(...at(2.6))) === 9);
const fades = at(1.6)[0] > 0 && at(1.6)[9] === 0;
check("after release the chord still rings until the next note", fades);
check("the model's id is set", typeof LEARNED_SOUND.id === "string" && LEARNED_SOUND.id.length > 0, LEARNED_SOUND.id);

// a section made with the learned sound: same frames, other chroma, tagged
const score = readScore(fs.readFileSync("samples/warm-ups.musicxml"));
const a = scoreSection(score), b = scoreSection(score, { ...SCORE_SETTINGS, refSound: "learned" });
check("synth section tagged", a.refSound === "synth" && soundTag({ ...SCORE_SETTINGS, refSound: "synth" }) === "synth", a.refSound);
check("learned section tagged with the model", b.refSound === `learned:${LEARNED_SOUND.id}:1`, b.refSound);
check("same frames and bars", a.length === b.length && a.measure.every((m, i) => m === b.measure[i]));
let diff = 0;
for (let i = 0; i < a.chroma.length; i++) diff += Math.abs(a.chroma[i] - b.chroma[i]);
check("the learned chroma differs from the synth's", diff > 100, diff.toFixed(0));
check("only the chroma changes (onsets kept)", a.onset.every((x, i) => x === b.onset[i]));
const half = scoreSection(score, { ...SCORE_SETTINGS, refSound: "learned", learnedMix: 0.5 });
check("a blend is tagged with its share", half.refSound === `learned:${LEARNED_SOUND.id}:0.5`, half.refSound);
process.exit(fails ? 1 : 0);
