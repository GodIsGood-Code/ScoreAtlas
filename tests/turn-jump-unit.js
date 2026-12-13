// A page turn the follower jumps into (1.2.4.1). A sheet-music turn comes a little early: from its lead window (a beat
// or so before the new page's first bar). When a jump (a lookup after a restart) landed inside that window, the turn
// used to be skipped: the follower then tracked the new page's bars while the old page stayed on screen (19 s once on
// the owner's Schumann). Now that turn stays due, but it waits for the new page's first bar itself, so a jump to the
// wrong place doesn't turn the page on its own say-so. node tests/turn-jump-unit.js
import fs from "node:fs";
import { readScore } from "../engine/score.js";
import { scoreSection } from "../engine/scorelesson.js";
import { Follower } from "../engine/follower.js";
import { FRAME_RATE } from "../engine/features.js";

let fails = 0;
const check = (name, ok, detail = "") => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`); };

// A A B then D.C. al Fine on two pages: the first turn goes to page 2
const score = readScore(fs.readFileSync(new URL("./fixtures/aba_dc.mxl", import.meta.url)));
const lesson = { version: 2, sections: [scoreSection(score, { sampleRate: 22050, leadBeats: 1 })] };
const make = () => new Follower(lesson, { page: 1 });
const probe = make(), L = probe.lesson;
const t = L.turns.find((x) => x.page === 2);
const lead = probe.aheadOf(t);
check("the turn to page 2 comes early (a lead window)", t && lead > 0.2 * FRAME_RATE, `lead ${lead} frames`);
// live-like frames copied from the lesson
const frameAt = (f) => ({ chroma: L.chroma.subarray(f * 12, f * 12 + 12), onset: L.onset.subarray(f * 12, f * 12 + 12), sounding: !!L.sound[f] });

// play on from frame `from` (after a jump there when `jump`), until `to`; returns the frame fed when page 2 showed
function play(from, to, jump) {
  const f = make();
  const warm = Math.max(0, from - Math.round(2.5 * FRAME_RATE));
  // the 2.5 s before, as heard (the follower's recent playing), then the jump
  for (let k = warm; k < from; k++) f.recent.push(frameAt(k));
  if (jump) f.moveTo(from);
  let turnedAt = -1;
  for (let k = from; k < to && f.status !== "finished"; k++) {
    f.push(frameAt(k));
    if (turnedAt < 0 && f.page === 2) turnedAt = k;
  }
  return { f, turnedAt };
}

const inWindow = t.frame - Math.round(lead / 2);
{
  const f = make();
  f.moveTo(inWindow);
  check("a jump into the lead window keeps that turn due", L.turns[f.turnIndex] === t, `turnIndex ${f.turnIndex}`);
  check("the jump itself doesn't turn the page", f.page === 1, `page ${f.page}`);
}
{
  const { turnedAt } = play(inWindow, t.frame + 4 * FRAME_RATE, true);
  check("after a jump into the lead window, the page turns once the new page begins", turnedAt >= 0, "never turned");
  check("... not before the new page's first bar", turnedAt < 0 || turnedAt >= t.frame - 2, `turned at ${turnedAt}, page starts ${t.frame}`);
  check("... and soon after it", turnedAt >= 0 && turnedAt <= t.frame + 1.5 * FRAME_RATE, `turned at ${turnedAt}, page starts ${t.frame}`);
}
{
  // a jump well before the window: the usual early turn
  const before = t.frame - Math.round(lead) - 3 * FRAME_RATE;
  const { turnedAt } = play(before, t.frame + 4 * FRAME_RATE, true);
  check("a jump before the window still turns early (in the lead window)", turnedAt >= 0 && turnedAt < t.frame, `turned at ${turnedAt}, page starts ${t.frame}`);
}

console.log(fails ? `${fails} FAILED` : "all passed");
process.exit(fails ? 1 : 0);
