// Writes engine/lrefmodel.js (the learned piano sound the app uses) from a model trained by tools/lref/train.py:
//   node tools/lref/model_module.mjs model.json ID [engine/lrefmodel.js]
// Numbers are kept to 5 significant digits (the chroma doesn't change by more than 1e-5).
import fs from "node:fs";
const [src, id, out = "engine/lrefmodel.js"] = process.argv.slice(2);
if (!src || !id) { console.error("usage: node tools/lref/model_module.mjs model.json ID [out.js]"); process.exit(1); }
const m = JSON.parse(fs.readFileSync(src, "utf8"));
const keep = ["P", "MIN", "center", "AK", "RK", "REG", "T", "G", "H", "floor", "topGain", "D", "OFF0"];
const round = (x) => (typeof x === "number" ? (Number.isInteger(x) ? x : Number(x.toPrecision(5))) : Array.isArray(x) ? x.map(round) : x);
const model = { id };
for (const k of keep) if (m[k] !== undefined) model[k] = round(m[k]);
const text = `// The learned piano sound (engine/lref.js), made by tools/lref/model_module.mjs from a model trained by
// tools/lref/train.py on recordings and MIDI of the MAESTRO dataset v3.0.0 (Google LLC; Hawthorne et al., "Enabling
// Factorized Piano Music Modeling and Generation with the MAESTRO Dataset", ICLR 2019), licensed CC BY-NC-SA 4.0
// (https://creativecommons.org/licenses/by-nc-sa/4.0/). As material adapted from it, this file is under the same license.
export const LEARNED_SOUND = ${JSON.stringify(model)};
`;
fs.writeFileSync(out, text);
console.log(out, (text.length / 1024).toFixed(0), "KB", "id", id, m.D ? "(with partial decay)" : "");
