# Transkun on the iPad Implementation Plan

> **For agentic workers:** executed natively (Claude implements each task in the session; the owner tests on the iPad).
> Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In the iPad app, "Listen for notes (beta)" listens with Transkun (Neural Engine through Core ML) and the
follower uses its notes.

**Architecture:** Transkun's network converted to Core ML → a local Capacitor plugin (Swift: front end with vDSP,
Core ML network, scores with BLAS, Viterbi) that keeps 16 s of sound and returns notes per look → `notelisten.js` Transkun backend → the 1.2 follower.

**Tech Stack:** PyTorch/coremltools 9 (export, here only), Core ML and Accelerate, Capacitor 8 plugin (SPM), plain ES modules.

**Spec:** `docs/superpowers/specs/2026-12-11-transkun-on-ipad-design.md`

## Global Constraints

- Never commit the owner's recordings or anything derived from them (scores, notes, transcriptions).
- Never edit `native/ios/App/App.xcodeproj/project.pbxproj`.
- Synthetic suites unchanged: engine 24/24, practice 44/45 31/32 0 stray, sections all pass, rondo 42/42, score-eval 34.
- Judge on all four memos (old, parts 1 and 2, new), never one half.
- Library versions at least two weeks old.

## Review Focus

- The plugin isn't there (web app, older build): Basic Pitch as in 1.2, no error.
- The model fails to load: Basic Pitch; if a look is too slow: sound only, with the status line (1.2's NotePace).
- The microphone's rate isn't 44.1 kHz (48 kHz on iPads): resampled before pushing.
- A look takes longer than the interval: the pace backs off (1.2's NotePace), never queues looks.
- Fewer than 16 s heard so far: the clip is padded with silence at its start; no notes before the start are invented.

---

### Task 1: Export and decoder

**Files:** Create `tools/transkun_export.py`, `engine/transkun.js`, `tests/transkun-unit.js`.

- [ ] Export to Core ML (attention written out, front end kept out of the model, fp16 inside, fp32 outputs); the
      front end in JS matches Transkun's; fp16 onsets equal fp32's on memo clips (scratchpad).
- [ ] `viterbi(S, T, offset)`, `decodeNotes(S, T)` per the spec; identical to Transkun's decoding on a real clip
      (checked in the scratchpad, not committed).
- [ ] `tests/transkun-unit.js`: hand-made scores (one long note, a single-frame note, two notes on one key, a note
      from frame 0 left out, ties pick the skip).
- [ ] Commit.

### Task 2: Measure on the memos

- [ ] `shipn` with Transkun's whole-file notes (TK=1) at the realistic delay and pace; tune the notes settings for them.
- [ ] A live-like notes file for the old memo, clip by clip with Transkun's network (PyTorch or the ONNX copy) and
      `decodeNotes` (onsets in [cut, end − trim)); compare with the whole-file notes.
- [ ] Ship the tuned settings (a Transkun set if they differ from Basic Pitch's), synthetic suites unchanged.

### Task 3: iPad plugin

**Files:** Create `native/plugins/transkun/` (`package.json`, `Package.swift`, `Sources/TranskunPlugin/*.swift`,
`Sources/TranskunPlugin/Resources/transkun.mlpackage`, `transkun-front.bin`), modify `native/package.json` (file dependency).

- [ ] Swift: model compile and load, ring buffer, front end (vDSP, checked against a direct DFT at start), `listen()` running the model and the decoder
      (a line-by-line copy of `engine/transkun.js`), timing.
- [ ] `npm install && npm run build` in `native/`: `CapApp-SPM/Package.swift` lists the plugin; nothing else changes
      outside `native/plugins/` and `public/`.
- [ ] Commit.

### Task 4: Web side and tests

**Files:** Modify `notelisten.js`, `app.js` (backend choice, status words), `index.html` (setting's small text),
`tests/native-sim.cjs` (a stand-in plugin answering with notes), licenses.

- [ ] Transkun backend in `NoteListener` (resample to 44.1 kHz, push blocks, look by pace, notes from [cut, end − trim)).
- [ ] native-sim: the stand-in plugin's notes reach the follower; without the plugin, Basic Pitch is used.
- [ ] All suites; commit and push; CLAUDE.md status; report with the owner's iPad steps.
