// Following by notes (1.2): written notes in score sections, the note matcher. node tests/notematch-unit.js
import fs from "node:fs";
import { readScore, playOrder, timeline } from "../engine/score.js";
import { scoreSection } from "../engine/scorelesson.js";

let fails = 0;
const check = (name, ok, detail = "") => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`); };

const score = readScore(fs.readFileSync(new URL("./fixtures/aba_dc.mxl", import.meta.url)));
const sec = scoreSection(score, { sampleRate: 22050, leadBeats: 1 });
const order = playOrder(score);
const { notes } = timeline(score, order);

// Task 1: written notes follow the played order
{
  const w = sec.written;
  check("written notes exist", !!w && w.t.length > 0);
  if (w) {
    let mono = true, inside = true, playedOk = true;
    const sorted = [...notes].sort((a, b) => a.t0 - b.t0 || a.midi - b.midi);
    for (let i = 0; i < w.t.length; i++) {
      if (i && (w.t[i] < w.t[i - 1] || w.frame[i] < w.frame[i - 1])) mono = false;
      if (w.frame[i] < 0 || w.frame[i] >= sec.length) inside = false;
      if (sec.played[w.frame[i]] !== sorted[i].played) playedOk = false;
    }
    check("written notes in time order", mono);
    check("written notes inside the section", inside);
    check("each note's frame is in its played bar", playedOk);
    check("one entry per note", w.t.length === notes.length, `${w.t.length} vs ${notes.length}`);
  }
}

console.log(fails ? `${fails} FAILED` : "all passed");
process.exitCode = fails ? 1 : 0;
