// Following by notes (1.2): how often the notes are listened for (one run of Basic Pitch over the last seconds of sound).
// Not on a fixed schedule: about once a second while following steadily, faster bursts for a few seconds when fresh
// notes help most (after a restart, a page flip, while searching or unsure: the follower's needsNotes()), never more
// than the device can afford (a share of its time, from how long runs take on it), backing off when runs slow down
// (the iPad busy or warm), and stopping (following by sound alone) when it can't keep up at all.
// The numbers are cautious defaults until the owner's iPad speed test sets them.

export const PACE = {
  normal: 1, // runs a second while following steadily
  burst: 2, // runs a second in a burst
  burstFor: 4, // seconds a burst lasts (the follower decides; see needsNotes)
  share: 0.35, // at most this share of the device's time spent listening for notes
  slowest: 0.5, // fewer runs a second than this affordable: don't listen for notes (follow by sound)
  slowRun: 2, // a run taking longer than this many seconds: stop listening for notes until Follow starts again
  backoff: 1.5, // runs slower than this many times the expected time: wait this many times longer between runs
  recover: 0.9, // ... and back toward the usual pace once runs are this fast again
  smooth: 0.3, // weight of the newest run in the running average of run times
};

export class NotePace {
  // runSeconds: how long one run takes on this device (measured by the speed test); null/0 when unknown
  constructor(runSeconds, settings = PACE) {
    this.cfg = settings;
    this.expected = runSeconds > 0 ? runSeconds : null;
    this.avg = this.expected;
    this.slow = 1; // multiplies the waits (backing off)
    this.stopped = !this.expected ? "unknown speed" : settings.share / this.expected < settings.slowest ? "too slow" : null;
    this.mode = "normal";
    this.runs = 0;
  }

  // Runs a second the device can afford
  get ceiling() { return this.avg ? this.cfg.share / this.avg : 0; }

  // Seconds to wait before the next run, for mode "normal" or "burst" (see Follower.needsNotes); null: don't listen
  interval(mode = "normal") {
    if (this.stopped) return null;
    this.mode = mode;
    const want = mode === "burst" ? this.cfg.burst : this.cfg.normal;
    const rate = Math.min(want, this.ceiling);
    if (rate < this.cfg.slowest) return null;
    return this.slow / rate;
  }

  // A run finished, taking `seconds`
  ran(seconds) {
    const c = this.cfg;
    this.runs++;
    this.last = seconds;
    if (seconds > c.slowRun) { this.stopped = "fell behind"; return; }
    this.avg = this.avg ? (1 - c.smooth) * this.avg + c.smooth * seconds : seconds;
    if (!this.expected) this.expected = seconds;
    if (this.avg > c.backoff * this.expected) this.slow = Math.min(8, this.slow * c.backoff);
    else if (this.avg < c.recover * c.backoff * this.expected && this.slow > 1) this.slow = Math.max(1, this.slow / c.backoff);
  }

  // Something else fell behind (page drawing stuttered, listening to the microphone lagged): back off
  fellBehind() { this.slow = Math.min(8, this.slow * this.cfg.backoff); }

  // For the status line in Settings
  get status() {
    const i = this.stopped ? null : this.interval(this.mode);
    return { stopped: this.stopped, runSeconds: this.avg, perSecond: i ? 1 / i : 0, mode: this.mode, slow: this.slow, runs: this.runs };
  }
}
