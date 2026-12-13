# ScoreAtlas

The app is called **ScoreAtlas** (named by the owner; the GitHub project was renamed from page-turner, the local
folder may still be `page-turner`). A web app, iPad first, that shows sheet music and turns pages automatically by listening to the piano.
The owner is a pianist with little coding experience. Claude writes the code and explains things in plain
language; the owner tests on their iPad and reports back.

## Versions (the owner's scheme, replacing "Test N")

0.1 was the very first version. Each release adds, by its biggest change: **0.1** for a big change (like Teach, or
following straight from the sheet music), **0.0.1** for a smaller addition (like the metronome), **0.0.0.1** for bug fixes
and UI remaps. The App Store launch is **1.0** (owner, 2026-12-02: the numbers that had jumped to 1.0–1.2.0.1 before
the app was on the store were renumbered as 0.6.1.1–0.8.0.1; owner, 2026-12-04: the next upload is 1.0 again, so the
releases called 1.0 (build 16) and 1.0.0.1 (build 17) became 0.8.0.2 and 0.8.0.3). Shown in Settings → About (the top bar's tag and "What's new" were removed for 1.0); the iPad
app's version is set in `native/ios/App/App/Info.plist` (`CFBundleShortVersionString`, and `CFBundleVersion`, the build
number: raise it for every upload; App Store versions allow at most three numbers, so a fix-only 0.x.y.z release keeps
the iPad app at 0.x.y with a higher build number). Never edit `project.pbxproj` for versions: Xcode writes the owner's
Team into it, and their local copy then conflicts with our changes when they pull (happened at 0.5.4.1). History, by release: Test 1 (artifact) 0.1 · Test 2
0.1.1 · Test 3 (Teach and Follow) 0.2 · Test 4 (practice mode) 0.2.1 · Test 5 (sections) 0.2.2 · Test 6 (fixes)
0.2.2.1 · Test 7 (sheet music) 0.3 · Test 8 0.3.1 · Test 9 0.3.2 and its fixes 0.3.2.1 · Test 10 0.3.3 · Test 11
(library, Pencil, display, offline) 0.4 · Test 12 (design pass) 0.4.0.1 · Test 13 0.4.1 · Test 14 0.4.2 · Test 15
(wrong-note detection) 0.5 · Test 16 0.5.1 · Test 17 0.5.2 · 0.5.3 · 0.5.4 · 0.5.4.1 · 0.5.4.2 · 0.6 (reading music on the server) · 0.6.0.1 (new logo and website) · 0.6.0.2 (one reading per piece) · 0.6.0.3 (start flicker, bar boxes, loops, Count on Me) · 0.6.1 (cleaner copies, failure reasons, UI pass) · 0.6.1.1 (coherence pass, long names; was called 1.0) · 0.6.2 (printed bar numbers, curved scans, rest turns, cleaner pages on the server; was 1.0.1) · 0.7 (Learn from my playing, speech filter, I'm here, pencil removal; was 1.1) · 0.8 (calibration, sound translation, run-throughs, misread notes corrected, pedal option; was 1.2) · 0.8.0.1 (translation and pedal off, calibration hidden; was 1.2.0.1) · 0.8.0.2 (calibration removed, coherence check; iPad build 16; was 1.0) · 0.8.0.3 (the owner's whole-session test: rest turns on two-piano scores, stuck following, boxes on a page read with too many lines; iPad build 17; was 1.0.0.1) · 1.0 (App Store launch: several guesses kept alive while following; iPad 1.0 build 18) · 1.1 (Learn from my playing by hindsight: the pianist's takes as a second opinion; iPad 1.1 build 19) · 1.1.1 (page scroll bar; iPad 1.1.1 build 20) · 1.1.2 (takes overrule the tracker; iPad 1.1.2 build 21) · 1.2 (following by notes: Basic Pitch in Safari, Transkun on the iPad's Neural Engine; iPad 1.2 build 22) · 1.2.1 (bar lengths fitted to the meter, Transkun through Accelerate; iPad 1.2.1 build 23) · 1.2.2 (the notes vouch for the place while following by notes; iPad 1.2.2 build 24) · 1.2.3 (your tempo: the sheet music made again at the pace the pianist plays it; iPad 1.2.3 build 25) · 1.2.3.1 (false ending brackets no longer skip passages; iPad 1.2.3 build 26) · 1.2.4 (restarts from the top found faster, D.S. al Coda followed; iPad 1.2.4 build 27) · **1.2.4.1** (a jump into a page turn's lead window keeps that turn; iPad 1.2.4 build 28; current, not uploaded: the owner uploads when they say; 1.1–1.2.4.1 were never uploaded). The "Test N" entries below are those releases.

## Status

- **1.2.4.1 (missed page turn after a jump, iPad 1.2.4 build 28, 2026-12-13; not uploaded):** found while judging
  pages (not only bars) on the owner's memos: a jump (`moveTo`) that landed in a turn's lead window (the beat or so
  before a new page, where `checkTurns` fires early) set `turnIndex` past that turn, so the page never turned: the
  highlight went on to the next page's bars with the old page showing ("bar right, page behind": EOA by sound 1.6% of
  moments, Schumann 1.9–2.2%). Now `moveTo` keeps that turn due but marks it `lateTurn`: it fires when the new page's
  own first bar is reached (not a lead early on a jump's say-so; a first fix that fired it at once followed a wrong
  jump to the next page in EOA t4). Reader 11 memos (fair keys): pages EOA by sound 79.3 → 81.8, by notes 87.6 → 87.8,
  Schumann by sound 83.8 → 85.0, by notes 90.2 → 91.8; bars EOA by sound 73.7 → 74.4, the rest the same or within
  0.3; old readings and simulated page flips the same; public practice (random restarts, the follower turning pages
  itself) PUBLIC; synthetic suites identical. `tests/turn-jump-unit.js`. sw.js cache v24.
- **1.2.4 (restarts from the top, D.S. al Coda, iPad 1.2.4 build 27, 2026-12-13; not uploaded):** from the owner's
  "make following as good as possible" weekend (lab notes NOTES6 in Drive). **Piece start** (`FOLLOW_SETTINGS.
  pieceStartBonus` 0.3, search.js): after a restart (or the first look), a match whose path begins at the piece's first
  bar costs 0.7 as much (path origins tracked by a second pass over the same rows): the owner goes back to the very top
  often (Encourage One Another: most restarts). Owner memos pooled: EOA by sound 71.9 → 74.6, by notes 82.4 → 83.7;
  Schumann a tie (65.2 → 65.3, notes 76.9 = 76.9); with simulated page flips EOA 72.8 → 73.7, Schumann 66.8 → 66.9.
  Public (50 pieces): practice with random restarts a tie (84.41 vs 84.37), practice where 30% of restarts go to the top
  (follow.mjs `--tops`) 83.75 → 84.45, run-throughs 91.66 → 91.76; synthetic suites unchanged. **D.S. al Coda**
  (score.js `playOrder`): a D.S. whose segno wasn't read is no longer taken back to bar 1; "To Coda" goes to the bar
  after the D.S. bar when the coda sign wasn't read; "D.S. al Coda" with its D lost ("' .S. lCod") is recognized. Pieces
  added before are made again once when their order changes (app `PLAY_ORDER` 2, sections carry `endings: 2`).
  **Audiveris patch 13** (`server/audiveris-patches/13-segno-coda.patch`, on the branch, not yet on the server): no
  segno or coda had ever been exported (`StaffBarlineInter.getRelatedInters` ignored a barline's own relations when it
  has member bars), markers now link to the closest barline, jump texts after a bar's last chord to its closest chord;
  test pieces with D.S. al Coda read 36 bars (back to bar 1) before, the true 24 and 22 now; the test pieces, Warm-ups
  and EOA read the same; Count on Me finds its segno (111 → 146 bars played; its "2nd time To Coda" is under the
  watermark, so the second pass plays on to the D.S.). Ships to the server after the public scans are read with it.
  **Tempo words** (score.js `wordTempos`, `SCORE_SETTINGS.tempoWords`, off): Allegro, Andante, Tempo I... set the tempo
  where no metronome mark was read; public run-throughs 91.66 → 92.77 but all from one piece (Pathétique 36.5 → 94.6;
  Scriabin 5 80.6 → 71.6: "Languido", "Meno vivo" far slower than the words say), owner Schumann +0.9: practice
  pending. **Not shipped:** density starting tempo (a tempo guessed from how busy the music is: public first sessions
  +2–3 points, but a synthetic suite case fails: test pieces start at 143 against their performances at 90-ish);
  trackRatio 0.45 (ties); "go back a few bars" prior (the owner's Schumann restarts land > 30 bars away 62% of the
  time). Tests: follow-rules-unit (piece start), score-unit 62 (D.S., tempo words), endings.cjs (play order 2).
  sw.js cache v23.
- **1.2.3.1 (false ending brackets, iPad 1.2.3 build 26, 2026-12-13; not uploaded):** Audiveris can take an 8va line or a
  tuplet bracket for a first/second ending; `playOrder` (score.js) then skipped whole passages (no repeat sign sends
  the player back, so the bars of "ending 1" or "ending 2" were left out of one pass or the other). Now a group of
  endings counts only when one of its bars has a backward repeat, a D.C. or a D.S. (real endings always do); otherwise
  the brackets are ignored and every bar is played. Found on the public scans (Reader 11 readings of 38 LilyPond-made
  pages): 7 of 38 readings change, all toward the true scores (Chopin Ballade 3 played 96 → 241 of 241 bars, Scriabin
  Sonata 5 120 → 457, Etude op. 25/5 69 → 141, Beethoven 22-1 83 → 133, Arabeske 148 → 233); following those 7 in
  practice 21.6 → 37.7% right (Ballade 3 26 → 71, Scriabin 5 12 → 48, Arabeske 41 → 60, Beethoven 22-1 4 → 16).
  Unchanged: every test piece's order (aba_dc, aba_repeat, rondo, Warm-ups, written and read), the owner's EOA and
  Henle readings (so the memos follow exactly as before); the Peters reading 522 → 533 of 533; Count on Me (Reader 11)
  107 → 111: its real 4-bar first ending (bars 57–60) had lost its repeat sign in the reading and was skipped, now
  played. Pieces added before: `reorder` (on open, after refitMeters) makes the sheet music again when the order comes
  out differently (sections carry `endings: 1`); takes are labeled with the old order's bars, so learning starts
  afresh (the tempo learned is kept). Tests: score-unit (4 checks), `tests/endings.cjs`. sw.js cache v22.
- **Reader 11 (the reading server, 2026-12-13):** Audiveris 5.9.0 with our patches 01–12 (`server/audiveris-patches/`,
  applied in order by the Dockerfile, each with a one-line reason at its top; switches on by default: 08 strong heads
  0.4, 09 clef clears heads 0.7, 10 chord times rescued, 11 missing opening clefs inferred; 12 a timed-out step no longer
  loses the whole book), `indentations=false`, pages Audiveris can't read at 300 dpi redrawn larger or smaller
  (`pageScale` in clean.mjs: staff lines under 13 px apart drawn at about 20; over 19.5 Mpx drawn smaller), pages that
  break down listed as `skipped` in the job (reader VERSION 11). Measured: public scans followed (32 both read) 55.6 →
  56.4% and 37 of 38 read instead of 32; owner memos pooled by sound Schumann 61.6 → 65.4, EOA 55.8 → 57.8, by notes
  70.6 → 73.2, 72.8 → 74.1. The app needs nothing new (skipped pages are shown once the app reads `skipped`).
- **1.2.3 (your tempo, iPad 1.2.3 build 25, 2026-12-13; not uploaded):** found during the owner's "make following as
  good as possible" weekend (lab notes NOTES6 in Drive). Readings without a tempo mark (both owner pieces; Audiveris
  rarely exports one) were synthesized at 90 quarter notes a minute; the owner plays Encourage One Another about 2.1–2.4x
  and the Schumann about 1.3–1.5x that (answer keys, `tools/tempo.mjs` in the lab), so the follower trailed. **Shipped:
  `engine/tempo.js`**: `playedPace(time, pos, n, frameRate, keep)` measures, after a session, how fast the follower moved
  through the reference where it was sure (samples every 0.5 s, 4 s windows every 2 s, every sample sure, catch-up jumps
  up to 4 s of the reference per 0.5 s counted (the follower creeps at about its own pace and catches up by small jumps:
  without them EOA at 90 read 1.1x, with them 2.0–2.4x), back at most 0.3 s, at least 1 s moved; trimmed mean of the
  middle 60%; at least 5 windows covering `minShare` 0.25 of the session: on the public set a Beethoven sonata followed
  39% right read 0.35x for its real 2.3x from 20% of the session, every reading covering a quarter or more was within
  about 20%); `nextScale(current, history)`: the median of the last 5 sessions (each pace × the scale it was followed
  at), clamped 0.5–3, changed only when 1.25x away. `timeline(score, order, 90, scale)`, `scoreSection` settings
  `tempoScale` (section.tempoScale). App: `learnTempo` after each session (Learn from my playing on, both hands, sheet
  music frames only) keeps `<key>|tempo` { scoreTag, history (last 10) }; when the scale changes, waits for the look
  back (takes) and idle, then `addScore(..., { tempoScale, keepLearned })` (takes and corrected notes kept, `retagTempo`);
  the scale stays in the options for the same file, another file forgets it; one hand made at the same scale; Forget
  what it learned resets it (and remakes at 1); the Piece panel says "At your tempo, learned from your playing (about N
  quarter notes a minute)"; `pageTurner.tempo`. sw.js cache v21. `tools/synth_wav.mjs` takes a tempo scale (4th
  argument) and adds a faint hiss (without it the noise learner took a clean WAV for silence). Measured (connected %
  right): **owner memos with the tempo learned from the OTHER memos** by sound: Schumann p2 59.4 → 63.7, new 59.5 →
  66.5, p1 64.9 → 67.2; by notes (+ vouching): p2 71.2 → 74.0, new 78.5 → 79.1, p1 77.0 → 78.4 (pooled 75.1 → 76.9);
  EOA with the reference at 180 (what a session teaches): by sound pooled 55.8 → 71.9 (t1 67.4 → 71.7, t2 55.9 → 61.3,
  t3 58.2 → 81.8, t4 52.2 → 71.3, t5 45.3 → 81.3), by notes t1 76.1 → 80.4, t2 74.8 → 80.2, t3 81.8 → 87.3, t4 66.1
  → 80.0, t5 73.3 → 88.0. **Public set (50 pieces, run-throughs, tempo learned from a first run)**: marks ignored (as a
  reading without them) 89.9 → 91.6 (15 better, 5 worse: Chopin Sonata 2/4 55 → 89, Liszt S145/2 72 → 99, Ballade 1
  80 → 97; Chopin op. 10/2 96 → 84 at a correct 1.92x); marks kept 92.8 → 93.5 (4 better, 2 worse: Mozart 12-1 87 → 85 and 12-3 91 → 89). Synthetic suites unchanged by construction
  (scale 1 until learned): score-eval 34/34, learn-takes 9/9, meters 5/5, run-tests 33/33. Tests `tests/tempo-unit.js`
  (21), `tests/tempo-learn.cjs` (Warm-ups played at 1.6x, `tests/output/scores/warmups_fast.wav` made by
  `node tools/synth_wav.mjs samples/warm-ups.musicxml tests/output/scores/warmups_fast.wav 100 1.6`: learned 1.6x,
  takes kept, panel line, kept after a reload, page 2 on time, Forget, learn off). **Measured, not shipped:** ADAPT
  (tracker step costs eased when the follower's own 2 s pace is high, no learning): EOA pooled 55.8 → 61.6, Schumann
  61.6 → 63.3, but on top of the right tempo 71.9 → 70.5; a starting tempo guessed from how busy the music is (public
  fit: tempo = 242.3 × onsets per quarter^−0.764; EOA 240, Schumann 172): EOA 68.1, Schumann 65.9 pooled by sound, but
  it would remake the test pieces (143) and the Warm-ups (184, its recording is at 90) and it was fit on performance
  tempos (practice is slower): public test pending; a tempo per bar learned from the follower's path (Schumann's
  tempo varies 1.07–2.0x by 30-bar block, the same in every memo): by notes pooled 76.9 → 78.4–78.5, by sound 65.7 →
  65.6: not built into the app yet.
- **1.2.2 (the notes vouch for the place, iPad 1.2.2 build 24, 2026-12-13; not uploaded):** from the owner's "make
  following as good as possible" weekend (2026-12-12/13; lab notes NOTES6 in Drive "ScoreAtlas/Lab (Claude)"). **Shipped:
  `FOLLOW_SETTINGS.notes.vouch` 0.5** (Listen for notes only): when the last look put ≥ half of the note belief near
  where the follower is (fit good, the look ≥ `vouchAfter` 2.5 s after the last restart, pause or jump, at most
  `vouchFresh` 2.5 s old), the notes vouch for that place: a poor sound match (pedal, a dense passage) doesn't make it
  unsure or lost (`notesVouch`, in the lost count and `unsure`). Public set
  (50 ASAP/MAESTRO pieces, practice with notes): right 89.3 → 90.2%, 21 pieces up, 0 down, wrong unchanged; owner memos
  by notes (connected moments, pooled): Schumann 70.6 → 75.1%, Encourage One Another 72.8 → 73.4% (no memo with fewer
  moments right; EOA wrong +0.9); HEARD suites: score 34/34, rondo 42/42 0 stray, hindsight 10/10; following by sound
  untouched. **Also in the code, off by default** (from the branch `claude/1.2.2-wip`; parity with 1.2.1 checked on the
  owner memos): `repeatTwins` (FOLLOW_SETTINGS: repeat twins at the first lookup), `SCORE_SETTINGS.refSound`
  "learned" + `learnedMix` (engine/lref.js; the MAESTRO-trained model `engine/lrefmodel.js` is NOT in main or the app:
  it must be passed as `settings.model`, and shipping it needs the owner's MAESTRO credits, see below), `searchCache`,
  pair costs a row at a time (exact), `resound` (sheet music made with another reference sound is made again),
  `partList` bars/along, the reader's skipped pages (shown when the server sends them). **Not shipped (measured):** the
  learned sound (blend 0.5) and score `trackRatio` 0.45: both help the public set (practice with loops 74.6 → 78.7%
  with twins) and the Schumann memos (sound 61.6 → 64.1% pooled) but hurt Encourage One Another by sound (55.8 →
  54.0% pooled; each alone too): the owner's rule ("A change ships only if it helps on the big database and doesn't hurt
  on my recordings"). On EOA the learned sound adds no evidence (one search: right/best-wrong 0.97 either way; Schumann
  0.86 → 0.81) and its wrong moments are mostly far places, not verse copies. **Next on the branch:** the p11b reading
  (Audiveris patches 01–11 with constants on, clef inference) beats the live reading on every pooled owner measure (sound
  Schumann 61.6 → 65.4, EOA 55.8 → 57.8; notes 70.6 → 73.2, 72.8 → 74.1): goes to the server after its public tests
  and a Docker build. Tools: scratchpad `owner/tools/pooled.mjs`, `onelook2.mjs`, `wrongcopy.mjs`, `mdiff.mjs`. sw.js
  cache v20.

- **1.2.1 (bar lengths fitted to the meter, iPad 1.2.1 build 23, 2026-12-11; not uploaded):** the owner asked to
  improve following "any way possible" (Legato if it reads better, Audiveris as much as possible, anything else).
  **Shipped: `fitMeters`** (score.js; called in `scoreSection`, and by app.js's `scoreOf`, `scoreAsFollowed`,
  `addScore` (before barInfo), `barInfoOf`): a reader that misreads rhythm (missed triplet marks, extra voices) makes
  bars too long, rarely too short (Henle Solo part: only 269 of 545 bars as long as their meter). Stretches cut at
  double bars and time signatures (`m.time`, quarters per bar, now read by readScore; "3+2" added up); a stretch's
  meter is the signature in force (printed at its start, else the previous stretch's meter) while ≥ 15% (`rare`) of
  its bars have that length, else the shortest length held by ≥ half as many bars as the most common one; bars longer
  than the meter and ≤ 2.5× (`most`: a cadenza written as one bar stays) are squeezed to it, notes in proportion.
  Henle: 4, 6, 4, 2 as printed, also bar 185 where Audiveris missed "Allegro, Tempo I" back to C (bars 185–452 read as
  6/4: 313–452 holds 37 bars of 6 and 31 of 4): 335 bars squeezed. Memos (`deep/shipn.mjs`, PACE as shipped): sound
  64.6 → **67.0** (61.9/73.3/61.8/70.8, all four better), Basic Pitch 70.1 → **72.2** (63.8/80.6/67.4/77.0, all
  four), Transkun 74.3 → 73.8 (65.8/80.4/71.1/78.1, a tie). The file's own meters only (no missed change): 64.8 sound
  (a tie): the missed change is what mattered; stretching short bars too (FITALL): 65.2 / 73.2, worse. A first rule
  (shortest length held by ≥ 10% of a stretch, ignoring the signature) squeezed Count on Me's 4/4 to 3/4 (its reading
  has many 3-quarter bars): the signature now holds while common. Count on Me 11 bars and Encourage One Another 8
  squeezed (all > 4 to 4), the test pieces, Warm-ups and scan-test none (synthetic suites identical by construction:
  nothing to fit). Pieces added before: `refitMeters` (on open, after relayout) adds the sheet music again
  (keepLearned) when fitMeters would change a bar; sections carry `meters: 1`. `tests/meters.cjs`, score-unit (6
  checks). **Transkun speed** (9b4fa79, after the owner's first build said Transkun was too slow): a build from Xcode's
  Run button isn't optimized and the engine's plain Swift loops (about 130 million steps a look) ran many times
  slower: heavy loops through vDSP/BLAS and pointer copies; the plugin reports each step's time (sound, network,
  notes) and the build type, in the Xcode console and in Settings' too-slow message; waiting for the owner's next
  photo. **Measured, not shipped:** **pencil remover keeps ledger lines** (clean.mjs `ledgers`, `--ledgers`, off by
  default; a42089a): flat components (≤ 10 px high, 12–100 px wide, ≥ 3× wider than high at 300 dpi) aren't erased;
  the reading's notes fit the memos better (readq 81.2 → 82.5%, one look by notes 73.9 → 75.0) but following didn't
  (sound 62.6 vs 64.6, Basic Pitch 70.3 vs 70.1, Transkun 73.1 vs 74.3; also with answer keys mixed from both
  readings). **Audiveris 5.11.0** (built in the scratchpad `aud511/`): 547 bars, 26/31 pages exact (11 bars off vs 13),
  notes fit worse (readq 78.1 vs 81.2%), time signatures misplaced (155, 447, 454, 455): staying on 5.9.0. A missed
  8va isn't a cause (1 of 303 staff-bars fits an octave off). **Legato 2** (the owner gave Hugging Face access; weights
  1.9 GB, gated, Llama 3.2 license: shipping needs "Built with Llama" on the open-source page): on whole four-staff
  systems it degenerates, so the solo's two staves are cropped (`legtools/crops.mjs`: top at the first blank band above
  the staff, so high ledger notes stay), greedy, repetition penalty 1.1, 25–45 s a line on 4 cores (128 lines: about
  1.2 h here; the 2-vCPU server would need hours a piece); ABC → MusicXML by Legato's abc2xml with octave shifts
  applied (`legtools/toxml.py`), merged into Audiveris's bars system by system when the counts match
  (`legtools/merge.mjs`: replace, union, one hand, meter choice, `vote`: a note kept when 2 of 3 readings have it).
  **All 31 pages (2026-12-12): not shipped.** 115 of 128 lines had Audiveris's bar count (487 bars replaced); page 30
  (fast 2/4) fails (the crop's bottom, midway to Klavier II, cuts the solo's low octaves). Legato's notes match the
  playing better with no answer key (readq 81.2 → 87.7%; back-to-back 4 s moments landing on places that follow each
  other, `legtools/cont.mjs`, 57.5 → 63.2%, all four memos), but following doesn't gain. **Answer keys lean toward
  the reading they were made from** (one look by notes: Audiveris's key 73.9 vs 70.2 with Legato, a mixed key 73.2 vs
  76.7; following by sound 67.0 vs 64.4, mixed key 69.7 vs 72.3), so readings are compared with a fair key:
  `legtools/keyagree.mjs` (moments both readings place within 2 bars: 637 of 966) and `keyinterp.mjs` (plus moments
  between two agreed ones). With it, following by sound 81.9 → 78.8 and by Transkun's notes 89.3 → 86.6 (worse);
  Legato's notes in Audiveris's bar lengths 78.5 / 86.9, right hand only 78.0 / 88.4; one look a tie (87.6 / 87.4).
  Vote of three readings: ties. Cost: 5.9 GB of memory and 52 s a line on 2 threads (about 2 h a piece; the 4 GB
  server can't run it). **Audiveris at 400 dpi**: Audiveris draws every PDF page at 300 dpi
  (`org.audiveris.omr.image.ImageLoading.pdfResolution`), so the "400 dpi" test in 0.6.2 was really 300 dpi. With the
  constant at 400 (staff spacing 20–22 px instead of 15–16): pages 23 (GridBuilder) and 30 (a crash) fail every time,
  so nothing is exported (the others exported by `-sheets`, `legtools/splice.mjs`); same bars on the other pages, false
  first/second endings at bars 206–209 and 420, 876 s vs 727 s; notes a tie without a key (readq 81.2 / 81.2,
  continuity 57.4 / 57.5), worse with keys: stays at 300 dpi. **Audiveris switches** (`-constant
  org.audiveris.omr.sheet.ProcessingSwitches.X=true`, scratchpad `sw/`, `sw/eval.sh`): `implicitTuplets` (triplets
  whose "3" isn't printed) keeps 8% more solo notes (7827 vs 7249), 322 bars too long instead of 335, same bars per
  page, readq 82.5, continuity 59.4, one look 74.5 / 88.3 (fair key), but following ties (sound 66.3 vs 67.0, fair key
  71.3 vs 72.2; Transkun's notes 73.7 vs 73.8): off. `fingerings`: no change. Pattern: readings a little closer to the
  playing note for note haven't moved following (ledger lines, Legato, triplets); `legtools/errtypes.mjs` (labeled bars:
  19.7% of written pitches never heard, a third each a semitone off, an octave off, other; no key or system stands
  out) found nothing systematic left to repair.
  Tools for measuring readings without following: `legtools/readq.mjs` (share of 2 s moments whose Transkun notes
  match the best 1–3 bars ≥ 0.65; differences under 0.01 are noise: "poor" read 82.6 but followed worse),
  `legtools/onelook.mjs` (one look by notes per judged moment, ±2 bars, 15 s a run), `legtools/key.mjs`/`keymix.mjs`
  (answer keys from another reading, or the better of two per moment). shipn: `MXL=`, `MERGE=`, `KEY=`, `METERS=`,
  `FITALL`. Notes `deep/NOTES5.md`.
- **1.2 (following by notes, Transkun on the iPad, iPad 1.2 build 22, 2026-12-11; not uploaded):** spec/plan
  `docs/superpowers/{specs,plans}/2026-12-11-note-following*` and `…-transkun-on-ipad*`. **Following by notes**
  (Settings → Listen for notes, beta, off by default): score sections carry their written notes (`L.written`);
  `engine/notematch.js` (`NoteMatcher`: notes heard in the last 2.5 s lined up with the written ones, pitch in chord,
  octave exact, a cost per coarse place) and `engine/notebelief.js` (`NoteBelief`: a probability per coarse place moved
  by the notes, after `sym/hmm.mjs`); follower `hearNotes(notes, upTo)` / `noteStep` (moves through the usual guards:
  `startMass`, `decideMass`, `over`, `fitCost`, `anchorMass`, `runMass`, `chromaFit`, copies left to the tracker) and
  `needsNotes()` (burst after restarts, flips, searching); `useNoteSettings(over)` per recognizer (none differ yet).
  `notelisten.js` `NoteListener` with a recognizer: `basicPitch()` (pitch.js `hearWindow`, 22.05 kHz, 4 s windows, trim
  0.25) or `transkun(plugin)` (44.1 kHz, 16 s windows, trim 0.15: on the old memo Transkun's clip notes match its
  whole-recording notes 99% up to 0.1 s before a clip's end), `transkunPlugin()` only in the native app; incremental
  recognizers get only the new samples (`sent`, base64 16-bit); if Transkun stops before any run, app.js starts Basic
  Pitch instead. `engine/notepace.js` `NotePace`: about once a second, 2/s in bursts, at most 35% of the device's time,
  backs off, stops (follow by sound) when too slow. The belief's tau 0.05 was tuned with looks every 0.25 s:
  `every: 0.25` (follower `notes.belief`) scales it by the time since the last look (a fixed 0.0125 scored the same on
  the memos but made 0.25 s looks 4x too sure: stray copy jumps in score-eval HEARD=1). Settings say how often it
  listened last time and how long one listen took (the owner's iPad numbers). Memos at the real pace (notes 0.6 s late,
  `deep/shipn.mjs` PACE=1; old / part 1 / part 2 / new): sound alone 58.9/71.6/57.8/70.2 = **64.6**; Basic Pitch
  60.8/78.3/64.9/76.4 = **70.1**; Transkun's notes 67.1/80.9/69.8/79.2 = **74.3** (looks every 0.25 s 74.7; startMass
  0.35 + chromaFit 1.3 74.1; decideMass 0.4 + over 2 74.2; chromaFit 0 73.2). **Note-first follower measured, not shipped** (option 1, second
  half): the prototype's 79.9 had judged the old memo leniently (another copy's bars accepted; the follower is judged
  strictly there): strictly, with looks every 0.25 s and notes 0.6 s late, 66.8/83.0/74.8/80.9 = 76.4 against the
  follower's 75.3 at the same looks (74.3 at the app's pace): about +1, mixed (part 2 +4.6, old −2.5), within this
  test's noise, and letting a belief decide alone hopped between copies before. Notes vetoing sound-only jumps: +0.5
  (noise). Listening faster (with `every`): 1 a second / 4 in bursts 73.9, 2 / 4 74.7 (Basic Pitch 1 / 4 70.9): ties,
  pace kept. Notes matched over 4 s instead of 2.5 s: 72.8 (worse). Scratchpad `deep/NOTES4.md`; `deep/shipn.mjs` now merges `B_`/`M_` settings over the shipped ones (it
  had dropped `every` when none were given). **Transkun on the iPad** (option 1, first half): `tools/transkun_export.py` (venv with transkun,
  coremltools 9, soundfile, soxr) converts Transkun 2.0's network (MIT) to Core ML (`transkun.mlpackage`, 29 MB, iOS 15,
  fp16 inside, fp32 outputs; fp16 onsets = fp32 on 6 memo clips) and writes the front end's tables
  (`transkun-front.bin`); ONNX Runtime was dropped (CocoaPods only, would change the Xcode project). The FFT front end
  (691 frames, hop 1024, window 4096, 6 windows, 229 mel bands) and the score matrix (values to 5e4, beyond fp16) stay
  out of the model: `engine/transkun.js` (`features`, `scores`, `viterbi`, `decodeNotes`; front end matches Transkun's
  to 1e-6, decoding identical on all 88 keys of a memo clip) and its Swift copy in `native/plugins/transkun/` (a local
  Capacitor plugin, SPM: `TranskunPlugin.swift` start/push/listen/reset, `TranskunEngine.swift`: vDSP FFT checked
  against a direct DFT at start, BLAS, Viterbi; the model compiled once into Application Support; license file
  bundled). `npx cap sync` lists it in `CapApp-SPM/Package.swift` and `packageClassList`; `project.pbxproj` untouched.
  **Never compiled or run here** (no Xcode): the owner's first build is the real test. Tests: `tests/transkun-unit.js`,
  `tests/notes-follow.cjs` (Basic Pitch; recognizer missing; too slow; a stand-in Transkun plugin: 44.1 kHz pushes,
  notes reach the follower, Settings name it; Transkun failing to start falls back to Basic Pitch), notematch/notebelief/
  notepace units, `HEARD=1` score-eval/rondo/hindsight. Suites unchanged (24/24; 44/45 31/32 0 stray; 14/14; rondo
  42/42; score-eval 34, HEARD 34). Also: `longerLook` only compares places with 10 s of history behind them (three
  taught sections "faster" fixed). The iPad app's public/ files had lacked the 1.2 files: rebuilt. sw.js cache v19.
- **1.1.2 (ideas 2–7 tested, takes overrule the tracker, iPad 1.1.2 build 21, 2026-12-10):** the owner picked ideas
  2–7 from the deep dive and asked to ship every one that helps. Tested in a copy of the engine with switches
  (scratchpad `deep/eng3`, `deep/NOTES3.md`; `deep/runall.sh`: old memo 16 × 90 s, both halves and the new memo whole;
  baseline 58.9 / 71.6 / 57.8 / 70.2, mean 64.6; `deep/runown.sh`: the 8 takes pairings of 1.1, mean 64.5; one-search
  probe `deep/feat2.mjs`). **Shipped, idea 7** (`takesOverrule` 0.65, `takesOverruleTake` 0.7, follower
  `takesSayElsewhere`, search returns `takes`: the best take's scaled cost per place): while tracking well, a far place
  (not the same or next played bar) that a take covers is still taken (usual votes) when it fits ≤ 0.65× the cost here,
  the take fits it ≤ 0.7× its best near here, and the fit is good. Pairs 61.9/73.0/56.6/71.3/62.7/72.4/55.1/63.3 →
  64.9/73.0/56.6/71.3/64.1/73.0/55.4/65.2 (mean 64.5 → 65.4, none worse; the old memo's restarts gain most); a looser
  0.8/0.8 gave 65.2 with the new memo −1.1. Without takes nothing changes (synthetic suites identical). **Not shipped:**
  idea 2, places played in the last minutes favored (visit map, half-life 3 min, costs × (1 − k·share)): always on
  k 0.1 63.7, only when searching k 0.2 63.2; idea 2b, the 12 s before where they stopped favored after a stop: 64.7
  (tie; halves −1.2/+1.0); idea 6, line starts (score systems) favored after resuming: 64.3; idea 5, low and high
  registers apart (24 numbers, split at G3, cost mixed with weight b): one search 54.2 → 57.3% (b 0.3; new + old
  memos 59.7 → 63.2) but following 63.6–63.7 (search and tracking, search only, b 0.15/0.3; part 2 −3.6 to −4.3); idea
  4, rhythm (onset density): one search +0.7 at best, −0.3 stronger, not tried further; idea 3, takes learned live
  (hindsight over the last 4 min every 2 min, 20 s behind): halves 71.6 (=) / 59.1 (+1.3), new 69.7 (−0.5), a tie at
  the cost of a look back while playing. sw.js cache v17.
- **Deep research (2026-12-11): following by notes** (owner asked for the best long-term solution, even if it takes
  weeks; nothing shipped; scratchpad `deep/NOTES4.md`, `sym/`). **Bass/treble split diagnosed**: rescaling its costs to
  the chroma background (fixed thresholds) gave 64.7 (tie; old +4.9, part 2 −4.3), a silent register neutral 63.3: a
  noisy stand-in for "which octave". **Notes**: the memos transcribed with Transkun (MIT, 13.6M params, 16 s segments;
  not the truth's transcriber) and aligned note for note with the reading (pitch-in-chord, octave exact; `sym/sym.mjs`):
  one search right old 84.7 / new 76.0 / p1 79.0 / p2 71.4% vs chroma 58.6 / 60.5 / 60.5 / 47.5 (right/wrong cost 0.46–0.61
  vs 0.92–1.02); pitch classes only 30% (octaves matter); notes 1 s late 83.6, 2 s 79.0; only the last 16 s of sound
  transcribed (live-like) 84.8 (8 s clips 47, 4 s 37: the model needs its 16 s); Basic Pitch notes 67–70. In the
  current follower (notes folded into the search, w 0.5, 1 s late): 71.2 mean (67.1/73.0/78.3/66.2 vs 64.6). A
  **note-first follower prototype** (`sym/hmm.mjs`: a belief over the written timeline moved by the notes heard, 1 s
  late): 81.4/80.9/82.4/74.8 = **79.9%** (Basic Pitch 73.0; judged leniently on the old memo: strictly 76.4, see 1.2). Cost: 2.4 s per 16 s clip on 4 server cores (iPad speed
  unknown: needs Core ML). Not checked: identical copies in run-throughs, turn timing, synthetic suites.
- **1.1.1 (page scroll bar, iPad 1.1.1 build 20, 2026-12-10):** the owner asked for a scroll bar at the bottom to move
  through long pieces faster ("the best and most aesthetic way"). `pager.js` (`Pager`), `#pager` in the stand: one dot
  per page, evenly spaced (owner's follow-up; `--dot` 2–5 px, half the space between dots, `--dot-open` when open), in
  the margin under the page; the page(s) showing under a brass capsule that slides as pages turn (`.pager-fill`, from
  `--a`/`--w`/`--n`), bookmarked pages a brass ring (`.bm`; showing and bookmarked: a light dot inside the capsule);
  touched, it grows into a frosted pill, the knob sits on the dot of the page under the finger, and a card above shows a
  small picture of that page (`pageThumb`, about 150 × 194, kept per piece in `thumbs`, at most 60, drawn after the
  finger rests 60 ms), "Page n of N", its bars (`pageInfo`: printed numbers of the sheet music's boxes on that page)
  and bookmark names; letting go after a drag goes there (`goToPage`: a hint to the follower); a first tap only opens
  it (a stray touch at the bottom of the page never jumps), a tap while open goes; closes 1.6 s after. role slider
  (aria-valuetext), Home/End; arrows and Page Up/Down keep turning pages like the pedal. Only with 3+ pages, in idle
  and Follow (not Teach, replay, Hear), hidden when locked or zoomed; never a page tap (`.pager` in `isControl` and the
  tap filter). Bookmarks now load when a piece opens. `tests/pager.cjs` (light and dark, `--shots`). sw.js cache v16
  (`pager.js` in the list).
- **1.1 (Learn from my playing by hindsight, iPad 1.1 build 19, 2026-12-10):** the owner sent a new memo (10:40,
  memorized practice, scratchpad `deep/new/n.wav`, truth `tn.txt`, 178 judged moments; never commit) and asked to try
  solutions 1 and 2 from the deep dive and ship only what helps. **Shipped** (`engine/hindsight.js`, Searcher
  `opinions`, app `learnTakes`): after each session (both hands, ≥ 20 s, setting on) `hindsightTakes` runs the
  forward-backward of `sol5/hind.mjs` over the PracticeLog against the sheet music alone (block checkpoints: the
  backward pass redoes each block's searches, a few MB) and keeps takes (conf ≥ 0.9 at every update, ≥ 8 updates,
  played bar steps 0–2, ≤ 40 frames apart, ≤ 50 quiet; each frame labeled between its updates); `keepTakes` newest first
  up to 20 min (`maxSeconds`); stored as `<key>|own` { scoreTag (the score section's taughtAt), takes } (features only,
  not sound); kept with corrected notes (`keepLearned`), dropped with new sheet music, Forget what it learned (`ownGen`
  stops a look back still running), piece removal (store.js). Follow passes them as `opinions` (not with one hand):
  `Searcher.opinionTable` coarsens them and maps each position to the sheet music's position at the same share of the
  same played bar (`foldTo`); a take's first and last bars are left out (partly played, edges hold a moment of the next
  passage), except the piece's first/last bar, placed from the bar's end/start at the neighbor bar's tempo; twins (same
  measure = repeats, or `sameAs`: same notes, from `sameBars` in score.js, set by scoreSection, `ensureSameAs` for
  older sections when their bar count still matches) get the take too. In `search()` the takes' DTW row is scaled by
  median(score row)/median(takes row) and where a take covers a place its cost becomes the mean of the sheet music's and
  the best take's (`opinionWeight` 0.5: takes count for and against), takes never become places. The old learning
  (`engine/learn.js`, learned sections) is no longer called (module, sections already learned and learn-eval kept).
  Measured with the shipped code (`deep/ship.mjs`, takes learned from one recording, followed on another; base / with):
  parts 1+2 → old memo 58.9 / 61.9, 2 → 1 71.6 / 73.0, 1 → 2 57.8 / 56.6, 1+2 → new 70.2 / 71.3, new → old 58.9 / 62.7,
  new → 1 71.6 / 72.4, new → 2 57.8 / 55.1, all three → old 58.9 / 63.3: mean +1.3, halves swapped 65.0 vs 64.9 (a tie);
  the other-day memo gains most; variants (no twins, share mapping at edges, neither) on part 2 within ±1.5 (noise).
  Synthetic suites unchanged (no takes); `tests/hindsight-eval.js` (takes from three A A B A sessions labeled 0 of 1562
  frames wrong; voicing/mistakes/no_pedal with the takes on time, 0 stray: without the twin and edge rules two had
  stray turns), `tests/learn-takes.cjs`. Work: following +2.5% per minute of takes on the concerto (+55% at 20 min);
  the look back costs two searches per 0.5 s of session (about 140 s for 20 min here), in small steps while idle,
  waiting while following, queued (`learnQueue`). **Diagnosis (solution 2, `deep/ownref3.mjs` DIAG):** the takes make a
  single search right much more often (old memo 50.6% → 61.5% of moments) but almost all of that lands on moments the
  follower already had right; where it is wrong the search is wrong too (W−: wrong while tracking well and the search
  agreeing, 19–23%), mostly in bars no take covers (the reading too rough there to label: 8% right). **Not shipped:**
  min-only fold (takes only lower costs: mean +1.0, part 2 −2.1 with the new memo's takes), replace/geometric mixing,
  bridging low-confidence gaps in takes (old +4.1, halves −0.9), self-training (hindsight with earlier takes folded in:
  more labels, more wrong ones: 20.2% vs 16.3%), page-aware labels (no page record in the memos to test with).
  sw.js cache v15 (`engine/hindsight.js` in the list). Scratchpad notes `deep/NOTES.md`.
- **1.0 (App Store launch, iPad 1.0 build 18, 2026-12-04):** the owner asked for general fixes to following (not
  per-piece ones), to test solutions 1–4 from the diagnosis (5, a trained model, saved for later), and their idea of
  weighing the page showing and the first bars of the next page more. Judged on both whole-session memos (`v10/`,
  scratchpad; 666 moments, both halves reported) plus the old Schumann memo (never tuned on) and all synthetic suites.
  **Shipped, solution 1: several guesses kept alive** (`engine/belief.js`, follower `belief`): a probability for every
  coarse place, updated every 0.5 s of playing from the same 2.5 s search the lookups use (`searchRecent`, one search
  per frame shared): moves forward at 0.3–3x the written pace, 0.2% may jump anywhere (60% after a pause, toward the
  page showing), multiplied by exp(−(cost/background)/0.1). The old lookups still decide (`beliefAssist`); the belief
  adds a move only when its place holds ≥ 0.5 of the belief and ≥ 4x the belief near where the follower is, is far
  (not the same played bar), the last seconds fit there ≥ 10% and `jumpMargin` better, the fit is good, the tracker is
  not tracking well (or stalled), the page anchor allows it and no copy on the page showing is within `pageAmbiguity`.
  Whole memos 58.7% → **64.9%** right (part 1 66.3 → 71.6, part 2 50.8 → 57.8); with simulated page flips 58.9 → 64.6;
  old memo 58.4 → 62.2; by time since a restart: 0–4 s 46 → 50%, 6–10 s 58 → 69%, 12–30 s 68 → 77%. Synthetic suites
  unchanged (24/24; 44/45 31/32 0 stray; 14/14; rondo 42/42, highlight 98%; score 34/34; learn 12/12); work per second
  of music about 27 ms (old 26). Letting the belief decide alone: 66.8% on the memos but identical copies hopped
  (run-throughs 11/24): not shipped. **The owner's page idea**: the page anchor already does a broader version (the page
  turned to, and the pages beside it, hold for 30 s); weighing this page and the next page's first 4 bars in the belief
  (`pageB`/`nextB` 0, 10, 100; next 30) or narrowing the anchor to them: 64.3–65.5% either way, no measurable effect
  (kept at 10, harmless). Flips don't help the first 4 s after a restart (47% with, 50% without): the first look is
  limited by how alike the music sounds, not by which page. **Not shipped:** solution 2, learning within a session
  (`v10/learn10.mjs`, 120 s sessions): with the usual guards it learns nothing (part 1) or one 7 s stretch; loosened
  guards learned more (+1.2 / +0.6 within the session) but the next session got worse (part 2 57.8 → 51.7%: a look-alike
  learned); solution 3, hide unsure guesses (`beliefHold` 0.3/0.5): right 65.5 → 63.2/63.8%, wrong 28.5 → 29.3/29.7%
  (hiding cost right places, not wrong ones); solution 4, doubtful bars counting less (`TRUST` 0.7/0.5): 62.8/60.2%.
  Speed (`tests/speed.cjs`, CPU 6x slower): listening keeps up, following busy 12% of the time, longest task 0.21 s
  (without the belief 11%, 0.16 s; 0.5.4.2 measured under 1%: the checks added since 0.7 cost the rest).
  sw.js cache v14 (`engine/belief.js` in the list: follower.js imports it). Version back to 1.0 (owner): the builds
  called 1.0 (16) and 1.0.0.1 (17) renumbered 0.8.0.2 and 0.8.0.3.
- **Solution 5 tried after 1.0 (2026-12-09), not shipped:** a small learned comparison trained on real pianos (MAESTRO
  v3, about 35 h read by HTTP range requests, augmented with filters, reverb, noise; the app's FeatureExtractor with
  `keepEnergy`): an audio encoder (5 frames of the 76 pitch energies → MLP 192/96 → 11-d unit vector) and a score encoder
  (per pitch: held, just struck, age, released, from the written notes → same size), trained contrastively (InfoNCE,
  OMR-like errors added to the notes); the vector replaced the chroma of score sections and of live frames, with a
  constant 12th part so costs keep the chroma's scale (`a` 0.5–0.7; without it the follower's fixed costs misfired:
  42.6%). Whole memos 64.9% → 67.7% at best (a 0.5; part 1 71.6 → 72.1, part 2 57.8 → 63.1), but the old Schumann memo
  (never tuned on) 62.2% → 58.4% (a 0.6: 61.6%); single frames are told apart worse than by chroma (right/background
  0.21 vs 0.15). Not clearly better, so not shipped. Score embeddings with a sparse first layer: 3.5 s for the whole
  concerto (section build 19 s). Tools and models only in the scratchpad (`sol5/`).
- **1.1 candidates tried (2026-12-09), neither shipped** (owner picked option 1 and option A; code kept on branch
  `claude/1.1-following`, not merged). **Old-memo baseline re-measured: the shipped 1.0 code scores 58.9%** (msnotes on
  a clean worktree of main), not the 62.2% noted under 1.0 (a mid-1.0 setting); judge against 58.9. **Option A, the
  trained model for searching only** (`engine/learned.js`: encoders with a constant 12th part, `flatten` carries `emb`
  when every section has it, `Searcher` searches by `f.emb` when every query frame has one; tracking keeps the chroma):
  whole memos / old memo at scale 0.5 68.3/55.3, 0.6 67.6/59.7, 0.65 65.8/58.1, 0.7 67.1/54.8 (base 64.9/58.9): the new
  memos gain at every scale, the old memo is erratic and worse on average. **Option 1, look back over the session with
  hindsight** (forward-backward of the belief over the whole session, `sol5/hind.mjs`): right place 69.7% vs 65.5%
  forward; even at ≥ 0.9 confidence about 1 in 5 confident places are wrong, mostly copies (exposition/recapitulation
  254 bars apart, the ending taken for bars 19–24). Fed into Learn from my playing (`sol5/learnh.mjs`, one 1500 s
  session, both directions): 0–5 candidates, nothing or one 6 s stretch learned, following unchanged; what blocks
  learning is uneven practice tempo (54 of ~70 stretches) and the look-alike guard, not the live path. Exact written
  copies in the reading: 46 of 545 bars (reading errors break the recapitulation's identity), so copy-aware learning
  wouldn't unlock it. Scratchpad notes `sol5/NOTES11.md`.
- **Deep dive (2026-12-09/10): what limits following** (owner asked for a breakdown and the best fixes; nothing shipped).
  Shipped follower on both whole memos: 65.0% right (69.9% against a best-path truth that keeps a passage on one copy),
  wrong 29.5%, unsure 5.6%. One 2.5 s search finds the right place 54% (median right/best-wrong cost 0.967: 3% apart);
  knowing the page 73%; hindsight over the whole session 69.7%: the rules are near their ceiling, the synthesized
  reference is the bottleneck. Wrong moments: 70% another passage fits better, 8% a written copy, 21% the rules (mostly
  flickers); 83% of wrong places > 8 bars away. By time since a restart: 0–4 s 48%, 4–8 s 56%, 8–15 s 63%, 15–30 s 68%,
  30–60 s 72%; restarts every 13 s (median), 47% go > 30 bars. Reading F1 0.65–0.75 (2/3 of moments) 58% vs ≥ 0.75 80%;
  67% of moments have a place whose notes match within 0.1. Not causes: one hand (0.9% of moments), speech (2.9%), slow
  tempo, mic processing (off in listen.js), page flips at restarts (65.2%), "keep my page" (anchor never expires, 65.3%).
  A 5 s search: 59.2% whole memos, 58.1% old memo (the follower already integrates over time). Features (one-search
  evidence): CRP 54.3–56.7%, smoothing 54.3%, log compression 51.9–54.9% (chroma 54.0). **The pianist's own playing as
  the reference** (stretches of the new memos labeled by hindsight, `sol5/hpath.json`, conf ≥ 0.9, no truth): one-search
  evidence on the old memo 59.4% → 72.2% (own costs scaled to the sheet music's median); the same stretches' Basic Pitch
  notes played by the app's synth: 60.2% alone, 68.4% with the sheet music, so the real sound matters most. In the
  follower (old memo base 58.9%): own stretches as separate sections 53.4–58.4%, one hybrid timeline (own bars where they
  exist) 58.4–58.9%: recorded bars pull the follower (covered bars 71.9 → 76.2%, the others 35 → 26%). **As a second
  opinion folded onto the sheet music's places** (`deep/eng/search.js` FOLD: each own coarse position maps to the same
  share of the same played bar, the lower of the two costs after median scaling; own positions never become places):
  old memo 60.3% (+1.4; truth labels 62.2%), part 2 → part 1 73.6% vs 71.6, part 1 → part 2 58.8% vs 57.8 (halves
  swapped 66.4% vs 64.9). Takes vouching only where the sheet music finds the place within V× its best (FOLDV): 1.4 old
  61.4 / halves 66.1; 1.2 old 64.4 / halves 64.7 (the old memo's +5.5 didn't hold); quantile mapping 56.7%. So about +1.5
  points, consistently, far below the evidence's +13: using the pianist's own playing well is the open problem.
  Scratchpad `deep/` (NOTES.md, deep.mjs, ownref.mjs, eng/).
- **0.8.0.3 (the owner's whole-session test, iPad 1.0 build 17, 2026-12-03; was called 1.0.0.1):** a whole practice session on the Henle Schumann in two
  Voice Memos (20 + 23 min, scratchpad `v10/`; never commit). Owner: much better than before, follows 60–70%, still gets
  lost (a missed turn when that's near a page's end), jumps elsewhere, highlights the wrong bar or something that isn't
  a bar; page 1's seven bars of rest after the opening didn't turn; the trill in bar 456 isn't heard. Replay
  (`v10/follow10.mjs`: the whole memo through the follower, judged every 2 s against Basic Pitch notes matched to the
  reading's bars, either of two near-equal places accepted): **57.8% right** (part 1 66.6%, part 2 48.6%; wrong 34%,
  mostly far places, not following 8%). Found and fixed: **no rest bar was ever found on the Henle** (`pianistStaves`
  only knew another edition's four-staff lines; this PDF's reading has stray misread parts besides Solo): now a single
  kept two-staff part whose earlier parts are all strays (< 2% of the notes, `keptOnTop`) takes the top pair of a
  four-staff line; and a line's first bar (clef, key) never counted as a rest: `staffInkInBoxes` skips 7 spaces for
  boxes that start a line (`start`). 37 rest bars on 10 pages, none wrong by eye (page 1: bars 5–11). **Page 30 boxed
  staff by staff** (the reading broke it into 8 lines for 4): `measuresFlat` returns null when the page's joined lines
  are fewer than the file's and all of one size, so the caller boxes by count. **Stuck** (part 2, 820–836 s: bar 344 for
  16 s while the pianist went back to 329; a held chord in the reading fit well enough for `trackingWell`, which blocks
  every jump): follower `stalled()` (moved < `stallShare` 0.2 of the time in the last `stallSeconds` 4 s of playing,
  `stallTrail`) lifts that block in `checkForJump`. New memos 57.8 → 58.7%, old memo 58.6 → 58.4% (2.5 s: +1.5 / −1.1;
  6 s: +0.2); synthetic suites unchanged. `LAYOUT_VERSION` 4 (pieces re-laid when opened). **Not fixed / measured:**
  Learn from my playing learned nothing from 20 min (part 1) and one 7 s stretch from part 2: practice tempo is uneven
  and most stretches fail the look-alike check; loosening steadiness/length changed nothing (the look-alike guard
  binds; not loosened). Modeling page flips at restarts: 56.9% (no help). The bar-456 trill isn't in either reading
  (with or without pencil removal: Audiveris misses it; neither reading has a trill there). What limits following is
  still how well the synthesized reading matches real playing (0.4–0.6 of the background): wrong places fit nearly as
  well as the right one.
- **0.8.0.2 (iPad 1.0 build 16, 2026-12-02; was called 1.0):** the owner chose this version for the upload: version back to
  1.0 and the earlier pre-launch numbers renumbered (1.0 → 0.6.1.1, 1.0.1 → 0.6.2, 1.1 → 0.7, 1.2 → 0.8, 1.2.0.1 →
  0.8.0.1). **Calibration removed** (owner's decision): Settings group, card, flow, `engine/fingerprint.js`,
  `tests/calibrate.cjs`, the exercise; `pt-calibration` cleared at start; a piece whose sheet music carries a `voiceTag`
  is made again with the standard sound when opened (relayout). Coherence check: README, store listing (new following
  features; description 3973/4000; privacy answers also cover the bar-number pictures), release checklist (build 16;
  if App Store Connect has a draft version numbered 1.0.1/1.1/1.2, renumber it 1.0), website (following bullets, bar-number
  pictures), privacy (December 2026: what's learned from playing, last place), support (hold a bar, Learn from my
  playing), offline note web-only, sw.js cache v12 (`engine/notes.js` must stay in its list: scorelesson.js imports it;
  leaving it out stopped the iPad app from starting in native-sim), native rebuilt. All suites pass (engine 24/24,
  practice 44/45 31/32 0 stray, sections 14/14, rondo 42/42, score-eval 34, learn-eval 12, units, run-tests, native-sim,
  im-here, phasec, score-follow, test16, test17, reader-app, barnumbers-app, loop-turn, long-text, a11y); screenshots
  regenerated and unchanged, originals kept; server version 8 and all site pages up.
- **0.8.0.1 (corrections, build 15; was called 1.2.0.1):** the owner asked for an automatic pedal-style choice and option 4 (faster
  learning) if it truly helps. Checking more carefully showed that **one half of the memo is not a reliable test**
  (281–434 moments: about ±7 points by chance): pedal-by-the-bar was +7.8 on the second half but 57.5% vs 58.6% on the
  whole memo; doubtful bars +6.7 → −5.2 whole; calibration learned on the second half and tested on the first 61.5% →
  52.3%, on the whole memo 54.0% / 47.4% vs 58.6%; translation learned on the second half, tested on the first 61.5% →
  58.5%. So: **translation off** (`TRANSLATE_ON` false in app.js), **pedal option removed** (no real effect to detect,
  so no automatic choice either; two unbiased measures, best-fit ratio and best/second-best, also disagreed), and
  **calibration hidden** (`CALIBRATION_SHOWN`, localStorage `pt-calibrate-test` = "1" shows it; tests set it) until a
  real scale recording on the owner's piano is tested: what was learned from busy concerto playing may differ from a
  clean scale. **Calibration exercise**: `samples/calibration.pdf` (`tools/make_calibration.py` → MusicXML + Verovio SVG,
  `tools/make_calibration_pdf.cjs`): chromatic scale E2–C6 at quarter = 60, then four chords with the pedal. **Owner's
  decision (2026-12-02): no calibration** (it would mislead the app on another piano or in another room): removed in 1.0
  (UI, flow, `engine/fingerprint.js`, its test and exercise), no intro step; don't bring it back unless the owner asks. Option 4 not built: learning never fired on the memo, so its effect can't be measured without
  two separate recordings of the same passages. **Rule from now on: judge by the whole memo, or by both halves swapped,
  never by one half.** Run-through mode (fumble test, memo unchanged at 30 s) and strict corrections stay.
- **0.8 (the owner's second big run, build 14; was called 1.2):** asked (iPad note speed 11.7x): following by notes with an automatic
  per-device choice, a piano fingerprint ("calibration"), sound translation, expecting the tempo in run-throughs only,
  trusting doubtful bars less, pedal as you pedal, and correcting misread notes from playing strictly (same deviation
  in several run-throughs on several days). Measured with `notes/msnotes.mjs` (scratchpad; memo multistart, 16 × 90 s,
  or the second half 270–480 s every 15 s when something is learned from the first half) and the synthetic suites
  (all unchanged at the end: 24/24, 44/45 31/32 0 stray, 14/14, rondo 42/42, score-eval, learn-eval). **Shipped:**
  **Calibrate to my piano** (Settings → Your piano, `#calibBtn`, `#calibCard`; `engine/fingerprint.js`): a minute of a
  slow chromatic scale and chords recorded at the microphone's rate; `hearFrames` (pitch.js, the model's 88-key output)
  says which keys sound, a FeatureExtractor with `keepEnergy` gives each frame's 76 pitch energies; `learnTemplates`
  (non-negative least squares, multiplicative updates, frames with ≤ 3 keys) → `voiceFrom(…, { shape: true })` (overtone
  shape per key, loudness left out; full learned loudness was worse, 49.1%) → `pt-calibration` (≥ 24 keys); synth.js
  `synthesize(…, voice)` uses it; sections carry `voiceTag`, and `relayout` remakes a piece's sheet music when the tag
  differs (keeping learned sections). Memo second half 52.7% → 55.2% (learned from the memo's first half with ≤ 3 keys;
  ≤ 2 keys: too little, 34.9%). `tests/calibrate.cjs` (a synthesized scale through the fake microphone: 40 keys).
  **Sound translation** (`engine/translate.js`): 12 × 12 table, live ≈ T × reference, ridge least squares (pull to the
  identity scaled to the data: a fixed 0.5 swamped it), sums kept per device in `pt-translate` (`addPairs`, older
  sessions × 0.9), learned after each session from confident score-section moments against the untranslated reference
  (`followRef`), applied to score sections at Follow start (`translated`); reset by a (new) calibration; with Learn
  from my playing. Memo second half 52.7% → 55.9%, with calibration **59.4%**; EOA run-through highlight 87% → 90%.
  **Run-throughs** (follower `steady`, `inRunThrough`, `runThrough` 30 s; 15 s cost practice 4 points on the memo):
  after 30 s of steady following with no stop/jump/flip, a jump needs 0.6× the cost and 3 checks; lost mid-run-through
  (`lostAt.runThrough`), for `runThroughHold` 8 s lookups prefer the place the pace points to and a far place needs a
  strong fit agreed for `runThroughAgree` 2 s, and `turnOnTempo` turns a page when the pace reaches it. Fumble test
  (`notes/fumble.mjs`: 3 s of random playing in 5 performances × 3 places): turns on time 38 → 41/45, stray 17 → 6.
  **Misread notes corrected** (`engine/autocorrect.js`, app `correctFromPlaying`, `scoreAsFollowed`): every note check
  (Check my notes, or a quiet one after a session ≥ 60 s on a device whose measured speed `pt-note-speed` ≥ 6) adds
  evidence `<key>|evidence`; a written note is corrected only when, in ≥ 3 passes on ≥ 2 days, it was always missing
  (taken out) or always the same other note (replaced), never played as written; kept in options `fixes`, sheet music
  re-added with `keepLearned`; evidence dropped when another file is added. `tests/autocorrect-eval.js` (6 misread
  pitches and 2 added notes undone, a mistakes performance never "corrected", nothing after one day), `tests/run2-unit.js`.
  Check my notes now uses `scoreAsFollowed` (bar repair, corrections) so its bars match the follower's.
  **Pedal option** (Sheet music options `#pedalInput`, options `pedal` → scoreSection `pedal: "bar"`): notes held to the
  bar's end. Memo second half 52.0% → 59.8%, but EOA practice 9/12 → 5/12 found: not automatic; choosing by the fit of
  confident moments picked "as written" for both pieces (biased toward the reference being followed), so manual.
  **Not shipped:** following by notes (`engine/notes.js`: `HeardNotes`, `writtenNotes`, `noteView`; scoreSection
  `withNotes`; tests: `NOTES=1` in engine-eval's featuresOf hears every recording by notes, 0.75 s late): memo 54.9% at
  best (onsets 0.3; floor 0.2/0.3, ring 0.25 worse) against sound 58.6%; practice suite 34/45 against 44/45; run-throughs
  24/24 either way; the delay isn't the cause (54.0% with none); the live listener was built and removed. So no
  automatic method choice is needed (sound everywhere). Doubtful bars counting less (`barTrust`, follower `trust`,
  search `trust`; 181 of 545 Henle bars by length): whole memo 58.6% → 53.4% (the second half's +6 was chance); EOA and
  synthetic unchanged; plumbing kept, off.
- **0.7 (the owner's big run, build 13; was called 1.1):** the owner asked to try note listening, six reading ideas, Learn from my playing
  (guards against the wrong place and mistakes "really really good"), a speech filter, an "I'm here" tap, rhythm,
  picking up where they left off; implement only what measures better. Measured on the Schumann memo by
  `multistart` (follow from 16 starting points, 90 s each, right bars ±2 against the note-transcription truth; one
  pass through the memo swings ±5 points by chance) plus all synthetic suites (unchanged: 24/24, 44/45 31/32 0 stray,
  14/14, rondo 42/42, score-eval all pass). **Shipped:**
  **Learn from my playing** (`engine/learn.js`, `learnFromSession` after Stop, Settings `setLearn` on by default,
  `#forgetLearnedBtn`): `candidates()` takes runs of the PracticeLog (refined path), whole bars only, cut at pauses
  (≥ 0.6 s), slow bars (1.4x neighbors), unsteady tempo (±60%), flagged frames (speech, metronome clicking), never the
  run's first/last bar, ≥ 4 bars and 6 s; the place is checked against the sheet music alone (whole-stretch search
  lands within a bar of the follower's place, fit ≤ 0.72 of the background, a rival outside the stretch's bars ≥ 1/0.8
  worse) and bar by bar with 2.5 s windows (look-alike bars, e.g. refrains/recapitulation, are cut out); candidates wait
  in `<key>|pending` (tagged with the score section's taughtAt) until a second take matches (`agree`: subsequence DTW
  cost ≤ 0.075 on the shared bars); `learnedSection` makes a taught-like section with `learned`, `bars`, `played`,
  `measure`, turns from the sheet music's pages a beat early (follower: `barTurns` gives them scoreLead and earliest);
  newer replaces older learned sections of mostly the same bars; ≤ 20 min learned, 10 min pending; not with one hand;
  dropped when the sheet music is re-added. `tests/learn-eval.js` (A A B A: 0 wrong bars, A's copies never learned, B
  learned, turns still on time with wrong notes). On the memo nothing passes yet (following isn't sure for long enough;
  one stretch refused for a look-alike place 0.51 vs 0.56): learning needs confident following first.
  **Speech filter** (features.js `speech()`): a piano's strongest peaks sit on the semitone grid (memo: 10 cents median),
  a voice's don't (25), and a voice's spectrum keeps changing: averaged over the last 0.5 s of sound (window restarts
  after 1 s of quiet), deviation > 20 cents and correlation with 40 ms before < 0.88, on after 8 frames, off after 25
  (the gaps between words; 8 left 2 talk jumps, 25 left 1 and scored best, 50.1%); the
  piano's own tuning is learned. `frame.speech`: the follower ignores such frames entirely (treating talk as silence
  cost 3 points through pause logic); teach/learn skip them. Memo: page changes while talking 3 → 1; talking that
  reaches the follower 47% → 23%; no false alarms on any synthetic performance.
  **Longer look** (`longerLook`, `longQuery` 10 s, `longRatio` 0.85): when several places fit the last 2.5 s alike
  (copies), the one fitting the last 10 s clearly better wins. Memo 46.0% → 47.9% (with the speech filter 47.4%).
  **I'm here**: press and hold a bar 0.5 s (`holdBar`, `barAt`): following → `follower.tellPlace(p)` (moveTo the bar's
  first frame, a learned copy preferred, anchor on that page as if turned to, `seen`); idle → starts Follow there.
  **Pick up where you left off**: `<key>|last` { played, page } saved at Stop (`noteLastPlace`), passed as `resume` when
  Follow starts on that page ±1: `choose()` uses it as `from` for copies. `tests/im-here.cjs`.
  **Pencil removal** on the server (clean.mjs `removePencil`, default on, `--no-pencil`): marks whose darkest pixel never
  reaches near-black (8-connected components under 230 with < 2% pixels under 40) are erased; thin printed slurs and
  accents go too. Henle 26/31 pages exact (25 before); memo following 47.4% → **57.8%**. Reader VERSION 8.
  **Bar repair** (`repairBars` in barnumbers.js; app: `printedCounts` from `pageBarNumbers` when the reader read the
  pianist's own PDF, kept in options): too few bars on a page → the longest bar ≥ 1.7x the page's median cut into
  pieces; too many → the shortest < 0.6x joined to its shorter neighbor on the line; pages that can't be made right are
  left. Test set (18 pages): 9 → 13 exact (with real Audiveris 5.9 output 9 → 11–12).
  **Note listening speed test** (Help → microphone check, `#noteSpeedBtn`) for the owner to report the iPad's number.
  **Not shipped (measured):** following by notes (Basic Pitch frames → chroma, reference straight from the written notes,
  floor 0.2): memo lookups 52% → 58% right, single pass 47% → 50%, but the model runs at 0.6x real time on a 4-core
  processor here (needs ~3x live); iPad graphics-chip speed unknown → the speed test. Mixing sound and notes: no
  better. Pedal filter: worse (see below). Audiveris "poor quality" (`-constant
  org.audiveris.omr.sheet.Profiles.defaultQuality=Poor`): 54.2% alone, 55.3% with pencil removal (pencil alone 57.8%).
  Combining two editions (Henle ∩ Peters notes by bar alignment): 47% → 31–37%. OpenScore: no Schumann concerto
  (songs and string quartets). homr (vision transformer OMR, pip, onnxruntime): bar counts 28/31 Henle pages (with every
  other line kept where it joins the solo and Klavier II into one part), memo 59.7% (59.5% on pencil-cleaned pages) ≈
  pencil-Audiveris 58.6%, but
  30–100 s a page on 4 busy cores (Audiveris ~20 s): over the 45 min job limit on the 2-vCPU server for 31 pages, no
  repeats/structure checked, extra Python stack. Scratchpad tools: `notes/noteeval.mjs`, `notes/multistart.mjs`,
  `notes/learneval.mjs`, `notes/speech.mjs`, `full/renum.mjs`, `homr/assemble.mjs`.
- **0.6.2 (the Schumann test, build 11; was called 1.0.1):** the owner read their Henle two-piano Schumann concerto (31 pages, scanned from
  a bound book: curved staff lines, pencil markings, four staves a line) from a cleaner copy (Edition Peters solo edition,
  21 pages, tutti printed in the piano staves, no bar numbers); memo of a practice session (files only in the scratchpad).
  Their points: the bar estimates in "Match the bars" were off (wanted the app to read the bar numbers), following jumped
  around, the highlight was wrong or missing or between lines (double bars?), a page with 3 bars of rest at its end didn't
  turn. Findings and fixes:
  **Bar boxes** (`engine/layout.js`): the scan's curve hid most staff lines from the row search (pages 1 and 13 found no
  bars, page 14 took each staff for a line of music). `straighten()` measures, in narrow strips, how far the lines move up
  or down from the strip beside (row profiles matched region by region), adds the shifts up from the middle and moves
  each column back; `findMeasures`/`findMeasuresByCount` work on the straightened page and `unstraighten` maps boxes back.
  Count mode now groups staves by the line joining a system at its left (`joinedStaves`, search window widened to
  +2.5 spaces, 88% ink) with `cleanGroups` dropping weak extra "staves" (pencil writing between staves) so systems are
  one size; else the old spacing rule. All 31 Henle pages: systems of 4 found (the cadenza 2). Count on Me / Encourage
  One Another: same or better (EOA page 6 now 12/12 on barlines; Count on Me page 6, half-width D.S./Coda systems, wrong
  before and after). `LAYOUT_VERSION` 3 (relayout reads the printed bar numbers first for pieces with page starts).
  **Printed bar numbers** (`engine/barnumbers.js`, `POST /v1/numbers`): `systemsOnPage` gives each system's place,
  staves, barline count (`bars`) and double bars; the app (`pageBarNumbers`, kept as `<key>|bars`) cuts out the corner
  above each system's start (`numberCorner`: −4 to +9 spaces, 5 spaces above, 3x, threshold 150, PNG) and the reader runs
  Tesseract (`--psm 6`, digits, `OMP_THREAD_LIMIT=1`, two at a time; the Dockerfile installs `tesseract-ocr`; pictures
  deleted at once; `DAILY_NUMBERS` 40; it runs without `TESSDATA_PREFIX`, i.e. with the Ubuntu package's own data: the
  4.1.0 data kept for Audiveris reads stray 1s into small numbers, "101" for 10, seen live; reader VERSION 6). `solveBarNumbers` picks one number per system by dynamic programming: OCR tokens
  (exact 0, a digit dropped or two tokens joined 0.8, last/first digits matching 1.2/1.4, read-but-different 3.2, unread
  1.4) and steps by the barline count (0.8 per bar off, believed only for 1–10 bars); states (bar counted from the start,
  printed offset) so numbering that starts again (movements, the sample's exercises) costs 2.5 (at an unnumbered line too).
  Henle: all 31 page starts right; Warm-ups 17, 33, 49 right; the blurry scan-test within 1. The Match card fills its
  boxes from it (`#barsReadNote`, boxes the pianist changed are kept; started already when the cleaner copy is sent);
  Sheet music options has **Read them from my pages** (`#barsReadBtn`). With printed numbers known, each page's boxes come
  from `findMeasures` with the printed bars per line and each measure goes into the box of its own (printed) number.
  **Edition drift** (`barMap`): the Peters reading has 511 bars numbered to 534 (Audiveris split some, dropped others: two
  page breaks and some systems missing) against 544 printed: 4 behind at letter G, 6 at H, 10 at the end, so page turns
  would come bars late. Typed/read page starts (printed) go through anchors (first bar, double bars both have within 4% of
  the even-spread guess, last bar; `MusicXML` double bars now `m.doubleBar` in score.js) to the reading's numbers; between
  anchors the difference is spread evenly (185→180, true 181; 205→199 and 458→449 exact). `barInfo` numbers (reports,
  Go to bar) are the printed ones then. Double bars at line ends are too faint at 1100 px to find reliably (4 of ~8 found).
  **Rest turns** (`restTurn` in app.js): `staffInkInBoxes` measures ink besides the staff lines per staff per box (rest
  bars ~0.3–0.7%, bars with notes 3%+); addScore marks `rests[measure]` when all the pianist's staves (ticked parts' staves
  for the same PDF; all staves when they match; the top pair of a 4-staff line for another edition) are under 1.5% (boxes
  over 6% of the page wide). Following, when the rest of the page is rests for the pianist and they've been quiet 0.6 s (or
  1.5 s with one bar of slack), the page turns ("rest" in the turn log); not in two-up or half-page view, not past a loop.
  Checked with the memo: Henle page 3, bars 29–41 played, then quiet: turned to page 4 at once.
  **Following**: a so-so match on the page showing (`weakRatio` 0.76 for score sections) is taken after 3 lookups in a row
  agree and move on with the playing (`weakOnPage`, `weakVotes`): the Peters reading fits real playing at only 0.45–0.7 of
  the background, so nothing passed as good and the follower could search 17 s on the right page; synthetic suites
  unchanged (24/24, 44/45 31/32 0 stray, 14/14, rondo 42/42, score-eval all pass). Not fixed: the recapitulation repeats
  the exposition note for note (bars 22–41 = 271–290) and the reading is rough, so after a restart without flipping the
  page it can pick the other copy; talking makes it jump (the memo has speech). Audiveris on the Henle pages themselves
  (2 pages tried): 15 bars for 12, parts garbled; the cleaner copy is the right route for that scan.
  Also: the setlist chip shows " · 2/5" again (phasec), `layoutOnPage` gives each box's bar number and rest flag. Tests:
  `tests/barnumbers-unit.js`, `tests/barnumbers-app.cjs` (Warm-ups read in the browser through a local reader, Read
  them from my pages), reader-app (the card fills from the scan's numbers, within 2 bars), reader-server (numbers).
  Privacy, support and open-source pages and the About line mention the corner pictures. Version 0.6.2 (then called 1.0.1), iPad build 11.
  **Reading disclaimer** (owner, before the App Store upload): a quiet `.caveat` box (info icon, `--well` background)
  "Reading isn't perfect yet … We're working on making it better" in the Read the music card and in the Piece panel
  (`#readCaveat`) for sheet music the reader made (`readByApp` on the section, kept when the same file is added again),
  plus a line in Help → When the music can't be read.
- **0.6.1.1, build 10 (long names; was called 1.0):** the owner's long piece title ("Ethan Piano Concerto-Konzert I") with "Reading the
  cleaner copy: page 1 of 21…" ran into Rename/Remove in the library (the actions were pulled up with a negative
  margin). Library cards now keep room for the actions under the words (`.lib-open` padding-bottom, actions absolute
  at the bottom), names and statuses are clamped to three lines (full text in `title`), Rename hides while "Tap again
  to remove" asks; the setlist chip keeps its count ("2/5") while the name gives way; setlist rows wrap; bookmarks
  wrap; replay/hear titles ellipsize; names without spaces wrap anywhere (eyebrows, titles, lesson info, toasts); on
  narrow screens the menus sit under the top bar across the screen (`--rail-bottom`, set from the rail's size).
  `tests/long-text.cjs` opens 25 screens with very long names and messages at iPad portrait, landscape, iPad mini and
  phone sizes and fails on text overlapping text or buttons, cut off without an ellipsis, spilling out of its box or
  off the screen. iPad build 10.
- **0.6.1.1 (planned launch, 2026-11-29; was called 1.0):** the owner tested 0.6.1 and meant to submit it (builds were
  uploaded to App Store Connect, none released; the launch is the 1.0 above). Build 9. Checked live first: reader version 4,
  Count on Me read through api.atlas619.com in 192 s (6 pages, the Audiveris patch works), site and support guide up.
  Coherence pass: README (version, reading/cleaner copy, no Mac helper, privacy and server links), store description
  (cleaner copy line; 3895 characters), release checklist (account and 1.0 done, 10 screenshots, after approval swap
  the website's "Coming soon to the App Store" for the App Store link). A daily scheduled task ("ScoreAtlas daily maintenance", 09:47 UTC,
  a fresh session each day) checks feedback (App Store reviews via the iTunes lookup/RSS for `com.atlas619.scoreatlas.app`,
  GitHub issues via REST `repos/GodIsGood-code/ScoreAtlas/...`, the owner's Gmail if the task has the connector, a web
  search), does a health checkup (`/v1/health`, a live Warm-ups reading, site and web app pages, Pages deploys, the
  quick tests) and the Audiveris check (tests a new release against the pinned one and switches `AUDIVERIS_TAG` only
  when it reads at least as well). Feedback is reported with a game plan, never fixed without the owner's approval.
  Each run reads `maintenance-log.md` first (decisions that carry over, e.g. Audiveris tags already tested: never test
  those again) and ends by adding a few dated lines to it and pushing (public repo: nothing personal).
- **0.6.1:** owner: Audiveris couldn't read their Schumann PDF; they want to send a cleaner PDF instead, see why a
  reading failed, a troubleshooting page, and the best possible UI. **Failure reasons**: the reader keeps the log
  lines that explain a failure (`j.signs`: too low interline, no regularly spaced / significant black lines, flagged as
  invalid, raw line clusters: 0, Error in performing; page from "[name#N]", page 1 for a one-page PDF) and
  `failureReason` → `{ code: no-staves|low-res|page-error|timeout|unknown, pages }` in `GET /v1/jobs/:id` (`reason`);
  checked on real Audiveris failures (a tiny scan: no-staves; a page of words: low-res; the old Count on Me crash:
  page-error). Reader VERSION 4. App: `failureText` (reader.js) in plain words; the failure box offers **Try a cleaner
  copy**, **What can I do?** (`openHelpAt("readHelp")`: Help → "When the music can't be read", each reason with what
  helps; same on the support page) and Dismiss; the button says Try again. **Cleaner copy** (`#cleanBtn` link under
  the button for pieces without sheet music, `#readClean` on failure, `#cleanAgain` in Sheet music options; hidden
  `#cleanInput`): `readCleanerCopy` counts its pages with PDF.js and sends it with `other: { name, pages }`
  (`Reader.start(key, name, bytes, other)`, kept on the job and in `<key>|read`); progress says "Reading the cleaner
  copy". Same page count → added as it is; otherwise `openBarsAsk`: the "Match the bars to your pages" card shows the
  top-left corner of each of the pianist's pages (`drawCorner`) with the first bar, guessed by sharing the bars out
  evenly; Follow with these → `addScore(..., { pageStarts })`; Later → `pendingMatch` and the `#matchStatus` box
  ("Match the bars"). (Counting barlines on the pianist's pages to guess better was tried and dropped: stems in choir
  scores counted as barlines, pages off by up to 55.) **UI pass**: Piece panel status chip (`#readyChip`: Ready to
  follow / Not ready yet), the note under the buttons depends on readiness (`#turnNote`), "Or" row for the other ways
  (Add a sheet music file, Teach), library cards wider (280 px) with Rename/Remove side by side. Tests: reader-app
  (stand-in fails "on page 2", the guide opens, a same-pages cleaner copy, a 4-page copy for a 3-page piece matched
  with 6, 11); the stand-in reader in tests now waits for the old one to exit (a leftover held the port).
  Version 0.6.1, iPad build 8.
- **0.6.0.3:** the owner's 0.6.0.2 test (Encourage One Another read by the server and followed well on a run-through;
  Count on Me not read; memo of the run-through, files kept only in the scratchpad). **Count on Me**: Audiveris 5.9.0
  crashed in `MetronomeInter.create` (IndexOutOfBounds: a tempo marking whose "=" is in the line's first word makes
  it look at word −1), the sheet failed and the book wasn't exported at all; still in Audiveris master. The server's
  Dockerfile now patches it (perl, with a grep check; open-source page says so); read here it gives 70 bars on 6
  pages. Reader VERSION 3. **Start flicker** (reproduced from the memo: page 3 at 13.7 s, back at 14.2 s): the first
  lookup may leave the start page when strong and ≤ 0.6× the best there; until the music has been heard on the anchor
  page (`anchor.seen`) that now also needs two lookups ≥ 0.4 s apart agreeing (`anchorVote` in `leavesAnchor`); memo
  replays from several start points: no flicker; engine 24/24, practice 44/45 31/32 0 stray, sections 14/14
  unchanged. **Bar boxes** (`engine/layout.js`): `extent` was the first 20-px dark run per line in a ±1-row band, so
  hole punches in the margin became the staff start (a "bar" over the margin and two bars merged) and a slightly
  tilted scan's lines left the band (last bar cut short); now a column is staff when ≥ 3 of 5 lines are inked within
  ±0.3 space and the spaces aren't all solid (solid columns = blob/thick barline, neutral), the staff is the longest
  run with gaps ≤ 2 spaces, and a system's edges are the median of its staves'. Systems: `bySystemLine` groups
  staves joined by an inked column near their left ends (choir staves with lyrics have gaps as big as between
  systems; Count on Me's page 4 was grouped wrongly by spacing), used when it gives exactly the wanted count (only
  weak lone staves may be dropped), else the old spacing rule. `LAYOUT_VERSION` 2 on score sections: `relayout` re-adds
  the sheet music of pieces with older boxes when opened. **Loops**: an automatic turn to a page past the loop's last
  bar's page is held (`onTurn` sets `follower.page` back), half-page turns too; `loopCatchUp` turns once the pianist
  is heard past the loop. `tests/loop-turn.cjs`. iPad build 7.
- **0.6.0.2:** owner (first time on the iPad app): tapping Read the music for me several times queued the piece
  several times. Cause: the reading was only counted once the upload (a few seconds) had finished, so the button
  stayed tappable and each tap (with "always read" on) POSTed again. Fixes: `Reader.start` counts the job at once
  (`state: "sending"`, no id; a second start for the key returns it), the constructor keeps one job per piece (the
  newest; the others DELETEd on the server) and marks an interrupted "sending" as failed; **the button is the
  progress** (`#readBtn` with `.read-fill` scaled by `--p` from `readingShare`, `#readLabel` "Sending the PDF…" /
  "Waiting to be read" / "page 3 of 8" / "Almost ready", disabled while busy or while the card is open
  (`readAsking`); `#readStop` Cancel beside it; on failure the button says Try again and `#readStatus` shows the
  error with Dismiss; `#readRetry` gone); the server reuses a queued/reading job for the same PDF (sha256) from the
  same sender. Tests: reader-server (twin), reader-app (ten taps, one reading). iPad build 6.
- **0.6.0.1:** the owner asked for the most aesthetic website possible, a logo with an atlas, and complicated classical
  music in the hero instead of the Warm-ups. **Logo** (`icons/logo.svg`): an eighth note whose head is a brass globe
  (meridians, parallels, a faint orbit) on deep ink; `tools/make_icons.cjs` (Chromium) renders every icon from it
  (App Store 1024 RGB, AppIcon, launch screen, web icons, site favicon); `tools/make_icons.py` removed. **Hero music**:
  Chopin's Étude Op. 10 No. 12 in the Mutopia Project edition by Roland Goretzki (public domain; mutopiaproject.org
  ChopinFF/O10/op-10-12-wfi), read by Audiveris here (all 84 bars), played to the fake microphone by
  `tools/synth_wav.mjs` (the app's synth), shot by `make_screenshots.cjs hero` (`HERO_DIR` with etude.pdf, etude.mxl,
  play.wav; files hand-delivered inside the page because Playwright's setInputFiles drops accented names; the app
  itself handles them). **Website** redesigned (`site/index.html`, `site/site.css`): ink hero with a faint atlas
  (meridians) and brass glow, Fraunces 400/600 with italics (added to `site/fonts/`), gold gradient italic accents,
  the Étude on a tilting iPad that settles flat on scroll and overlaps the paper section, promises strip, roman-numeral
  steps, alternating features in iPad frames, an ink quote band with staff lines, privacy cards, closing call, ink
  footer with the image credit; scroll reveals (IntersectionObserver, off with reduced motion), paper grain; document
  pages restyled (`tools/make_site_pages.py`). The server picks the site up from GitHub by itself. App Store
  screenshots: 10 (the two Étude shots first). iPad build 5.
- **0.6 live (server up 2026-11-29):** Hetzner **CX23** (2 vCPU, 4 GB, Helsinki, about $7/month: US locations cost
  several times more and CX33 was unavailable), so the setup chose 1 reading at a time (`-Xmx2500m`); the owner can
  Rescale to CX33/CPX32 later and then set `WORKERS=2` and `JAVA_OPTS=-Xmx3g …` in `/opt/scoreatlas/server/.env`.
  Domain at Cloudflare (DNS only), IP 2.29.212.135. Checked from here: site, www redirect, api health, a real reading
  (Warm-ups, 4 pages in 56 s) and `tests/reader-app.cjs` with `READER=https://api.atlas619.com` all pass. The app's
  Privacy/Support buttons (Settings → About) now point at atlas619.com, plus Terms.
- **0.6 (built before the server was up):** the owner and their dad decided the biggest UI problem was having
  to find a MusicXML file for every piece; solution: run Audiveris on a rented server, with a website, **atlas619.com**
  (owner rents the server: Hetzner suggested, Ubuntu 24.04, 4 vCPU / 8 GB; owner buys the domain; app ID now
  `com.atlas619.scoreatlas`; all before the App Store launch). **Server** (`server/`, owner steps in
  `server/README.md`): `reader.mjs` (Node, no dependencies; API and limits in the README; files deleted once read /
  fetched / after `KEEP_MIN`), `Dockerfile` (Audiveris 5.9.0 built from its tag with jai-core commented out, Java 25,
  Tesseract eng+ita data from raw.githubusercontent.com (github.com/…/raw/ is refused through this container's proxy),
  node copied from node:22-bookworm-slim, non-root user), `Caddyfile` (atlas619.com serves `site/`, www redirects,
  api. proxies the reader, certificates automatic), `compose.yaml` (no capabilities, no-new-privileges, 7 GB limit),
  `setup.sh` (curl | bash on a fresh Ubuntu: Docker, ufw 22/80/443, 4 GB swap, unattended upgrades, clone to
  /opt/scoreatlas, `.env` DOMAIN, cron every 15 min → `update.sh`: hard reset to origin/main, rebuild only when
  `server/` changed; so pushing to main deploys). Measured: 4 clean pages 43 s, a 3-page phone scan 47 s; the
  Warm-ups sample came back as 55 of its 64 bars (Audiveris's accuracy). **App** (`reader.js`: `Reader` keeps jobs in
  localStorage `pt-reading`, polls every 3 s (15 s when offline), fetches the files, DELETEs the job, `onReady`; the
  server URL is `READER_URL`, overridable by localStorage `pt-reader-url`; a random `pt-device` id for the daily
  limit): `addFiles` offers to read PDFs that came without sheet music (`offerReading`: the `#readAsk` card, "Always
  read" → `pt-read-always`; skipped under `navigator.webdriver` unless `pt-test-read`), Piece panel `#readBtn` "Read
  the music for me" and `#readStatus` (progress, Try again, Cancel/Dismiss), library cards show `.lib-reading`
  (`LibraryUI` option `reading(key)`); the result is kept as `<key>|read` and added by `applyRead` when that piece is
  open and idle (now, or when it's next opened: `openPdf` calls it); several movements → the first is added (toast).
  `reader` is created at the top of app.js (screens can update before the rest of the module runs). **Website**
  (`site/`: index, privacy, support, terms, open-source (the Audiveris AGPL notice and source links), 404; `site.css`,
  fonts, screenshots resized; the document pages and the app's own privacy.html/support.html are written by
  `tools/make_site_pages.py`). Help, tour, store texts (privacy label: User Content, not linked, App Functionality;
  reviewer notes), checklists updated; the Mac helper is no longer mentioned. Version 0.6, iPad build 4. **Testing
  Docker here**: start `dockerd` by hand; Docker Hub rate-limits this container, so pull from
  `mirror.gcr.io/library/…` and retag; builds can't reach the internet directly: build a scratch copy of the Dockerfile
  with `--network host`, proxy build args, the proxy CA (`/root/.ccr/ca-bundle.crt`) and the host Java truststore
  (`/etc/ssl/certs/java/cacerts`) via JAVA_TOOL_OPTIONS, and apt pointed at https://mirrors.edge.kernel.org. (The links were switched once the server was live; see above.)
- **0.5.4.2:** the owner's launch polish list (free for the foreseeable future; no competitor comparison wanted).
  Top-bar version tag and "What's new" removed; a **Beta** pill on Check my notes (`.beta`); **open-source licenses**
  in Settings → About (`details.licenses`; Capacitor line `app-only`). **Accessibility**: `tests/a11y.cjs` (axe-core
  4.10.3 from `npm pack`, path in `AXE`) on ten screens in light and dark, all pass: the library card is now a
  `div.lib-piece[data-piece=NAME]` holding a `button.lib-open` (picture and name) beside Rename/Remove (tests select
  `.lib-piece[data-piece="…"]`), the color wheels' label moved to the inputs and their chosen state is `data-on`.
  **Speed** (`tests/speed.cjs`, Chromium CPU throttled 1/4/6x): listening keeps up at 6x (1.00), page turns 75–140 ms,
  following busy under 1% of the time, first launch with the sample ready 2.6/8.4/12.7 s, Hear the music starts in
  1–5 s, adding PDF+sheet music 1.2–6.2 s; nothing needed fixing. **Bug found by the screenshots**: the sample's
  MusicXML had no `<print new-system>`, so all of a page's bars were boxed as one line (wrong highlight, loops,
  tints): `make_sample_xml.py` now adds line breaks from Verovio's SVG systems, addScore finds the lines from the
  picture (`findMeasuresByCount`) when a file never starts a new system, and `fixSample()` re-adds the corrected
  sheet music when an old copy of the sample is opened. **Store**: `release/app-store.md` final for 1.0 (description
  3504 characters), `release/screenshots/` (8, 2064×2752 and one 2752×2064, made by `tools/make_screenshots.cjs`
  from the sample only), checklist updated; privacy page mentions kept takes. iPad app CFBundleVersion 3.
- **0.5.4.1:** owner: in Move mode the Pencil drew and markings wouldn't move. Cause: GitHub Pages serves files with
  `max-age=600`, so right after a publish the browser can mix new files (index.html/app.js with the Move tool) with an
  old cached marks.js (no "move": unknown tools draw like the pen); reproduced by serving 0.5.3's marks.js with the
  new app. Fixes: sw.js fetches the app's own files with `cache: "no-cache"` (revalidate; cache `page-turner-v5`);
  marks.js exports `MARKS_BUILD` (2), read through a namespace import in app.js (a missing named import would stop the
  app), and a mismatch clears the kept caches and reloads once (`pt-reloaded` in sessionStorage). Bump `MARKS_BUILD`
  (and app.js's check) when app.js starts relying on something new in marks.js. iPad app: CURRENT_PROJECT_VERSION 2.
- **0.5.4:** the owner's tweak request: move markings after placing them, and pinch while marking (they zoom in to
  write small). **Move** tool in Mark (`data-tool="move"`, first in the row): `hitAt` finds the topmost marking within
  16 px (`bounds` for text/stamps/notes, points for strokes), dragging shifts it (`shift`) with a dashed brass outline
  (`drawWith(page, null, picked)`), undo entry `{ moved, from }`; on an empty spot it lets the stand handle the touch
  (one-finger pan when zoomed; a tap never turns the page while Mark is on). **Pinch in Mark mode**: the stand's
  capture handler counts only non-Pencil pointers; a second finger starts a pinch with any tool and
  `marks.cancelActive()` drops the stroke/tap/drag the first finger began (erasing so far stays undoable); marks are
  disabled while `pinch`. Stamps, finger numbers and text are placed on pointerup (a tap: under 14 px of movement), not
  pointerdown. test17.cjs covers it (pinch draws nothing, a stamp dragged 120×60 px, Undo, no page turns).
- **0.5.3:** the owner's picks from Claude's clutter review. **Practice → History**: the report panel (`#report`) became
  "Practice history" with tabs (`#historyTabs`, `historyTab`, `setHistoryTab`, `openHistory`): Last session (the
  report; heat tints and note badges show only on this tab), Kept takes (`showTakes` renders into `#takesBody`) and
  Journal (`showJournal`); Stop opens it on Last session; the journal and takes panels and the menu's report /
  listen back / takes / journal items are gone (Listen back sits in the panel's head). **Microphone check** moved from
  the Piece panel to Help → "Check the microphone and the pedal" (`#micCheck`; drawn only while open; a microphone
  problem opens it, with app-specific wording in the iPad app). **Stamps**: the owner wanted more, not fewer: 41
  (`STAMPS`: ppp…fff, fp, sf, sfz, rf, hairpins, cresc./dim./rit./accel./a tempo/una corda/tre corde in italic words,
  accent, marcato, staccato, tenuto, fermata, tr, mordent, turn, arpeggio, 8va/8vb, breath, caesura, Ped., release,
  segno, coda, circle, check, glasses); the stamp row scrolls sideways inside the toolbar (`.markbar` no longer
  wraps: in a wrapping column flex each line grew to its content). **Sample with sheet music**:
  `samples/warm-ups.musicxml` (`tools/make_sample_xml.py` joins make_sample.py's four pages with `<print new-page>`,
  parts named Piano right/left hand); on first launch `addSample` puts the sample in the library and adds its sheet
  music (`pt-sample-added`; skipped under `navigator.webdriver` unless `pt-test-sample` is set; native-sim checks it);
  followed from `warmups_play.wav`, each page turns about 1.3 s ahead. Reviewer notes updated.
- **Test 17:** the two features the owner picked from Claude's short list, and **App Store packaging** (owner has
  Xcode). **Pinch to zoom** (`zoom` { z, x, y, res } in app.js): two pointers on the stand zoom around their midpoint
  (`zoomTo`, CSS transform on `.sheet`, 1–4x), one pointer pans while zoomed (taps still turn pages; a drag isn't a
  swipe), clamped so the music covers the screen (`clampZoom`), Ctrl+wheel on a computer; 300 ms after the fingers
  stop the pages are drawn again at 1.5/2/3/4x resolution (`zoom.res` in `layoutKey` and the render scale); a turn
  keeps the zoom and shows the new page from its top; "Whole page" chip (`#zoomChip`); not in Mark mode or locked;
  a new piece starts unzoomed. **Kept takes**: Keep this take (report, or the replay bar's `#rpKeep`) saves the last
  session as `<key>|take|<id>` { name, date, rate, duration, startTime, samples: Int16 16 kHz (about 2 MB a minute),
  track: bar every 0.1 s (`barTrack`), turns, firstPage, hand } with an index `<key>|takes`; Practice → Kept takes
  (`showTakes`): play (replay now takes any recording: `startReplay(at, R)`, `replay.R`, `R.track` for the
  highlight, `#rpTitle`), rename, share as WAV, delete; removed with the piece, moved by Edit pages, in backups.
  **Fonts** built in (`vendor/fonts/`, Fontsource woff2, OFL) instead of Google Fonts; privacy page updated.
  **iPad app** (`native/`, Capacitor 8.6.0, Swift Package Manager): `npm run build` = `copy-web.mjs` (sw.js's file
  list + licenses → `www/`) + `npx cap sync ios`; `ios/App/App/public/`, `capacitor.config.json` and `config.xml` are
  committed so the owner's Mac needs only Xcode (Capacitor itself comes from GitHub through SPM). App ID
  `io.github.godisgoodcode.scoreatlas` (owner may change it), iPad only (`TARGETED_DEVICE_FAMILY = 2`), iOS 15+.
  `SceneDelegate.swift`: `ScoreAtlasViewController` (a `CAPBridgeViewController`) with a `scoreAtlas` message handler
  ({ ready } → hands over waiting files; { keepAwake } → `isIdleTimerDisabled`); files opened with ScoreAtlas (cold
  start or later) are copied to tmp/Opened and passed to `window.scoreAtlasOpen(fileURL, name)`, which fetches them
  through `Capacitor.convertFileSrc` and calls `addFiles`. Info.plist: microphone text, PDF / MusicXML / .scoreatlas
  document types (imported UTIs com.recordare.musicxml[.compressed], exported io.github.godisgoodcode.scoreatlas.bundle),
  `LSSupportsOpeningDocumentsInPlace` false, `ITSAppUsesNonExemptEncryption` false, arm64. Web side: `NATIVE`,
  `native(msg)`, `.native` on `<html>` (`.web-only` / `.app-only` help lines), links to privacy/support/the Mac
  helper are absolute (they open in Safari). Icon and launch screen drawn by `tools/make_icons.cjs` from `icons/logo.svg` (since 0.6.0.1: a note whose head is a globe).
  `native/README.md`: the owner's steps (GitHub Desktop, open App.xcodeproj, Team, Run; Developer Mode; archive and
  upload) and how to update. Not built here (no Xcode in the container): the Swift was checked against Capacitor 8's
  sources; the owner's first run is the real test.
- **Test 16:** the owner's Test 15 feedback (liked everything; following tracked well on run-throughs and better in
  practice, but still went to the wrong place at times while they played something on the page; asked for a pen-size
  slider, a color wheel, typed metronome tempo and more beat types; couldn't verify Check my notes, so Claude was to
  verify it from their recording) plus features 1–6 and 8 of the suggestions, the easier sheet-music import, a Mac
  helper, and a UI remap ("the absolute best possible"). **UI:** top bar Library · page · Mark · **Practice** (menu:
  Hands Both/Left/Right, Loop a passage, Trouble spots, Hear the music, Metronome; Last session's report, Listen back,
  Practice journal) · View (display, lock, Settings/Help) · Follow · Piece (page turning, **Pages → Edit pages**,
  Share, microphone). Under 1060 px the tools' labels sit under their icons (`.btn.tool` column). A brass dot on
  Practice while a loop, one hand or the music is on. **Mark toolbar**: tools row (Pen, Highlight, Text, Stamps, 1–5,
  Eraser; Undo, Clear page, Done) and an options row (3 inks + `<input type=color>` wheel; highlighter colors + wheel;
  fingers; stamps drawn on canvases; size slider 0.3–3), kept in `pt-pen`. Stamps (`STAMPS`, `drawStamp`: pp…ff, sfz,
  hairpins, accent, staccato, tenuto, fermata, breath, caesura, Ped., release, circle, check, glasses) as
  `{ t: "stamp", k, x, y, c, z }`; text notes `{ t: "note", s, ... }` typed in `#noteInput`. **Metronome card**: typed
  tempo (`#metroTempo`), slider 20–300, tap tempo, beats 1–12 over 2/4/8 (compound x/8 grouped in threes), 1–4 clicks
  a beat, tempo name, beat dots, draggable; `pt-metro`; the ladder compares in the metronome's own beats.
  **Hands** (`keepHand` in score.js; notes now carry `staff`): one-hand reference built by `handLesson` (cached per
  piece and hand), used by Follow, Hear the music and Check my notes; session summaries keep `hand`. **Hear the music**
  (`startHear`): the score (one hand if chosen) synthesized from the first bar on the page showing, up to 4 minutes,
  speed 40–150% (re-synthesized from the playing bar), highlight and pages follow; mode `hear`. **Trouble spots**
  (`engine/trouble.js`): bars scored from the last 8 sessions (hesitations, Check my notes results kept as
  `notes.byMeasure`, bars under 0.75x the tempo around), passages of up to 4 bars; tapping one sets the loop, opens the
  metronome at 70% of the pianist's tempo there with the ladder up to it, and moves to the next spot at the goal.
  **Mistake history**: Check my notes results saved in the session summary (`keepNoteCheck`); the journal's "Notes over
  time" (`noteHistory`: per-100 rate chart, bars still tripping, bars fixed). **Not in my music** (report) adds notes to
  `<key>|ignore`, skipped by `checkNotes`. **Edit pages** (`pages.js`, pdf-lib 1.17.1 in `vendor/pdf-lib/`): thumbnails,
  move, turn, take out (blank pages found by ink), add pages from PDFs; Save replaces the piece (new key: markings
  remapped with rotation by `remapMarks`, bookmarks, practice history, setlists moved, old piece removed, sheet music
  re-added with its options; taught sections dropped), or Save as a copy. **Add music** (Library; `importer.js`
  `pairFiles`): several files at once; PDFs paired with .mxl by name (`baseName` drops `.mvt1`, `(1)`, punctuation),
  sheet music for a kept piece of that name, a lone PDF + lone .mxl together, `.scoreatlas` bundles restored.
  **Share a setlist**: `makeBackup({ keys, setlist })` (those pieces' PDFs, lessons, markings; no practice or
  settings), opened with Add music. **Mac helper** (`mac/`): `Install ScoreAtlas Reader.command` finds Audiveris,
  writes `~/Library/Application Support/ScoreAtlas Reader/read.sh` (Audiveris `-batch -export`, copies the PDF and its
  .mxl into iCloud Drive/ScoreAtlas, notifications, log in ~/Library/Logs) and compiles a droplet app on the Desktop
  with `osacompile`; `mac/ScoreAtlas-Reader.zip` keeps the executable bit; tested here with stand-in Mac tools.
  **Following** (their recording, 6.8 min of practice): the reference built from sheet music had no quiet before
  bar 1 while the live query began with quiet, so starting at bar 1 matched badly and Follow jumped to identical bars
  25–27 on page 3: `search()` now drops quiet before the playing (when 0.8 s+ of it remains); the page on screen when
  Follow starts holds like a flipped page (`anchor` from the constructor's `page`; the clock runs only while
  playing), and the periodic check goes back to the anchor's copy when it fits within `pageAmbiguity` of where the
  follower is (on rec3 with flips 93% → 95%, rec4 95%; synthetic suites unchanged); once the music has been heard
  on the anchor's page (`seen`), a jump elsewhere drops the anchor (the pianist moved on; teach-follow's restart). **Check my notes verified** on
  that recording: an independent onset-energy check from the audio (FFT at the written pitch's harmonics) shows
  flagged-missed notes have little new energy (median 0.6 versus 2.3 for notes judged played; about 88% look truly
  absent); the false flags came from wrong bar times (follower on another copy, squeezed bars): runs of playing with
  over 40% of notes not found are now left out (`runUnsure`): 204 → 127 missed of 1249; 13 notes flagged every time
  (likely OMR additions or notes the owner leaves out) → Not in my music. Release checklist updated
  (`release/README.md`), store description (3278 characters) and support page mention the new features and the helper.
- **Test 15:** the owner's Test 13/14 feedback ("really like all the features", UI good; followed well on
  run-throughs but had trouble finding them in practice: even after flipping to the page, it skipped to a section that
  was only similar), plus **wrong-note detection** (roadmap step 14). US spelling everywhere ("Practice", the owner
  lives in the U.S.). **Pen sizes** in Mark (thin, medium, thick: `marks.size` scales pen, highlighter and fingering
  numbers). **Page anchor** (follower): the page the pianist turned to holds for 30 s (`anchorTime`, renewed while
  they play on over natural turns); a lookup or the periodic check may leave it only with a strong match at most 0.6x
  the cost of the best place on that page or the pages beside it (`anchorRatio`, `anchorBest`, `leavesAnchor`;
  otherwise a lookup takes the anchor's best place if it is good, or waits); score sections' `alikeMargin` 0.03. On
  their recording with flips simulated at each restart: right page 86% → 93% (without flips 76% → 83%); synthetic
  suites unchanged. **Check my notes** (practice report, with sheet music): `pitch.js` runs Spotify's Basic Pitch
  (`vendor/basic-pitch/`, Apache-2.0, patched to free its tensors) on TensorFlow.js 3.21.0 (`vendor/tfjs/`, WebGL,
  else CPU), loaded on first use, over the session's recording (the stretches played with sheet music, the last 12
  minutes) in 30 s pieces; `engine/notecheck.js` compares the notes heard with the written ones timed from the
  report's bar entry times (see Code). Results in the report (worst bars, "missed E5 · played F5 for E5") and red
  badges on those bars while it's open; `pageTurner.notecheck`. `tools/basic_pitch_node.mjs` runs the same model in
  Node; `tests/notecheck-eval.js` scores it on the synthetic `mistakes` performance.
- **Test 14:** features the owner picked (1, 3–7 of the suggestions): **backup and restore** (`share.js`:
  `makeBackup` zips both IndexedDB stores (typed arrays as binary entries) plus settings into a `.scoreatlas` file;
  `restoreBackup` puts them back, merging setlists; Settings → Backup), **practice journal** (`journal.js`: minutes a
  day for two weeks, bars getting faster, still-tricky bars, recent sessions; Piece → Practice journal), **metronome
  and tempo ladder** (`metronome.js`: visible beat, optional click (the mic hears it); with a loop, each clean
  repetition at ≥ 93% of the ladder tempo steps it up toward a goal; View → Metronome), **go to** a page, a bar
  (with sheet music) or a bookmark (`<key>|bookmarks`; tap the page number), **trim margins** (ink bounds per page
  from a small render, PDF.js viewport offset; `canvas.crop`; boxes and markings go through `shownX/shownY` and the
  markings layer's crop) and **dark pages** (CSS invert on `.page`), **share with a teacher** (a PDF with markings
  drawn in, built by `buildPdf` from JPEG pages; the last recording as WAV; through the share sheet or a download).
  `tests/extras.cjs` and `tests/extras-unit.js`. The owner's name and email are on the privacy/support pages at
  their request.
- **Test 13:** release groundwork. `release/` holds the App Store listing (`app-store.md`: name, subtitle,
  description, promotional text, keywords, category, age rating, microphone permission text, App Privacy answers
  "Data Not Collected", reviewer notes, screenshot plan; lengths checked) and a release checklist (`release/README.md`).
  `privacy.html` and `support.html` (styled by `doc.css`) are the policy and support URLs on the live site; contact
  is the owner's name and email, which the owner asked to publish (Ethan Chen, heart.of.Eitanium@gmail.com), plus the GitHub issues page. The app will launch free (owner). In the app: **Settings**
  (View menu or the Piece panel): turn pages earlier/later (`turnShift`, −1 to +1 s, applied through
  `followSettings()` to `anticipation`/`scoreLead` at the next Follow), bar highlight, tap/swipe to turn, keep the
  screen on, appearance Automatic/Light/Dark (`data-theme` on `<html>`, dark tokens also under
  `:root[data-theme="dark"]`); kept in localStorage `pt-settings`. **Help** panel (guide plus troubleshooting).
  **Welcome tour** (6 steps) on first launch (`pt-welcomed`; skipped when `navigator.webdriver`, i.e. in tests;
  `pageTurner.showTour()`), again from Settings or Help.
- **Test 12:** a design pass at the owner's request ("make it look and feel as good as possible", full
  liberty) plus the name ScoreAtlas. Warm paper-and-ink palette with one brass accent (tokens on `:root`, dark mode
  redefined), Fraunces for titles, inline SVG icons (a `<symbol>` sprite in index.html). Top bar: the piece's name is
  the Library button; a page pill in the middle; Mark, View, Loop with labels (icons only under 760 px), Follow as the
  main pill button (brass and a pulsing microphone while listening), Piece. Without sheet music or teaching, Follow
  opens the Piece panel and explains (`data-ready="false"`) instead of being disabled. The Piece panel (`#card`)
  holds page turning (lesson info, Add sheet music, Teach, Forget, Sheet music options as a fold-out), practice
  (report, listen back), the microphone check and "What's new". Teach closes the panel; a Done button sits in the
  "Teaching…" bar (`#teachDone`). One panel at a time (`closePanels`), the library dims the music (`#scrim`), Esc
  closes things. The Pencil marks only while Mark is on (owner's request: no accidental marks); the page gets a brass
  outline in marking mode. Live address after the rename: https://godisgood-code.github.io/ScoreAtlas/.
- **Test 11:** Phase C everyday essentials (roadmap steps 10–13), built at the owner's request without
  waiting for Test 10 feedback (they'll send it with a recording). **Library** (`library.js`, storage in `store.js`:
  `piece|<key>` bytes, `meta|<key>` { name, pages, added, opened, thumb }, `setlists`): every PDF opened is kept (also
  the one left open from before); open, rename, remove (also its lesson, markings, practice history); "Add a PDF";
  replaces the Open PDF button. **Setlists**: make, add pieces, reorder, play; the pedal past a piece's last page opens
  the next (back before page 1: the previous, at its end), Follow carries on (the pedal press allows the microphone);
  a chip in the top bar (app and file name hidden meanwhile). **Pencil** (`marks.js`): the Pencil draws any time;
  ✎ opens the Mark toolbar (black/red/blue pen with pressure, highlighter, fingering 1–5, eraser removing whole
  strokes, Undo, Clear page) and lets a finger draw; touches within 0.6 s of the Pencil are ignored (palm); strokes in
  page fractions, saved as `<key>|marks`. **View** menu: two pages side by side when sideways (pairs 1–2, 3–4; turns
  by two), half-page turns (the next page's top over this page's bottom, split at the blank gap between systems
  nearest the middle; forward goes half then full; while following, half when the highlight reaches the bottom half,
  or halfway through the page's stretch of a taught lesson), and Lock for performing (taps and Pencil do nothing,
  controls hidden, the pedal still works, hold the lock button ~1 s to unlock). Pages are drawn as `.page` units
  (PDF canvas + markings canvas); `shown` lists what is on screen and which part of each page, and highlights,
  loops and practice tints are placed through `entryFor`. Controls over the music no longer count as page taps
  (a tap on the Mark toolbar used to turn the page). **Offline** (`sw.js`): keeps the app's files (network first
  with a 4 s fallback to the kept copy, so updates show at once online; vendor files and fonts kept as they are);
  `manifest.webmanifest` and icons for Add to Home Screen; a "works without Wi-Fi" line in the card.
- **Test 10:** record and replay (roadmap step 9) and a "music starts on page" option. Follow records the
  microphone (`engine/recorder.js`: 16 kHz, 16-bit, on the engine's clock, up to 30 minutes, in memory only); after
  Stop, "▶ Listen back" (practice report or steps card) plays the last session with the highlight (from the
  PracticeLog's positions) and the pages (from the highlight, else the session's turn log) following; −5 s / +5 s,
  a slider, Done; ▶ next to bars in the report plays that moment (a second early). Sheet music options: "The music
  starts on page" (`firstPage`: `shiftPages` for the file's own pages, `withPageStarts(score, starts, first)` with
  bar numbers) so one movement of a multi-movement PDF can be added at a time (only one sheet music per PDF).
- **Test 9 feedback and fixes (published before Test 10):** the owner: "went pretty well"; turns and following much
  better; a little trouble from the bottom of page 5 to the top of page 6; refrains still occasionally jumped to a
  copy on another page although the page showing had one; flipped practice skips went decently; loops worked; report
  "somewhat accurate"; asked for a movable report panel. Their recording: the page 6 turn came during bar 55, they
  held bar 56 for 4.4 s and the follower was then lost 3.5 s (bars 49–60 repeat the same 4 piano bars). Fixes: a
  sheet-music turn never comes before the old page's last bar has begun (`earliest` per turn, 0.2 s into that bar);
  just after losing the pianist, the last 0.8 s is matched against the 5 s after where they were (`nearLost`, two
  agreeing checks) — lost 0.5 s there now; a copy on the page showing (or the next) wins within 1.3x of the best
  (`pageAmbiguity`); the report panel and the steps card can be dragged by their title (place kept).
- **Test 9:** practice tools (roadmap steps 6–8) plus fixes from the owner's Test 8 run. Practice: Follow
  with sheet music keeps a `PracticeLog`; Stop opens a practice report (bars practiced most, where they hesitated:
  slowed down, paused, or stopped and went back; tempo bar by bar for the longest run as a graph with a tap tooltip
  and a table; bars on the page tinted by how often they were played); a summary of each session is kept on the iPad
  (`<piece key>|practice` in the lessons store, last 50). Loop: the Loop button, then tap the first and last bar;
  Follow counts repetitions with each one's tempo (shown in the top bar and the report) and, when the pianist stops
  after the loop's last bar, shows the loop's first page again (as a flip hint). The fixes from the Test 8 run (Encourage One Another, a piano accompaniment with a
  two-part choir, scanned with Genius Scan; Audiveris split the choir into 12 parts with garbled names, which made
  "Parts I play" confusing; with only Piano ticked it followed much better; turns felt late; page 2 and 8 trouble;
  slow to find them after skipping in practice). Their recording showed the run-through tracked to within about
  0.1 s, but they lingered on the last bar of pages waiting for the turn (eyes read ahead of the hands). Fixes:
  piano parts ticked by default (`suggestParts`: named piano or 2+ staves, if they hold half the notes) and tiny
  misread parts grouped as one line, with note counts; sheet-music turns 0.5 s earlier (`scoreLead`) and the turn
  lead scaled by the pianist's pace (`pace()`); layout works on crooked phone scans (barlines may drift 2 px between
  staves, two-pixel-wide gray barlines, the staff's real top and bottom line found at each column, outer lines at
  their real positions, title text no longer taken for a staff) — all 10 pages exact now, was about half; practice:
  when copies of the music exist only on far pages, the earliest is picked instead of none, picks stay with the
  copy already chosen, and lookups agreeing for 1.2 s (`farAgree`) move to another page without a flip.
  `tests/real-eval.js` follows a real recording with offline-aligned truth (run-through plus practice sessions cut
  from it, with and without page flips); the owner's files are never committed.
- **Test 8:** fixes from the owner's Test 7 feedback plus two features they asked for. Feedback: "works
  pretty decent", but with passages that recur through the piece it jumped to other copies; turns sometimes came late
  enough that they had to pause; the highlight lagged and jumped back and forth; they couldn't try practice moves
  because the run-through had trouble. Fixes: common-sense rules (while the tracker matches well it never jumps; a
  lookup that lands on another page needs a strong match, or a page flip, or a just-after-pause neighbor page; after a
  pause or when lost, prefer the copy right ahead of where they were), sheet-music turns a full beat early, a quiet
  1.5 s lead-in so bar 1 isn't lost to the room-noise warm-up, page turns wait while the tracking races ahead of the
  pianist's pace (`racing`), and a smoothed highlight (`engine/marker.js`). Features: **bar numbers per page** (sheet
  music from anywhere, e.g. MuseScore, with the owner's own PDF: they type the first bar of each page from page 2; the
  measures are found on the PDF by counting barlines) and **parts I play** (only those parts are in the reference;
  passages where the pianist rests are squeezed out like silences). Both are under "Sheet music options" in the card,
  stored with the sheet music (`scoreFile`, `options`, `partList` on the section), and Apply rebuilds the section.
  The owner is working on Schumann's Piano Concerto (Henle two-piano edition); Audiveris couldn't finish reading it,
  so MuseScore MusicXML plus bar numbers plus the solo part is the suggested route (or Teach).
- **Test 7:** sheet music, no teaching (roadmap steps 4 and 5). "Add sheet music" takes the piece's MusicXML
  (.mxl from Audiveris on the owner's Mac; the owner chose Audiveris), finds its measures on the PDF's pages, synthesizes
  a reference performance in the played order (repeats, endings, D.C./D.S., coda, Fine) and adds it as a section;
  Follow then turns pages without teaching and highlights the measure being played. Taught sections still work and win
  where they fit better. Also fixes from extra turn-critical tests (see Test 6 feedback below).
- **Test 6:** Test 5 plus steadier following. Owner's feedback: sections joined seamlessly, it found them, random
  playing rarely fooled it; twice a turn came late or not at all; asked for more tests to iron out bugs. Turn-critical
  tests found a late turn when resuming right before a turn (pause hold released too slowly); turns are now confirmed
  by either the search check or the tracker's own match versus a random moment (`trackRatio`), which also releases
  the pause hold after 0.3 s of good tracking. The owner's Test 4 feedback: found them in about a second
  after a skip, corrected wrong pages quickly, no early/late/missed turns, but random playing sometimes changed the
  page; they asked for fewer false matches and faster finding. Test 6 checks matches against how well a typical
  place fits (see below), confirms each page turn, notices being lost, and looks up after 0.8 s instead of 1.2 s.
  The owner also asked for bigger checkpoints: do several roadmap steps before each test.
- **Test 5:** teach in sections. Teach starts from the page on screen; each Teach adds a section to the
  piece's lesson (`{ version: 2, sections }`), a new section that fully covers an older one replaces it, and a Forget
  button clears the piece. Follow tracks within one section and searches all of them; at a section's end it looks
  for the pianist again (in the next section, if taught). Lessons from Tests 3 and 4 load as one section.
- **Test 4:** practice mode. Follow starts from the page on screen and finds the pianist anywhere in the
  piece; it keeps up with stops, repeats, jumps back (turning back a page when needed) and skips ahead, and holds
  still while the pianist plays something that isn't in the piece. A page flip by the pianist is a hint.
- **Test 3:** Teach and Follow. The owner tested it on their piano: every page turned by itself at the taught
  moments, no wrong turns, never stuck. The pedal keys work (the "Pedal keys received" line showed them correctly).
- Live at https://godisgood-code.github.io/ScoreAtlas/ through GitHub Pages (repository GodIsGood-code/ScoreAtlas)
  (in cloud sessions, push to the old URL github.com/GodIsGood-code/page-turner: GitHub forwards it, while the new name
  was refused by the session's access), deployed from `main`, root folder.
- The owner approved publishing tested updates straight to `main` (no need to ask each time).
- Test 2 feedback from the owner: single notes without pedal were read well; pedaled chords with uneven voicing
  were not; the display felt slightly delayed. Test 1 was a claude.ai artifact (artifacts can't use the mic).

## Roadmap agreed with the owner

Steps are numbered across phases, in order. Work through them in that order unless the owner says otherwise.

### Done so far

1. **Basics:** PDF display, pedal and tap turns, microphone check.
2. **Teach it once:** automatic page turns after one taught playthrough. Confirmed on the owner's piano (Test 3).
3. **Practice mode (Test 4):** start anywhere, stops, repeats, jumps. Waiting for the owner's feedback.
   **Teaching in sections (Test 5)** was added at the owner's request: teach any section from any page.
   Waiting for feedback.
   Known limit: when the same music appears in two places (a written-out repeat on another page) and the pianist
   jumps between them without flipping the page, the follower may guess the copy on the page that's showing; it
   corrects itself a couple of seconds later, and a page flip by the pianist settles it at once.

### Phase A: Reading the sheet music (the foundation) — built in Test 7, fixed and extended in Test 8

4. **Page turning without teaching.** Turn scans into notes with a reader that also records where each measure sits
   on the page (for example an OMR tool with measure positions, such as Audiveris), build the follower's reference
   from the notes, and handle repeats, D.S. and codas. Teach stays available as a backup for scans the reader
   struggles with.
5. **Measure highlighting.** Highlight the measure being played, live. Comes cheaply once step 4 gives measure
   positions.

### Phase B: Practice tools — steps 6–8 built in Test 9 (owner: worked well), step 9 in Test 10

6. **Practice insights:** which bars were repeated most, and where the pianist hesitated.
7. **Loop a passage:** mark some bars; the app counts repetitions and shows the tempo of each one.
8. **Tempo graph:** tempo bar by bar after a run-through.
9. **Record and replay:** play back a practice run with the measure highlight following along.

### Phase C: Everyday essentials and getting ready to release — steps 10–13 built in Test 11; release groundwork in Test 13

10. **Library and setlists.**
11. **Annotations with Apple Pencil:** fingerings and markings.
12. **Display options:** two pages side by side in landscape, half-page turns, and a performance lock against
    accidental taps.
13. **Offline mode:** works without Wi-Fi at a venue.
14. **Wrong-note detection:** mark the notes that were missed. Needs a trained note-recognition model (for example
    Spotify's Basic Pitch) plus the score from step 4. Moved here at the owner's request (one of the last Phase C
    features).
15. **Release prep:** polish, App Store packaging (for example Capacitor), a look at competing apps, pricing.

### Better readings of hard scans (worked on after 0.6.2, in 0.6.2's build 12; reader VERSION 7)

- **Pages cleaned before Audiveris** (`server/clean.mjs`, on by default, `CLEAN=0` off): `pdftoppm -r 300 -gray`, the
  curve measured on a 1100-px copy with the app's `straighten` (`server/layout.js` is a copy of `engine/layout.js`;
  reader-server.mjs fails if they differ: copy it after every layout change) and applied at full size, levels stretched
  (paper at the median, ink at the 1% point), written back as a Flate-compressed grayscale PDF; ~1 s a page. If nothing
  is read from the cleaned PDF, the original is tried (`j.retried`). Job limit 45 min. Measured (local Audiveris 5.9.0):
  the owner's Henle Schumann (31 pages, which failed outright before): read in 10.5 min, 547 bars for 544 printed,
  25/31 pages exact, the solo part named "(Solo)" (7488 notes) and Klavier II separate; phone scan-test 32 → 47 of 48
  bars; Warm-ups 55 → 59 of 64; aba_dc 16 = 16; Encourage One Another 111 = 111; Count on Me 71 → 66 (its page 6 with
  half-width D.S./Coda systems swings 10–14 with any change: contrast only 68, straightening only 68). Straightening
  is what fixes the curved Henle pages (contrast alone left them split into three "movements"); contrast makes part
  names readable.
- **Cleanup variants compared** (`clean.mjs --dpi=400`, `--bw`; test set: 8 Henle pages incl. the hard ones, Count on
  Me 4–6, the phone scan, the Warm-ups, 18 pages with printed bar counts): 300 dpi gray 9/18 pages exact, 21 bars off;
  400 dpi 10/18, 21 off (the scan worse, Henle 30 better/worse by page); black-and-white wrecks the phone scan (0 bars)
  at 300 and 400. Kept 300 dpi gray. What's left wrong (Henle 26, the cadenza, the fast 2/4 page 30) is Audiveris's
  recognition, not the page images.
- **Following diagnosed on the memo** (Henle reading, solo part, windows where Basic Pitch's notes say which bars were
  played): fit at the right bars 0.61 of the background; a reference synthesized from the notes actually played (perfect
  notes and timing) 0.40; a sampled piano (FluidR3 via fluidsynth) instead of the app's synth 0.65 (worse); a reference
  made from the pianist's own other take of bars 213–221 fit 0.35 (0.20 at best) and found the right place 6/6 against
  1/6 for the sheet music. So: reading errors cost 0.40 → 0.61, synthesized-versus-real sound costs the rest, and
  learning from the pianist's own playing is the big lever. Fit is a little better where the reading's notes are right
  (0.57 at note match ≥ 0.75 versus 0.65 below 0.55).
- **Read this PDF again** (`#readAgain` in Sheet music options): reads the pianist's own PDF again; the new reading
  replaces the sheet music (no page starts, default parts).
- **Concerto parts** (`suggestParts`): a part named Solo (with enough notes) is the pianist's; otherwise of several
  piano parts those named for the orchestra / Tutti / Piano II / "II" are dropped.
- **Start on the page shown** (`leavesAnchor`, `neighborRatio` 0.75): before the pianist is heard on the anchor's page
  (`seen`, now only on that page itself), the page beside it needs a match under 0.75x the best on the anchor page;
  the periodic check also brings the follower back from the neighbor page then. Henle memo excerpt: back on page 3 after
  2.5 s instead of 7 (the first lookup still takes a look-alike bar on page 4: the sound match is confused there).
  Synthetic suites unchanged.
- **Onsets count less for sheet music** (`scoreOnsetWeight` 0.1 in follower.js, per coarse row in search.js; taught
  lessons keep `onsetWeight` 0.3): a real pedaled piano's "just struck" notes match the synthesized ones poorly. Memo:
  fit 0.61 → 0.57, right place best 49% → 52%, following the whole memo on the right bars 45% → 47%. Lowering it for
  taught lessons too made practice worse (41/45, 5 stray), so only score sections. Synthetic suites unchanged.
- **Pedal filter tried and dropped** (owner asked): taking away what was already ringing before the chroma (a decaying
  hold per pitch, 20–100%) made the memo fit worse every way (0.67–0.78, best 32–45%): the held notes are most of what
  identifies a place. Chroma compression 10/100: no change.
- **Tried and dropped**: fitting misread bar lengths to the time signature (memo fit 0.604 → 0.599, neutral); notes ringing
  to the bar's end like a pedal (fit 0.61 → 0.63, mixed); oemer (5–6 min a page on 4 cores, crashes with current
  OpenCV/onnxruntime even after patches: too slow for the server). The memo fits the Henle reading about as well as
  the Peters one (0.61 vs 0.60 of the background) although its bars are far better: what limits following now is how
  the synthesized reference sounds next to a real pedaled piano in dense music, not the reading's structure.

### App ID (changed at the first App Store upload)

The App Store app's bundle ID is **`com.atlas619.scoreatlas.app`** (2026-12-08, build 18, the first upload that
reached App Store Connect: there was no app record before). `com.atlas619.scoreatlas` and then
`com.atlas619.scoreatlas.ipad` were both taken by the owner's free Personal Team (Xcode registers an ID whenever the app
is built with the Personal Team selected), so the paid team (the owner's dad's individual membership, "JAMES YNG JEN
CHEN"; the owner is an Admin there, and his dad's Apple ID is signed in to Xcode for signing) couldn't register them.
Always build with the dad's team selected. Xcode's Distribute App button did nothing on the owner's Mac (Validate
worked); build 18 was uploaded from Terminal with `xcodebuild -exportArchive` and an ExportOptions.plist (method
app-store-connect, destination upload, signingStyle automatic, `-allowProvisioningUpdates`). Submitted for App Review on 2026-12-09 and **live on the App Store the same day** (https://apps.apple.com/us/app/scoreatlas/id6844851225, automatic release); the website's buttons (hero, nav, closing), the support page and the README link to it. Launch coherence check (same day): the site's pages carry a Smart App Banner (`apple-itunes-app` meta, `site_page()` in make_site_pages.py), Settings → About has **Get the iPad app** (`web-only`) and **Rate ScoreAtlas** (`app-only`, `?action=write-review`), Help's offline section names the app; `release/app-store.md` holds the live description (the owner's commas; fix "you need it- a little" with the next version). The owner set the GitHub repo's homepage to atlas619.com (2026-12-09; repo settings can't be changed from a cloud session). The owner changed it in Xcode's Signing tab; `project.pbxproj` in the repository
still says the old one: don't edit it (the owner's local copy has their changes; see Versions). Capacitor configs,
release docs and the daily maintenance task use the new ID; the document type `com.atlas619.scoreatlas.bundle` stays.

### Done after 0.6.2 (see "Better readings of hard scans" above): better readings of hard scans

Owner agreed (after seeing Audiveris's reading of the Schumann engraved back into a PDF: "pretty off"). In order:
1. **Clean pages before Audiveris** (server): straighten curved scans (reuse `straighten()` from engine/layout.js),
   sharpen faint lines, raise the resolution, maybe remove pencil marks; Audiveris itself unchanged.
2. **Repair Audiveris's output** (our code, before the app uses it): bars too long or short for the time signature
   (misread rhythms/tuplets), bars split in two, lost bar numbers.
3. **Compare another reader**: run oemer (open-source, machine-learning) on the Henle pages against Audiveris.
Measure on the owner's Schumann (files only in the scratchpad: Henle scan, Peters copy, memo): bars counted right,
how well the memo fits the reading (0.45–0.7 of the background now), following on the memo. Goal: Audiveris reads the
Henle copy directly, no cleaner copy needed. Not realistic: retraining Audiveris's symbol recognizer.

### Phase D: Accompaniment (last)

16. **Accompaniment that follows the pianist:** duet partner, orchestra, or whatever the piece needs. Main problems
    to solve: predicting the pianist's next beat (not just reacting to it), the iPad's audio delay, the microphone
    hearing the app's own sound, and good-sounding instruments.

## Owner's setup

- iPad with Safari. Sheet music is mostly scans and PDFs.
- Bluetooth page-turn pedal with forward and back pedals; it works with the app.

## Code

- No build step: plain ES modules served as static files. `package.json` only marks `.js` files as modules for Node.
- `engine/` has no browser APIs, so it runs in Node for offline tests:
  - `fft.js`: radix-2 FFT.
  - `features.js`: microphone samples → 50 frames per second: chroma (12 note names, loudness-compressed), onset
    chroma (notes just struck), `sounding` (music versus the room's learned background), display data.
  - `practice.js`: `PracticeLog` records every live frame (features, follower position when sure, jump count);
    `report()` cuts it into runs (a follower jump elsewhere or moving back over 2 s starts a new one; small
    self-corrections don't), re-aligns each run offline within 1.5 s of the follower's path for exact bar entry times,
    then gives plays per measure, hesitations (pause ≥ 0.8 s inside a bar, a bar 1.6x slower per beat than the bars
    around, or the next run starting at or before the bar a run stopped in, except at the loop's end), bar tempos
    (quarter notes a minute), the longest run and loop repetitions. `report({ refine: false })` skips the re-alignment
    (used live for the loop counter). `busiestPassages`.
  - `recorder.js`: `Recorder` keeps the session's sound (3-sample smoothing, linear resampling to 16 kHz Int16).
  - `marker.js`: `MeasureMarker` smooths the highlight in played order: one measure forward at once, further forward
    after 0.25 s, back after 0.6 s, at once after a follower jump (`moves`); keeps its measure through 1.5 s unsure.
  - `follower.js`: `makeLesson` (from teaching frames and page turns; long silences squeezed out) and `Follower`:
    tracking by online DTW (each live frame advances the lesson by 0–3 frames; turns 0.3 s before the taught
    moment) plus practice logic: states waiting → searching ↔ following (→ finished); looks up the recent 2.5 s
    in the whole piece at the start, after pauses and when lost, and every 0.5 s while following to catch jumps.
    Equally good places (repeats) are told apart by the page on screen, or the page next to it; music that
    sounds the same in several places never moves the page further than that (it may be an untaught copy).
    Costs: good matches about 0.03–0.06, wrong places 0.1 and up, identical passages differ by about 0.015, so
    jumps need a 0.03 margin and 30% better. Scale-free checks against the search's `background` (median cost over
    the piece): real playing matches at under about 0.2 of it, random playing at over about 0.5. A lookup must be
    under 0.35 of it (under 0.2 acts at once, otherwise two lookups must agree; if the full 2.5 s isn't conclusive,
    the last 0.8 s is tried alone); a page turn needs the recent playing near the turn under 0.4; two checks in a row
    over 0.5 mean the pianist is lost. Common sense (Test 8): while `trackingWell` the periodic check never jumps
    (unless the pianist flipped to another page); a lookup result on another page than the one showing must be
    strong (unless flipped there, or the next page just after a pause); re-finds prefer the copy just ahead of where
    the pianist was; turns wait while `racing` (the last second moved over 1.2x the pace of the 2 s before). After losing them, the closest good place within 3 s of where they were wins. Sections: `sectionsOf`, `addSection` (drops sections the new one
    `covers`: its opening and ending found in the new one at cost ≤ 0.08, in order, about the right length),
    `flatten` (sections end to end; tracking and search never cross a section boundary).
  - `search.js`: subsequence DTW over a coarse copy of the lesson (groups of 4 frames).
  - `xml.js`: small XML parser. `score.js`: reads MusicXML/.mxl (measures carry `time`, the quarters a bar of a time
    signature printed there; `fitMeters` squeezes bars read too long back to the meter (1.2.1); notes carry `part`; `parts` lists names and staves;
    `keepParts`, `withPageStarts` for typed page-start bar numbers, `parsePageStarts`, `barNumbers`) (fflate unzips) into measures (notes in quarters,
    page and system from `<print new-page/new-system>`, repeats, endings, segno/coda, D.C./D.S./Fine from `<sound>` or
    words, including OCR-garbled "al Fine") and `playOrder` (unfolding; ending groups without a repeat sign, D.C. or D.S.
    are ignored, 1.2.3.1). Audiveris exports no measure
    widths, and may split a piano into extra parts, so staves per system come from the image.
  - `synth.js`: additive piano-like synth. `scorelesson.js`: score → synthesized audio (22.05 kHz, faint hiss so the
    noise learner works) → features → a section with `fromScore`, `measure` per frame and page turns half a beat
    a beat before each new page (`leadBeats`), after a quiet 1.5 s lead-in; `played` per frame (played-order index)
    and the app stores `order` (played index → measure). Score sections match real playing less closely (fit about 0.35–0.6 of the background versus
    about 0.15 for taught), so they have their own limits (`FOLLOW_SETTINGS.score`).
  - `layout.js`: finds staves (ink peaks, five evenly spaced lines scored by ink), systems (count from the score,
    staves per system by spacing), barlines (solid through every staff, credit for crossing the gap; best-spaced set)
    and returns measure boxes as page fractions. `findMeasuresByCount` (bar-number mode, and the fallback when the
    file's systems don't fit): only the page's measure count is known; staves of a size, systems by gaps, and each
    system's count chosen by dynamic programming over barline clarity plus a share-by-width prior.
  - `hearing.js`: the "Hearing" note display.
  - `trouble.js`: `troubleSpots(sessions, count)` and `troubleText` (see Test 16).
  - `belief.js`: several guesses kept alive while following (see 1.0).
  - `tempo.js`: the pianist's tempo learned from their playing (`playedPace`, `nextScale`; see 1.2.3).
  - `hindsight.js`: Learn from my playing since 1.1 (takes by hindsight, `keepTakes`); `learn.js`: the 0.7 version (no longer called). `translate.js` (off), `autocorrect.js`, `notes.js` (tests only): see 0.8.
  - `notecheck.js`: wrong-note detection. `expectedNotes(bars, measures)` times the written notes from the bar entry
    times; `checkNotes(expected, heard)`: written and heard chords lined up by dynamic programming (`alignTimes`, so
    rubato inside a bar doesn't count as missing), then a written note is fine if heard at its pitch within 0.15 s (or
    10% of the bar), an octave off, as a quick repeat (within 0.3 s) of the same note still sounding, or in the notes
    heard less strictly (`soft`, onset 0.25) within 0.08 s when not an overtone of a louder note below nor spill-over
    from a note a semitone or two away (which would hide a wrong note); "wrong" when
    a loud note (model amplitude ≥ 0.35) within 4 semitones was heard instead that isn't written nearby, an overtone
    or an echo; bars with over 60% missing are left out ("unsure", timing rather than playing); notes below C2 are
    not checked. `PITCH_SETTINGS` (the model's thresholds: onset 0.4, frame 0.3; soft 0.25/0.25) are shared with
    `pitch.js` and the Node tool. The model hears nearly every note played, but adds overtones and echoes, and misses
    very soft notes. `pitch.js` pads each 32 s piece with silence on WebGL: TensorFlow.js fails to build a shader
    ("getT1: no matching overloaded function") for some lengths (26–27 s in headless Chromium); it tries 32, 33, 34 s,
    then the CPU. Test 16: `checkNotes(expected, heard, cfg, soft, ignore)`; runs of playing (played index going on,
    gaps under 2.5 s) with over 40% not found become "unsure".
- `audio/capture-worklet.js` (audio thread) → `listen.js` (`Microphone`) → `FeatureExtractor`.
- `store.js`: IndexedDB on the device: lessons keyed by PDF fingerprint plus page count (also `<key>|marks`,
  `<key>|practice`), the last opened PDF, the library and setlists.
- `library.js`: the library panel (pieces and setlists; Share). `marks.js`: Pencil markings (stamps, text notes).
  `pager.js`: the page scroll bar (1.1.1). `notelisten.js`: listening for notes (1.2). `sw.js`: offline (cache `page-turner-v24`; its file list is also what the iPad app copies). `pages.js`: Edit pages. `importer.js`: pairing added files.
  `metronome.js`: `Metronome` (beats, unit, subdiv, tap) and `TempoLadder`. `journal.js`: journal and `noteHistory`.
- `mac/`: the ScoreAtlas Reader helper for the owner's Mac (see Test 16); no longer mentioned since 0.6.
- `reader.js`: Read the music for me (see 0.6), `readNumbers` (0.6.2). `server/`: the reading server. `site/`: the website atlas619.com.
- `engine/barnumbers.js`: printed bar numbers from OCR and barline counts, and the bar map between editions (see 0.6.2).
- `native/`: the iPad app (Capacitor 8; see Test 17 and `native/README.md`). Rebuild it (`cd native && npm install &&
  npm run build`) and commit `native/ios/App/App/public/` whenever the web app changes before an App Store upload.
- `vendor/fonts/`: the app's typefaces (Atkinson Hyperlegible 400/700, Fraunces 600, IBM Plex Mono 500). OFL.
- `vendor/pdf-lib/`: pdf-lib 1.17.1 (ESM, minified; edits PDFs losslessly). MIT.
- `app.js`: viewer, pedal, taps, Teach and Follow, test card. `window.pageTurner` exposes the audio clock and a
  log of page turns for tests and troubleshooting.
- `vendor/pdfjs/`: pdfjs-dist 4.10.38, *legacy* build so older iPadOS Safari works. Apache-2.0.
- `vendor/fflate/`: fflate 0.8.2 (unzips .mxl). MIT.
- `samples/warm-ups.pdf`: the sample score, made by `tools/make_sample.py` and `tools/make_sample_pdf.cjs`.

## Testing

- `NODE_PATH="$(npm root -g)" node tests/run-tests.cjs`: quick browser checks (viewer, pedal, taps, mic check with a
  fake microphone playing a C major chord, reopening the last PDF).
- Synthetic piano performances (need `apt-get install fluidsynth fluid-soundfont-gm` and `pip install pretty_midi`):
  - `python3 tools/synth_performances.py tests/output/perf` then `node tests/engine-eval.js tests/output/perf`:
    follower accuracy on 8 cases (faster, slower, 1.6x faster, mistakes, a pause, noise, heavy voicing, no pedal).
    Currently 24/24 turns on time; position error about 0.03 to 0.13 s on average.
  - `node tests/display-eval.js tests/output/perf voicing ref no_pedal`: note display versus the notes played.
    Chroma-based display accuracy has a ceiling (about 80% of notes caught, about 60% of shown notes correct);
    reliable note-by-note recognition would need a trained model (for example Spotify's Basic Pitch).
  - `python3 tools/synth_performances.py tests/output/perf --practice` then `node tests/practice-eval.js
    tests/output/perf`: 18 practice sessions (start mid-piece with and without flipping, repeats, jump back with and
    without a flip, skip ahead, a repeated section, back over a page turn, fast, slow, noisy, and noodling: F-sharp
    pentatonic, plus scales, random notes, chords and a made-up tune in the piece's key, and a warm-up before
    starting). Currently found within 4 s after 44/45 restarts (about 0.8 s typically), 31/32 page breaks on time,
    0 stray page changes; the misses are the known identical-copy case (p_jump_back).
  - `python3 tools/synth_performances.py tests/output/perf --sections` then `node tests/sections-eval.js
    tests/output/perf`: teaching in sections (replacement, three overlapping sections, out of order, an untaught gap,
    practice sessions with sections). Currently all pass (14/14 found, 10/10 turns).
  - `node tests/recorder-unit.js`: the recorder (length, clock, a 440 Hz tone kept, the limit).
  - `node tests/practice-unit.js`: practice insights from made-up sessions (plays, hesitations, tempo, loop).
  - `NODE_PATH="$(npm root -g)" node tests/test17.cjs`: pinch to zoom (synthetic two-finger pointers: 3x, sharper
    redraw, one-finger pan without a turn, a turn keeps the zoom from the top, Whole page) and kept takes (keep after a
    session with the fake microphone, rename, play after a reload with the highlight, share as WAV, delete).
  - `AXE=…/axe.min.js NODE_PATH="$(npm root -g)" node tests/a11y.cjs`: accessibility (WCAG 2.1 AA) on the main screens.
  - `NODE_PATH="$(npm root -g)" node tests/long-text.cjs [--shots]`: long names and messages on every screen at four sizes
    (overlaps, cut-off text, text off the screen); run it after any UI change. Screenshots in tests/output/long-text/.
  - `node tests/barnumbers-unit.js` and `NODE_PATH="$(npm root -g)" node tests/barnumbers-app.cjs`: printed bar numbers
    (the solver on made-up OCR; the Warm-ups read in the browser through a local reader with Tesseract installed).
  - `node tests/run2-unit.js` and `node tests/autocorrect-eval.js` (needs the performances' *.bp.json): translation and
    strict corrections (see 0.8).
    `NOTES=1 node tests/engine-eval.js …` (and practice/sections): following by notes (needs *.bpraw.json).
  - `node tests/learn-eval.js`: the 0.7 Learn from my playing on the A A B A performances (needs score-eval's files).
  - `node tests/hindsight-eval.js`: Learn from my playing since 1.1 (takes by hindsight from three A A B A sessions, bars
    checked against the performances; other performances followed with the takes: turns on time, no stray turns).
  - `NODE_PATH="$(npm root -g)" node tests/learn-takes.cjs`: the same in the browser with the Warm-ups recording (takes
    kept after Stop, the Piece panel says so, Follow listens with them, Forget clears them, setting off learns nothing).
  - `NODE_PATH="$(npm root -g)" node tests/pager.cjs [--shots]`: the page scroll bar (opens without moving, drag and let
    go, first tap only opens, Home/End, hidden when locked or zoomed), light and dark.
  - `NODE_PATH="$(npm root -g)" node tests/im-here.cjs`: I'm here, the last place kept, the speed test, the setting.
  - `NODE_PATH="$(npm root -g)" node tests/speed.cjs 1,4,6`: timings with the CPU slowed (older iPads).
  - `node tests/reader-server.mjs`: the reading server with a stand-in Audiveris (`tests/fake-audiveris.sh`): CORS,
    reading with progress, the file, deletion, not a PDF, page limit, failure, queue, daily limit (`REAL=1
    AUDIVERIS=… TESSDATA_PREFIX=…` for the real one).
  - `NODE_PATH="$(npm root -g)" node tests/reader-app.cjs`: Read the music for me in the browser (card, progress in the
    Piece panel and library, sheet music added, carries on after a reload, Always read, failure, Dismiss);
    `READER=http://localhost:8792` runs it against the real Docker image instead.
  - `NODE_PATH="$(npm root -g)" node tests/loop-turn.cjs`: a loop ending at the bottom of a page doesn't turn it; playing
    on past the loop does (Warm-ups recording).
  - `NODE_PATH="$(npm root -g)" node tests/native-sim.cjs`: `native/www` served with stand-ins for Capacitor and the
    message handler: opens, says ready and keep awake, fonts built in, a handed-over file opens, web-only help hidden,
    no missing files, no requests outside the app.
  - `node tests/test16-unit.js`: trouble spots, pairing files, one hand, markings moved with pages, the metronome's
    accents and tap tempo, notes over time.
  - `NODE_PATH="$(npm root -g)" node tests/test16.cjs`: real browser, about a minute: Practice tools off without sheet
    music, PDF + .mxl added together, left hand, Hear the music (and a new speed), trouble spots from a seeded
    history (loop, metronome, ladder), notes over time in the journal, Edit pages (a stamp moves with its page, sheet
    music matched again, library replaced) and sharing a setlist (a .scoreatlas download).
  - `node tests/notecheck-unit.js`: the note check on made-up notes (dropped, wrong, octave, rubato, soft notes,
    overtones, spill-over beside a wrong note, unheard bars, merged repeats).
  - Wrong-note detection: `npm install @tensorflow/tfjs@3.21.0` somewhere outside the repository, then
    `NODE_PATH=THERE/node_modules node tools/basic_pitch_node.mjs tests/output/perf/mistakes.wav --raw` (about 2x
    real time; `--raw` keeps the model's output so `--from-raw --onset X --frame Y` tries other thresholds in seconds),
    then `node tests/notecheck-eval.js mistakes [--follow] [--list] [--no-soft]` (truth from the performance's own
    notes; `--follow` takes bar times from following, as the app does). Currently 90% of the 29 mistakes found (89%
    following), 0–0.3% of correct notes flagged; `ref` 0%, `voicing` (soft accompaniment) 3.6%. On the owner's
    Encourage One Another (first 70 s of a run-through, 442 notes): 24 missed and 2 wrong flagged (was 54 before the
    chord alignment and soft notes), some probably repeated notes not restruck and notes the OMR misread (an F♯5 in
    bars 25–27 never heard anywhere).
  - `node tests/real-eval.js SCORE.mxl RECORDING.wav --parts 12 --end 139`: a real recording (convert a Voice Memo
    with ffmpeg to 22.05 kHz mono WAV) that begins with a run-through: truth by offline alignment, the run-through's
    turns (seconds before each new page's first bar), position error and highlight, then practice sessions cut from it
    with and without page flips. Never commit the owner's files. On the owner's Encourage One Another (Test 8 run):
    position error median 0.00 s, highlight 86% right and 99% within a bar, 0 stray changes, practice with flips
    found in about 1 s (bars 1–9 in 4.9 s, an identical copy of bars 25–33).
  - `node tests/score-unit.js`: reading MusicXML and play order (repeats, endings, D.C., D.S. al Coda, ties, voices),
    time signatures and bars fitted to the meter, ending brackets without a repeat sign ignored.
  - `NODE_PATH="$(npm root -g)" node tests/endings.cjs`: false ending brackets don't skip bars, and a piece added before
    1.2.3.1 is made again once when its play order changes.
  - `NODE_PATH="$(npm root -g)" node tests/meters.cjs`: a reading with a bar too long is followed with it fitted; a
    piece added before 1.2.1 is made again once when opened.
  - `node tests/turn-jump-unit.js`: a jump into a page turn's lead window still turns the page, at the new page's
    first bar (1.2.4.1).
  - `node tests/tempo-unit.js` and `NODE_PATH="$(npm root -g)" node tests/tempo-learn.cjs`: the tempo learned from
    playing (the pace measure and scale rule; in the browser, the Warm-ups played at 1.6x, see 1.2.3).
  - `python3 tools/make_test_scores.py tests/output/scores`: the A A B A piece written with repeats (3 pages) and with
    D.C. al Fine (2 pages) as MusicXML and PDF, and a performance of the sample score. Then run Audiveris on the PDFs
    into `tests/output/scores/omr/` and `node tests/score-eval.js` (follow the A A B A performances from the scores and
    from Audiveris's readings, bar numbers 5, 13 on the repeat version, and a duet with an orchestra part and 8 bars
    where the piano rests, followed with the solo part only; currently all pass) and `node tests/layout-eval.js`
    (measures found on every page, also in bar-number mode against counts read off the pages by eye).
  - `python3 tools/synth_performances.py tests/output/perf --rondo`, the rondo in `make_test_scores.py` (A B A C A B A,
    one section per page) and Audiveris on `aba_rondo.pdf`, then `node tests/rondo-eval.js`: refrains on many pages.
    Currently 42/42 turns on time, 0 stray, highlight on the right measure 98% (always within one).
  - Audiveris in this container: `git clone https://github.com/Audiveris/audiveris`, comment out `javax.media:jai-core`
    in `app/build.gradle` (unreachable here, unused), `JAVA_HOME=/usr/lib/jvm/java-25-openjdk-amd64 ./gradlew
    :app:installDist` (apt `openjdk-25-jdk-headless`), and for text (D.C., Fine) `TESSDATA_PREFIX` pointing at
    `eng.traineddata` from tesseract-ocr/tessdata tag 4.1.0. Run: `app/build/install/app/bin/Audiveris -batch -export
    -output OUT file.pdf`.
  - `NODE_PATH="$(npm root -g)" node tests/score-follow.cjs`: real browser, `tests/fixtures/aba_dc.pdf` plus Audiveris's
    `aba_dc.mxl`, no teaching: turns to page 2 and back for the D.C., measure highlight shown, then bar numbers typed,
    applied and kept after a reload; also the practice report (dragging it), listening back (plays, highlight follows,
    seeking to 50 s shows page 2) and picking a loop.
  - `NODE_PATH="$(npm root -g)" node tests/phasec.cjs`: library, setlists (pedal to the next and previous piece),
    Pencil (a synthetic pen, a palm touch ignored, Mark mode, highlighter, Undo, fingering, kept after reload),
    half-page and two-page views, the lock, and offline (service worker, reload offline, open from the library).
  - `python3 tools/synth_performances.py tests/output/short --short` then
    `NODE_PATH="$(npm root -g)" node tests/teach-follow.cjs`: real-browser Teach, Follow and Practice with a fake
    microphone (about 2.5 minutes).
- Claude can't hear the owner's piano. Ask for their observations; for tuning, recordings of the same piece played
  two or three times (Voice Memos is fine) plus its PDF.

## Working with the owner

- Use plain language and give step-by-step instructions for anything they must do on GitHub or the iPad.
- When the owner says **"stop."** they are running low on credits for the week: get to a checkpoint where a break makes
  sense (commit and push what works, note where things stand), then send a full report of where we are and an updated
  to-do list, and pause the auto-continue scheduled task. Pick it up again when they say so.
- **Next (owner, 2026-12-11 night):** the owner gave Hugging Face access (a read token saved as the environment's network
  secret for huggingface.co; never in chat or the repository) and asked to go "full steam ahead" on following and
  score reading: Legato if it reads better, Audiveris improved as much as possible, anything else; reports and a
  to-do list at the end. Done (2026-12-12): meters fitted (1.2.1, shipped); Legato over all 31 pages, several readers
  voting, Audiveris at a real 400 dpi, its implicit-triplet and fingering switches, the ledger-kept reading with a fair
  key: none helps following (see 1.2.1), nothing systematic left to repair. Waiting on the owner: (4) Transkun on the
  iPad: the owner's next Settings photo or the Xcode console's "ScoreAtlas Transkun:" line; (5) idea 3/6 after the
  owner's weekend recordings; the upload of 1.2.1 when they say. Earlier (2026-12-11): ideas 1 (notes learned from playing), 2 (reading
  errors, meter fit with the file's meters), 4 (notes sooner: flat) measured, not shipped; written note-for-note
  copies cause almost none of the wrong moments; what remains is look-alike passages the reading got slightly wrong
  (scratchpad `deep/NOTES4.md`). The auto-continue scheduled task ("ScoreAtlas auto-continue (better score reading)",
  hourly) carries this list; turn it off when done. No App Store upload until the owner says.
- **Now (owner, 2026-12-12, until Monday 2026-12-14):** "our goal is get our score following to be as good as possible"
  through better score reading ("Look into the Audiveris code and fix it to read better. Basically make a better version of
  Audiveris") and deep research on following; "Keep on working continuously and never stop"; on "report": everything since
  the last report plus a to-do list. No recordings or App Store upload until Monday. **Testing plan (owner):** develop and
  tune on the big public set (50 ASAP/MAESTRO pieces with correct scores, OLiMPiC scanned pages), final test on the owner's
  Schumann recordings; "A change ships only if it helps on the big database and doesn't hurt on my recordings." Work lives
  on branch `claude/1.2.2-wip` until it ships.
- **Private files: Google Drive folder "ScoreAtlas"** (owner's, 2026-12-12): `Recordings` (Schumann memos Part 1, Part 2,
  V1.0 Test; Encourage One Another Tests 1–5; the first Schumann memo no longer exists), `Sheet music` (Henle, Peters,
  Encourage One Another, Count on Me), `Lab (Claude)` (lab notes NOTES6 with the current-state page on top, lab-bundle
  tarballs: tools, answer keys, transcriptions, readings, trained sound models, Audiveris patches). Pull what's needed from
  there at the start of a session; nothing private goes into this public repository.
- **Saving and context (owner's standing rule, 2026-12-12):** "lose as little as possible, keep as much context as
  possible, and keep the work fast and good."
  1. The auto-continue scheduled task runs every hour; each run starts by re-reading the current-state page (top of the lab
     notes) and CLAUDE.md and ends by saving (2). Keep its prompt matching the current-state page.
  2. Upload the lab notes and any new or changed tools to the Drive folder every hour, every time the owner sends "report",
     and right after any important result or decision. Push tested code to the work branch as soon as it passes its tests,
     even when it's switched off. Write lasting decisions and rules into CLAUDE.md right away (e.g. the owner's choices about
     what ships).
  3. Keep a "current state" page at the top of the lab notes: what's running, latest results, decisions and why, things
     tried that didn't work and why, open questions, next steps, how to restart everything after a machine restart. Keep a
     dated decision log (the owner's choices and Claude's, with reasons). Write the important part of the owner's questions
     and instructions into the notes or CLAUDE.md, in their own words where it matters. Update the current-state page
     before and after context compaction; after compacting, re-read it and CLAUDE.md and check nothing is missing.
  4. Everything that can't be recreated goes to Drive: the owner's recordings and PDFs, answer keys, transcriptions, trained
     piano-sound models, Audiveris patches. The Drive connector takes about 7.5 MB a file. **Readings bundle (owner,
     2026-12-13):** "split it into two files, each under the size limit ... Put my readings and transcriptions (Schumann,
     Encourage One Another) in one file and the public test scans' readings in the other. Keep doing it this way whenever
     the bundle grows past the limit, and tell me if a single file is ever too big to split." (S/save.sh does it:
     lab-readings-owner, lab-readings-public, each split again into -1, -2, ... past the limit.)
  5. Keep working memory lean: big logs and outputs go to files; only the summary lines in chat. Write results into the notes
     as they come.
  6. Quality stays the same: test on the big public set and the owner's recordings; ship only what helps on both.
- **Learned piano sound: license approved (owner's decision, 2026-12-12):** "I approve using the learned piano sound
  trained on MAESTRO, under its license (CC BY-NC-SA 4.0)." Conditions: credit MAESTRO on the app's open-source page and
  in Settings → About → open-source licenses (the dataset name, Google, and the paper: Hawthorne et al., 2019); the model
  file (`engine/lrefmodel.js`) carries the same license, stated at its top; **ScoreAtlas stays free with no ads while the
  learned sound is in the app: if the owner ever wants to charge for the app or add paid features, remind them first**
  (the model would then have to be retrained on other recordings or removed). This approves the license only: ship the
  learned sound only once it passes the usual bar (synthetic suites unchanged, better on the big public set, not worse on
  the owner's recordings), with the best setting by those tests (pure or a mix, with or without the repeat-twins rule and
  trackRatio 0.45).
- The repository is public: never commit the owner's sheet music or recordings.
