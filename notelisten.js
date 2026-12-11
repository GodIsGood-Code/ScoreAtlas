// Following by notes (1.2): listens for the notes being played while following. Keeps the last few seconds of sound
// (at 22,050 samples a second, on the listening engine's clock) and, at the pace engine/notepace.js sets (faster when
// the follower asks for a burst), runs the note recognizer (pitch.js hearWindow) over the newest `window` seconds.
// Notes in the last `trim` seconds of a window aren't trusted yet (the recognizer needs a little sound after a note);
// each run hands on the notes that are new since the last one. onNotes(notes, upTo): the notes of the last 10 s and
// the time up to which notes have been heard. If the recognizer can't load or can't keep up, it stops (onStatus says
// why) and following carries on by sound.
import { NotePace, PACE } from "./engine/notepace.js";

const SR = 22050;
export const LISTEN = { window: 4, trim: 0.25, keep: 10 };

export class NoteListener {
  // needs(): "normal" or "burst" (the follower's needsNotes); onNotes(notes, upTo); onStatus(status)
  constructor({ needs, onNotes, onStatus = () => {}, settings = LISTEN, test = {} }) {
    this.cfg = settings;
    this.needs = needs;
    this.onNotes = onNotes;
    this.onStatus = onStatus;
    this.test = test; // { fail: true } the recognizer won't load; { slow: s } each run takes s seconds longer; { anySpeed:
    // true } listen however slow the device is (tests in a browser without a graphics chip)
    this.buf = new Float32Array(SR * (settings.window + 2));
    this.filled = 0; // samples ever written
    this.time = null; // the engine's clock at the newest sample
    this.notes = [];
    this.cut = -Infinity; // notes before this time have been handed on
    this.stopped = false;
    this.pace = null;
    this.timer = null;
    this.phase = 0;
  }

  // Microphone samples at `rate`, the engine's clock at the block's first sample
  push(block, rate, time) {
    if (this.stopped || !block.length) return;
    const step = rate / SR, buf = this.buf, N = buf.length;
    let x = this.phase;
    while (x < block.length - 1) {
      const i = Math.floor(x), f = x - i;
      buf[this.filled % N] = block[i] * (1 - f) + block[i + 1] * f;
      this.filled++;
      x += step;
    }
    this.phase = Math.max(0, x - block.length); // where the next sample falls in the next block
    this.time = time + block.length / rate;
  }

  // The last `seconds` of sound, oldest first
  recent(seconds) {
    const n = Math.round(seconds * SR), N = this.buf.length, out = new Float32Array(n);
    const start = this.filled - n;
    for (let i = 0; i < n; i++) { const k = start + i; out[i] = k >= 0 ? this.buf[k % N] : 0; }
    return out;
  }

  async start() {
    try {
      if (this.test.fail) throw new Error("test: the recognizer won't load");
      const { hearWindow } = await import("./pitch.js");
      this.hear = hearWindow;
      // two runs over silence: the first builds the recognizer's programs, the second tells how fast this device is
      const quiet = new Float32Array(SR * this.cfg.window);
      await this.hear(quiet);
      const t0 = performance.now();
      await this.hear(quiet);
      await this.wait(this.test.slow);
      const took = (performance.now() - t0) / 1000;
      this.pace = this.test.anySpeed ? new NotePace(0.1, { ...PACE, slowRun: Infinity, backoff: 1, slowest: 0 }) : new NotePace(took);
    } catch (err) {
      return this.stop(`The note recognizer couldn't load (${err.message || err}): following by sound.`);
    }
    if (this.stopped) return;
    if (this.pace.stopped) return this.stop("This device is too slow to listen for notes: following by sound.");
    this.status();
    this.schedule();
  }

  wait(s) { return s ? new Promise((r) => setTimeout(r, s * 1000)) : null; }

  schedule() {
    if (this.stopped) return;
    const i = this.pace.interval(this.needs ? this.needs() : "normal");
    if (i === null) return this.stop("Listening for notes fell behind: following by sound until you tap Follow again.");
    this.timer = setTimeout(() => this.run(), i * 1000);
  }

  async run() {
    if (this.stopped) return;
    const W = this.cfg.window;
    if (this.time === null || this.filled < SR) return this.schedule(); // not enough sound yet
    const end = this.time, samples = this.recent(W), t0 = performance.now();
    let got;
    try {
      got = await this.hear(samples);
      await this.wait(this.test.slow);
    } catch (err) {
      return this.stop(`The note recognizer stopped (${err.message || err}): following by sound.`);
    }
    if (this.stopped) return;
    this.pace.ran((performance.now() - t0) / 1000);
    const upTo = end - this.cfg.trim, from = end - W;
    for (const n of got) {
      const t = from + n.t;
      if (t >= this.cut && t < upTo) this.notes.push({ t, midi: n.midi, amp: n.amp });
    }
    this.cut = Math.max(this.cut, upTo);
    this.notes.sort((a, b) => a.t - b.t);
    while (this.notes.length && this.notes[0].t < upTo - this.cfg.keep) this.notes.shift();
    this.onNotes(this.notes, upTo);
    this.status();
    this.schedule();
  }

  // Something else lagged (page drawing, the microphone): listen less often for a while
  fellBehind() { if (this.pace) this.pace.fellBehind(); }

  status() {
    const s = this.pace ? this.pace.status : null;
    this.onStatus({ listening: !this.stopped, perSecond: s ? s.perSecond : 0, runSeconds: s ? s.runSeconds : null, mode: s ? s.mode : null, why: this.why || null });
  }

  stop(why = null) {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (why) { this.why = why; this.status(); }
  }
}
