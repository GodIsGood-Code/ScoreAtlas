// NoteListener without a browser: a recognizer too slow for this device stops listening and says how long a listen
// took and where the time went (the owner reads it in Settings and reports it), and transkun() passes the plugin's
// step times and build on.
import { NoteListener, transkun } from "../notelisten.js";

let failed = 0;
function check(name, ok, info = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${info ? `  (${info})` : ""}`);
  if (!ok) failed++;
}

// A stand-in for the iPad app's plugin: each look takes `look` seconds and reports these step times
function plugin(look, steps, build) {
  return {
    async start() { return { seconds: look, loadSeconds: 1, fft: "vDSP", build, steps }; },
    async reset() {},
    async push() {},
    async listen() { await new Promise((r) => setTimeout(r, look * 1000)); return { notes: [], end: 0, seconds: look, steps }; },
  };
}

async function why(recognizer) {
  let last = null;
  const l = new NoteListener({ needs: () => "normal", onNotes: () => {}, onStatus: (s) => { last = s; }, recognizer });
  await l.start();
  l.stop();
  return last && last.why;
}

{ // too slow: the message says how long and where the time went, and that it's a test build
  const w = await why(transkun(plugin(0.9, [0.12, 0.2, 0.55], "test build")));
  check("too slow: says so", /too slow to listen for notes/.test(w || ""), w);
  check("too slow: one listen's time", /one listen took 0\.9\d s/.test(w || ""), w);
  check("too slow: the steps", /sound 0\.12 s, network 0\.20 s, notes 0\.55 s; a test build from Xcode/.test(w || ""), w);
}
{ // fast enough: listens (no message)
  const w = await why(transkun(plugin(0.05, [0.01, 0.02, 0.02], "release")));
  check("fast enough: listens", !w, w);
}
{ // an older plugin without steps: still a plain message
  const p = plugin(0.9);
  const w = await why(transkun(p));
  check("no steps: plain message", /one listen took 0\.9\d s\): following by sound\./.test(w || ""), w);
}

console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
