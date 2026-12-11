// Following by notes (1.2): the listening pace. node tests/notepace-unit.js
import { NotePace, PACE } from "../engine/notepace.js";

let fails = 0;
const check = (name, ok, detail = "") => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`); };
const close = (a, b) => a !== null && Math.abs(a - b) < 1e-9;

{ // a fast device: 0.1 s a run (3.5 runs a second affordable)
  const p = new NotePace(0.1);
  check("fast device: once a second normally", close(p.interval("normal"), 1), p.interval("normal"));
  check("fast device: twice a second in a burst", close(p.interval("burst"), 0.5), p.interval("burst"));
}
{ // a middling device: 0.25 s a run (1.4 runs a second affordable): bursts capped
  const p = new NotePace(0.25);
  check("middling device: normal pace kept", close(p.interval("normal"), 1));
  check("middling device: bursts capped by its speed", close(p.interval("burst"), 0.25 / PACE.share), p.interval("burst"));
}
{ // a slow device: 0.5 s a run (0.7 a second affordable): slower than once a second
  const p = new NotePace(0.5);
  check("slow device: slower than once a second", close(p.interval("normal"), 0.5 / PACE.share), p.interval("normal"));
}
{ // too slow: 1 s a run (0.35 a second): sound only
  const p = new NotePace(1);
  check("too slow: no listening for notes", p.interval("normal") === null && p.stopped === "too slow");
  check("unknown speed: no listening for notes", new NotePace(null).interval() === null);
}
{ // backing off when runs slow down, and recovering
  const p = new NotePace(0.1);
  for (let i = 0; i < 6; i++) p.ran(0.3);
  const slowed = p.interval("normal");
  check("runs slow down: waits get longer", slowed > 1, slowed);
  for (let i = 0; i < 30; i++) p.ran(0.1);
  check("runs fast again: back to the usual pace", close(p.interval("normal"), 1), p.interval("normal"));
  p.fellBehind();
  check("page drawing stuttered: backs off", p.interval("normal") > 1);
  p.ran(2.5);
  check("a run over 2 s: stops listening for notes", p.interval("normal") === null && p.stopped === "fell behind");
}

console.log(fails ? `${fails} FAILED` : "all passed");
process.exitCode = fails ? 1 : 0;
