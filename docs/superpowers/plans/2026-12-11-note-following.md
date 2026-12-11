# Following by notes (1.2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Follow pieces with sheet music by the notes Basic Pitch hears live, behind a "Listen for notes (beta)" setting, with an adaptive listening pace.

**Architecture:** Score sections carry their written notes; `engine/notematch.js` aligns heard notes with them; `engine/notebelief.js` keeps a probability over the follower's coarse places moved by the notes; the `Follower` lets that belief decide where the pianist is through its existing guards. In the browser `notelisten.js` runs Basic Pitch on a fixed window of recent sound at a pace set by `engine/notepace.js` (normal, bursts, device ceiling, back-off).

**Tech Stack:** plain ES modules, no build step; TensorFlow.js 3.21.0 + Basic Pitch (vendor/); Node for engine tests; Playwright for browser tests.

**Spec:** `docs/superpowers/specs/2026-12-11-note-following-design.md`

## Global Constraints

- Engine files (`engine/`) use no browser APIs (they run in Node tests).
- Synthetic suites must stay at today's results with the setting off AND on: engine-eval 24/24; practice 44/45, 31/32, 0 stray; sections 14/14, 10/10; rondo 42/42 (highlight 98%); score-eval all pass; hindsight-eval all pass.
- Memo judging (scratchpad only, never committed): whole memos or halves swapped, never one half; the old memo (16 × 90 s) never tuned on. Baseline (1.1.2, no takes): old 58.9, p1 71.6, p2 57.8, new 70.2, mean 64.6.
- Never commit the owner's recordings, sheet music or transcriptions. Never edit `native/ios/App/App.xcodeproj/project.pbxproj`.
- The setting is off by default (`pt-settings` key `notes: false`); taught sections and devices that can't keep up behave exactly as today.
- Pace numbers ship as cautious defaults (normal 1 run/s, bursts 2 runs/s for 4 s, at most 35% of the device's time on listening) and are replaced from the owner's iPad speed test.
- Plain language in all UI text; US spelling.

## Review Focus

- Talking or a metronome click while listening: frames flagged `speech` and the metronome's click times must not become notes the matcher trusts (notes heard during flagged frames are dropped).
- One hand chosen (Practice → Hands): the written notes must be that hand's only (same `keepHand` reference the follower uses), or the right hand alone would never match.
- Identical copies in a run-through (rondo, A A B A, recapitulation): the note belief must not hop between copies; the existing copy guards (page showing, run-through mode) apply to its moves.
- The model fails to load or WebGL is missing: following carries on by sound with a one-line note in Settings, never an error dialog mid-session.
- A session that outlasts the device (the iPad gets warm, runs slow down): the pace backs off, and when runs exceed 2 s it stops listening for notes and follows by sound until Follow restarts.

---

### Task 1: Written notes in score sections

**Files:**
- Modify: `engine/scorelesson.js` (scoreSection)
- Modify: `app.js` (`relayout` / section load: rebuild a score section without `written` when the notes setting is on)
- Test: `tests/notematch-unit.js` (new)

**Interfaces:**
- Produces: `section.written = { frame: Int32Array, midi: Uint8Array, t: Float32Array }`, one entry per written note in played order sorted by `t` (written seconds from the timeline start), `frame` = the section's (squeezed) lesson frame of the note's onset; one-hand references (`handLesson`) carry the hand's notes only.

- [ ] Step 1: Test `written notes follow the played order`: build `scoreSection` of `tests/fixtures/aba_dc.mxl` (D.C. al Fine); assert `written.t` is non-decreasing, `written.frame` non-decreasing and `< section.length`, every `section.played[written.frame[i]]` equals the note's played index, and the count equals the timeline's note count.
- [ ] Step 2: Run `node tests/notematch-unit.js`; expect FAIL (`written` undefined).
- [ ] Step 3: In `scoreSection`, after `makeLesson`, map each note's `t0` to its raw frame (`frameAt`) and then to the first lesson frame `j` with `source[j] >= raw` (before `source` is deleted); fill `written`.
- [ ] Step 4: Run the test; expect PASS. Run `node tests/score-unit.js` and `node tests/engine-eval.js tests/output/perf`; expect unchanged.
- [ ] Step 5: In app.js, when `settings.notes` is on and a score section lacks `written`, rebuild it the way `relayout` does (keeping learned sections and takes).
- [ ] Step 6: Commit.

### Task 2: Note matcher

**Files:**
- Create: `engine/notematch.js`
- Test: `tests/notematch-unit.js`

**Interfaces:**
- Consumes: `section.written` (Task 1).
- Produces: `export const MATCH_SETTINGS = { miss: 1, octave: 0.5, skip: 1, chord: 0.05, window: 2.5 }`; `export class NoteMatcher { constructor(written, settings = MATCH_SETTINGS); events: { frame: Int32Array, t: Float64Array, pitches: Array<Set<number>> }; row(notes: Array<{ t: number, midi: number }>): Float64Array | null }` (cost per event of ending there, cost per note; `null` with fewer than 3 notes); `byCoarse(row, searcher): Float64Array` (cost per coarse place: the latest event at or before it, min over events sharing a place; places before any event 1).

- [ ] Step 1: Tests: `exact notes end at the right event` (notes of events 10–20 of the A A B A section with their pitches → argmin row is event 20 or a written copy of it, cost 0); `an octave off costs half`; `one wrong note in ten costs about 0.1`; `byCoarse maps each event to its coarse place`.
- [ ] Step 2: Run; expect FAIL.
- [ ] Step 3: Implement (the probe's alignment: `sym/sym.mjs` `align`, with events grouped by equal `t` within 1 ms).
- [ ] Step 4: Run; expect PASS; time 60 notes over the concerto-sized fake (5000 events) < 10 ms.
- [ ] Step 5: Commit.

### Task 3: Note belief

**Files:**
- Create: `engine/notebelief.js`
- Test: `tests/notebelief-unit.js` (new)

**Interfaces:**
- Consumes: `NoteMatcher` (Task 2), the follower's `Searcher` (coarse places, `endFrame`, `coarseIndex`, `factor`) and flattened lesson (`pageAt`).
- Produces: `export const NOTE_BELIEF = { tau: 0.05, slow: 0.3, fast: 2.5, eps: 0.01, rho: 0.5, pause: 1.5, pageB: 10 }`; `export class NoteBelief { constructor(searcher, lesson, matcher, settings); setPage(page); hear(notes, upTo: number, playedFrames: number): void` (advance by the frames played since the last call, then weigh by `matcher.row` of the notes in `[upTo - window, upTo]`); `best(): { coarse, mass }`; `massNear(coarse, radius = 25): number`; `estimateFrame(lagFrames): number` (the best place moved on by the frames played since `upTo`) }.

- [ ] Step 1: Tests on the A A B A section with notes taken from its own `written` (as if played at the written pace, 1 s late): `follows straight playing` (best within one bar of the truth after 3 s, all along); `finds a jump` (jump from bar 3 to bar 13: right within 3 s); `a pause makes a restart likely` (after 2 s of no notes, a restart elsewhere is found within 2 s); `prefers the page showing for copies` (A on pages 1 and 3: a restart while page 3 shows picks page 3).
- [ ] Step 2: Run; expect FAIL.
- [ ] Step 3: Implement from `sym/hmm.mjs` on the searcher's coarse places (motion `slow..fast` × frames played, `eps`/`rho` jumps toward the page showing with `pageB`, emission exp(-(cost - min)/tau)).
- [ ] Step 4: Run; expect PASS.
- [ ] Step 5: Commit.

### Task 4: The follower decides by notes

**Files:**
- Modify: `engine/follower.js` (settings `notes`, `hearNotes`, `noteStep`, `needsNotes`)
- Modify: `tests/engine-eval.js`, `tests/practice-eval.js`, `tests/sections-eval.js`, `tests/rondo-eval.js`, `tests/score-eval.js` (`HEARD=1`: feed `<perf>.bp.json` notes, `HEARD_LAT` seconds late, default 1)
- Scratchpad (not committed): `deep/shipn.mjs` (memos through the real engine with Basic Pitch notes)

**Interfaces:**
- Consumes: Tasks 2–3.
- Produces: `FOLLOW_SETTINGS.notes = { decideMass: 0.5, over: 3, ... }` (values from tuning); `Follower.hearNotes(notes: Array<{t, midi}>, upTo: number)` (times on the follower's clock in seconds; notes during `speech` frames dropped); `Follower.needsNotes(): "burst" | "normal"` (burst for 4 s after a restart, while searching/unsure/lost, after a page flip until following steadily); with no notes ever heard the follower is exactly today's.

- [ ] Step 1: Test in `tests/notematch-unit.js`: `without hearNotes the follower is unchanged` (engine-eval's `fast` performance gives identical turn times with the notes setting on and no notes).
- [ ] Step 2: Implement `noteStep` (each `hearNotes`): when the note belief's best place holds ≥ `decideMass` and ≥ `over`× the mass near the follower's place, and is far (not the same played bar), move there through `leavesAnchor`, the flip rule, `pageAmbiguity` copies and run-through mode; `trackingWell` no longer blocks such a move.
- [ ] Step 3: Run all synthetic suites with `HEARD=1` and without; expect today's numbers both ways.
- [ ] Step 4: Run `deep/shipn.mjs` on old/p1/p2/new with notes 1 s and 1.5 s late; tune `notes` settings and whether the chroma row counts in `NoteBelief` (weight 0 / 0.3 / 0.5), judging by the mean and both halves; target ≥ 70% mean with none worse than base.
- [ ] Step 5: Commit (engine + test switches), with the measured numbers in the commit message.

### Task 5: Notes heard window by window (live-like) in Node

**Files:**
- Modify: `tools/basic_pitch_node.mjs` (`--windows W --every E`: hear `[t - W, t]` alone every E s, keep notes new since the last window and older than `t - trim`)
- Scratchpad: memo windowed transcriptions

**Interfaces:**
- Produces: the same note JSON as today (`[t, midi, dur, amp]`) plus the window choice used by Task 6: `W` (3 or 4 s) and `trim` (seconds at the window's end not trusted).

- [ ] Step 1: Transcribe the memos windowed with W 3/4 s, every 1 s, trim 0/0.25/0.5 s.
- [ ] Step 2: Run `deep/shipn.mjs` with the windowed notes (latency = trim + run time); pick W and trim (the best mean; ties → shorter W).
- [ ] Step 3: Commit the tool change.

### Task 6: Listening pace

**Files:**
- Create: `engine/notepace.js`
- Test: `tests/notepace-unit.js` (new)

**Interfaces:**
- Produces: `export const PACE = { normal: 1, burst: 2, burstFor: 4, share: 0.35, slowRun: 2, backoff: 1.5, recover: 0.9 }`; `export class NotePace { constructor(runSeconds: number, settings = PACE); interval(mode: "burst" | "normal", now: number): number | null` (seconds until the next run; `null` = don't listen for notes); `ran(seconds: number, now: number)` (a run's measured time); `fellBehind(now)` (stutter or a late run); `get status(): { runSeconds, pace, off: boolean }` }.

- [ ] Step 1: Tests: `normal pace is about once a second on a fast device` (run 0.1 s → interval 1); `bursts run twice a second when affordable` (0.1 s → 0.5); `the ceiling holds` (run 0.5 s → never below 0.5/0.35 ≈ 1.43 s); `backs off when behind and recovers slowly`; `stops when runs exceed 2 s` (`interval` → null).
- [ ] Step 2: Run; expect FAIL. Step 3: Implement. Step 4: Run; expect PASS. Step 5: Commit.

### Task 7: Live listening, setting and wiring in the app

**Files:**
- Create: `notelisten.js`
- Modify: `pitch.js` (export a `hearWindow(samples22k)` that runs the loaded model on one fixed-length window and returns notes with PITCH_SETTINGS), `listen.js` (sample tap already: `onSamples`), `app.js` (setting, start/stop with Follow, status line, speed measurement on first use, fallback), `index.html` (the setting and status in Settings → Following), `sw.js` (list `notelisten.js`, `engine/notematch.js`, `engine/notebelief.js`, `engine/notepace.js`; cache `page-turner-v18`)
- Test: `tests/notes-follow.cjs` (new)

**Interfaces:**
- Consumes: Tasks 3, 4, 6; Task 5's `W` and `trim`.
- Produces: `class NoteListener { constructor({ pace, onNotes: (notes, upTo) => void }); push(samples, rate, time); start(); stop(); setMode(mode) }`; Settings key `notes` (bool); status text ids `#notesStatus`.

- [ ] Step 1: Browser test (fake microphone playing the Warm-ups recording, `pt-settings.notes = true`): following turns every page on time; `pageTurner.notes` reports runs > 0, pace, run seconds; turning the setting off stops runs; a forced model failure (`pt-test-notes-fail`) follows by sound and shows the status line; a forced slow run (`pt-test-notes-slow`) backs off then stops.
- [ ] Step 2: Run; expect FAIL. Step 3: Implement. Step 4: Run; expect PASS.
- [ ] Step 5: Run `tests/run-tests.cjs`, `tests/test17.cjs`, `tests/learn-takes.cjs`, `tests/im-here.cjs`, `tests/native-sim.cjs`, `tests/long-text.cjs`, `tests/a11y.cjs`, `tests/speed.cjs 1,4,6` (with the setting on: listening keeps up, no long tasks over 0.25 s from listening); expect PASS.
- [ ] Step 6: Commit.

### Task 8: Release 1.2

**Files:** `CLAUDE.md`, `README.md`, `index.html` (About version), `native/ios/App/App/Info.plist` (1.2, build 22), `release/app-store.md` (What's New; fix "you need it- a little"), `release/README.md`, Help text (what the setting does), `native/ios/App/App/public/` (rebuild).

- [ ] Step 1: Update docs and versions; rebuild native (`cd native && npm install && npm run build`).
- [ ] Step 2: Run every suite once more; expect today's numbers and PASS.
- [ ] Step 3: Commit and push to main; give the owner the iPad steps and what numbers to send (the status line's run time and pace).
