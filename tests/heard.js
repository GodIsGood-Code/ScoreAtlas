// HEARD=1: the synthetic suites with following by notes (1.2), as the app would hear them live: the performance's
// Basic Pitch notes (<name>.bp.json, see tools/basic_pitch_node.mjs) handed to the follower every 0.25 s, HEARD_LAT
// seconds late (default 1). Without HEARD nothing changes.
import fs from "node:fs";

export function heardFeeder(wav) {
  if (!process.env.HEARD) return () => {};
  const lat = +(process.env.HEARD_LAT ?? 1), every = +(process.env.HEARD_EVERY ?? 0.25);
  const file = wav.replace(/\.wav$/, ".bp.json");
  if (!fs.existsSync(file)) throw new Error(`HEARD=1 needs ${file}`);
  const notes = JSON.parse(fs.readFileSync(file, "utf8")).filter((h) => (h[3] ?? 1) >= 0.3).map((h) => ({ t: h[0], midi: h[1] })).sort((a, b) => a.t - b.t);
  let next = every, lo = 0;
  // call after each follower.push(frame) with the frame's time
  return (fol, time) => {
    if (time < next) return;
    next = time + every;
    const upTo = time - lat;
    while (lo < notes.length && notes[lo].t < upTo - 4) lo++;
    const q = [];
    for (let j = lo; j < notes.length && notes[j].t <= upTo; j++) q.push(notes[j]);
    fol.hearNotes(q, upTo);
  };
}
