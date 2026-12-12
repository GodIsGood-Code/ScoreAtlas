// Repeat twins (1.2.2, repeatTwins, off by default): a repeat's passes are the same written bars, so a lookup that
// finds one pass also offers the others, and the usual rules pick (at the start: the earliest). node tests/twins-unit.js
import fs from "node:fs";
import { readScore } from "../engine/score.js";
import { scoreSection } from "../engine/scorelesson.js";
import { Follower, FOLLOW_SETTINGS } from "../engine/follower.js";

let fails = 0;
const check = (name, ok, detail = "") => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`); };

// A A B then D.C. al Fine: the A bars are played three times
const score = readScore(fs.readFileSync(new URL("./fixtures/aba_dc.mxl", import.meta.url)));
const lesson = { version: 2, sections: [scoreSection(score, { sampleRate: 22050, leadBeats: 1 })] };
const on = new Follower(lesson, { page: 1, settings: { ...FOLLOW_SETTINGS, repeatTwins: true } });
const off = new Follower(lesson, { page: 1 });
const L = on.lesson;
// a measure played twice, and the first frame of each pass
const passes = new Map();
for (let i = 0; i < L.length; i++) if (L.played[i] >= 0) {
  const m = L.measure[i];
  if (!passes.has(m)) passes.set(m, []);
  const ps = passes.get(m);
  if (!ps.some((p) => p.played === L.played[i])) ps.push({ played: L.played[i], frame: i });
}
const twice = [...passes.entries()].find(([, ps]) => ps.length >= 2);
check("the piece has a bar played more than once", !!twice);
const [m, [p0, p1, ...more]] = twice;
const mid = (p) => { let a = p.frame, b = a; while (L.played[b + 1] === p.played) b++; return Math.round((a + b) / 2); };
const second = { frame: mid(p1), cost: 0.05 };

const got = on.withTwins([second]);
check("the second pass's twins join", got.length === 2 + more.length && got.some((c) => c.twin && L.played[c.frame] === p0.played),
  JSON.stringify(got.map((c) => [c.frame, L.played[c.frame]])));
const tw = got.find((c) => c.twin);
check("at the same share of the bar and the same cost", Math.abs(tw.frame - mid(p0)) <= 2 && tw.cost === 0.05, `${tw.frame} vs ${mid(p0)}`);
check("in the same measure", L.measure[tw.frame] === m);
check("a twin already among the candidates isn't added twice", on.withTwins([second, { frame: mid(p0), cost: 0.06 }]).length === 2 + more.length);

// a bar played once has no twin
const once = [...passes.entries()].find(([, ps]) => ps.length === 1);
check("a bar played once has no twin", on.withTwins([{ frame: once[1][0].frame + 5, cost: 0.05 }]).length === 1);

// at the start (no history), choose() takes the first pass when the lookup only found the second
const bg = 1;
const pickOn = on.choose([second], bg), pickOff = off.choose([second], bg);
check("on: the start takes the first pass", pickOn && L.played[pickOn.frame] === p0.played, pickOn && L.played[pickOn.frame]);
check("off: unchanged (the second pass)", pickOff && pickOff.frame === second.frame);
check("off by default", FOLLOW_SETTINGS.repeatTwins === false);

console.log(fails ? `${fails} failed` : "all passed");
process.exit(fails ? 1 : 0);
