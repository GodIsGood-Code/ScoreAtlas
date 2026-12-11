# Following by notes (1.2): design

Approved by the owner on 2026-12-11 ("option 2 as a launchpad for option 1", plus the adaptive-listening add-on from
their side chat; starts as an opt-in setting).

## Why

Following matches the sound of the playing against a synthesized performance of the reading. The deep research of
2026-12-11 (CLAUDE.md, "Deep research: following by notes") showed that this comparison is the bottleneck: one 2.5 s
search finds the right place about 54-61% of the time, while matching the *notes* heard (a piano transcription)
against the written notes, octave exact, finds it 71-85% (Transkun) or 67-70% (Basic Pitch). A rough note-first
follower reached 79.9% (Transkun) and 73.0% (Basic Pitch, notes 1 s late) on the owner's memos, against 64.6% today.

## Goals

- Follow pieces that have sheet music by the notes heard, live, in the web app and the iPad app, with Basic Pitch
  (already shipped for Check my notes), so the web app gets it too.
- Keep everything the current follower does well: page anchor and flips as hints, identical copies not hopping,
  run-throughs, turn timing, rest turns, loops, I'm here, taught pieces unchanged.
- Build it so a better transcriber (Transkun on the iPad's AI chip, option 1) plugs in later by replacing only the
  note source.

## Non-goals

- No native code, Core ML or Transkun in this step.
- No change to taught pieces (no written notes) or to Check my notes.
- No new UI beyond the setting and a status line.

## Anti-goals

- Not worse than today on any of the owner's memos (whole memos, halves swapped, the old memo), nor on the synthetic
  suites (24/24; 44/45, 31/32, 0 stray; 14/14; rondo 42/42; score-eval).
- No stutter in page drawing or the highlight, no runaway battery or heat in long sessions.

## Approaches considered

1. **Notes folded into today's search** (measured: 71.2%): small change, but today's rules, tuned for sound, waste most
   of the gain.
2. **A note-first follower that decides where, with today's rules as guards** (chosen; prototype 73.0% with Basic
   Pitch, 79.9% with Transkun).
3. **Transkun on the iPad first** (option 1): best accuracy, but native code and an unknown speed risk; the web app
   would get nothing. It comes next, on top of 2.

## Design

### 1. Note matcher (`engine/notematch.js`)

- Written notes in played order (`timeline` of the score section's reading and order, the parts the pianist plays,
  one hand when chosen) grouped into events (notes starting together), each with its written time and played index.
- `NoteMatcher.row(notes)`: aligns the notes heard in the recent window (about 2.5 s) with the events, monotone:
  each note sits on an event; a pitch not in its event costs 1 (an octave off 0.5); moving on skips events at 1 each
  (half for a new onset on the same event); cost per note. Returns the cost of ending at every event.
- Fast enough for every update (events in the thousands, tens of notes: well under 10 ms).

### 2. Note belief (`engine/notebelief.js`)

- A probability over the written timeline (bins of 0.05 s), the prototype of `sym/hmm.mjs` grown up:
  - between updates it moves forward with the playing time at 0.3-2.5x the written pace;
  - a small share may jump anywhere (more after a pause, toward the page showing, like `belief.js`);
  - each update multiplies by exp(-(cost - best)/tau) from the matcher, for notes up to the time they are known.
- Notes come about 1 s late: today's sound matching (the follower's chroma search row) covers the newest second as
  extra evidence, weighted by measurement.
- Gives the most likely place, how sure it is, and the mass near any place.

### 3. Wiring into the follower

- When a score section is followed and notes are coming, the note belief decides where the pianist is: it moves the
  follower when its place holds clearly more belief than where the follower is (hysteresis), through the existing
  guards (page anchor, flips, copies on the page showing, run-through mode, rests, loops).
- Between moves the existing tracker keeps the position fine-grained for the highlight and turns.
- Taught sections, and moments without notes (talking, quiet, a device too slow), keep today's behavior.
- The exact rules (thresholds, how the chroma evidence is weighed) are set by measuring on the memos (whole memos and
  halves swapped, the old memo never tuned on) and the synthetic suites.

### 4. Live note listening (`notelisten.js`, browser)

- Keeps the last few seconds of microphone sound at 22,050 Hz (a tap beside the feature extractor).
- Each run hears a fixed-length window (one length, so the graphics chip compiles the model once) with Basic Pitch
  (`pitch.js`'s model), turns frames into notes with the Check my notes thresholds, keeps only notes that are new
  since the last run (overlapping windows; edges trimmed), and hands them to the follower with times on the audio
  clock.

### 5. Adaptive pace (owner's add-on)

- **Normal pace**, about once a second, while the follower tracks confidently; the sound matching covers the newest
  second.
- **Bursts**, two or more runs a second for a few seconds, when fresh notes matter most: right after a restart (a
  stop and a start somewhere), when the follower is unsure or has lost the pianist, after a page flip while it
  confirms the place. Back to normal once it follows steadily.
- **The device sets the ceiling**: the app measures how long a run takes on the device (the existing note speed test,
  `pt-note-speed`, plus timings while following) and caps how often it runs. Fast devices can afford bursts and maybe a
  quicker normal pace; slower ones stay at once a second or slower; a device that can't keep up falls back to today's
  sound-only following.
- **Safety guard**: if listening falls behind (runs taking longer than their interval, the device busy or warm, page
  drawing stuttering), it backs off automatically, and recovers slowly.
- The exact rates (normal pace, burst pace, burst length, the share of the device allowed) are **set from the speed
  test on the owner's iPad**, not guessed: the build ships with cautious defaults and a status line that reports
  the measured run time and pace, so the owner can send the numbers.

### 6. Setting

- Settings → **Listen for notes (beta)**, off by default. On: following uses notes for pieces with sheet music; the
  first time, the device's speed is measured. A short status line says whether this device can keep up.
- Becomes the default once the owner finds it good enough on their iPad.

### 7. Testing

- Engine: unit tests for the matcher and the belief; the synthetic suites with notes (their Basic Pitch transcriptions
  exist) must stay at today's results; a run-through test with identical copies (rondo, A A B A) must not hop.
- The owner's memos (scratchpad only, never committed): whole memos, halves swapped, the old memo; with notes 1 s and
  1.5 s late and with notes heard window by window as live (Basic Pitch in Node on each window).
- Browser: the setting, a fake-microphone session following by notes (the Warm-ups recording), the fallback when the
  model can't load, the pace adapting (bursts after a restart, back-off when runs are slow), `tests/speed.cjs` with the
  processor slowed (no stutter), long-text and a11y for the new UI.

## Left to the builder

File and function names, the window length, the bin size, how notes are deduplicated across windows, where the
listener runs (main thread first; a worker if the speed test shows stutter), the defaults before the owner's numbers.

## Release

1.2 (a big change), iPad 1.2 build 22, after the owner tests it on their iPad.
