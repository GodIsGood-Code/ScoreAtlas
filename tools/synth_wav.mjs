// A WAV of the sheet music played by the app's own synth, for screenshots and tests: node tools/synth_wav.mjs SCORE.mxl OUT.wav [seconds]
import fs from "node:fs";
import { readScore, playOrder, timeline } from "../engine/score.js";
import { synthesize } from "../engine/synth.js";
const [inp, out, secs = "45"] = process.argv.slice(2);
const score = readScore(new Uint8Array(fs.readFileSync(inp)));
const order = playOrder(score);
const { notes } = timeline(score, Array.from(order));
console.log("measures", score.measures.length, "pages", score.pages, "notes", notes.length);
const part = notes.filter((n) => n.t0 < +secs).map((n) => ({ midi: n.midi, t0: n.t0 + 1.5, t1: n.t1 + 1.5 }));
const a = synthesize(part, 22050);
const pcm = Buffer.alloc(a.length * 2);
let peak = 0; for (const v of a) peak = Math.max(peak, Math.abs(v));
for (let i = 0; i < a.length; i++) pcm.writeInt16LE(Math.round((a[i] / (peak || 1)) * 0.8 * 32767), i * 2);
const h = Buffer.alloc(44);
h.write("RIFF", 0); h.writeUInt32LE(36 + pcm.length, 4); h.write("WAVEfmt ", 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
h.writeUInt32LE(22050, 24); h.writeUInt32LE(44100, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(pcm.length, 40);
fs.writeFileSync(out, Buffer.concat([h, pcm]));
console.log("seconds", (a.length / 22050).toFixed(1));
