# Option 1: Transkun notes on the iPad (design)

## Why

Following by notes (1.2) listens with Basic Pitch. The deep research (2026-12-11) showed that a stronger transcriber,
Transkun 2.0 (MIT, 13.6M parameters), finds the right place far more often: one 2.5 s search was right 76–85% of the
time with its notes against 68–70% with Basic Pitch and 54–61% with sound alone, and a follower driven by its notes
reached about 80% on the owner's memos (64.6% today). Transkun needs 16 s of sound for each look and is heavy (2.4 s
for 16 s on 4 server cores), so it only fits on the iPad app, where the Neural Engine can run it. The owner chose this
as the step after 1.2, and won't upload to the App Store until it's done.

## Goals

- In the iPad app, "Listen for notes (beta)" listens with Transkun when the device can keep up; the web app keeps
  Basic Pitch.
- The same adaptive pace as 1.2 (normal, bursts when lost, a ceiling from the measured speed, back off when behind,
  sound only when too slow).
- Measured on the memos with the shipped code before it's offered to the owner.

## Non-goals

- Transkun in the web app (too slow without the Neural Engine).
- Velocity, pedal, exact offsets (not needed for following).
- Training or changing Transkun.

## Approaches considered

1. **ONNX Runtime with its Core ML execution provider** (first choice): the network exported to ONNX here and checked
   against PyTorch (largest difference 0.003%). Dropped while building: ONNX Runtime publishes its iOS library for
   CocoaPods only (no Swift package could be found), and a CocoaPods dependency would change the Xcode project, which
   must stay the owner's.
2. **Core ML directly** (chosen): the network converted with coremltools 9 (runs on Linux) to an ML Program
   (iOS 15, fp16 inside, fp32 outputs), run by Apple's own Core ML (Neural Engine/GPU/CPU, `computeUnits = .all`);
   no third-party library. The parts Core ML handles badly stay out of the model: the FFT front end (inside the model
   it became a 94 MB DFT matrix) runs on the CPU with Accelerate (vDSP), and the score matrix (values up to 5e4,
   beyond fp16) is formed in fp32 with BLAS. Core ML can't run in this container, so the converted network was
   checked another way: the fp16 network gave the same onsets as fp32 on six memo clips; the front end and decoder are
   checked against Transkun's in JS (`engine/transkun.js`), and the Swift is a line-by-line copy of that JS.
3. Transkun in the web view (onnxruntime-web, WASM/WebGPU): CPU only on most iPads; several seconds per look.

## Design

- **Front end** (`engine/transkun.js` `features`, the same in Swift): 16 s of 44.1 kHz audio → 691 frames (hop 1024,
  window 4096) → gain normalization, six windows (Hann and five learned), power spectrum, 229 mel bands, log; the
  window and mel tables are exported to `transkun-front.bin`. Matches Transkun's own to 1e-6.
- **Network** (`tools/transkun_export.py` → `transkun.mlpackage`, 29 MB): mel features `[1, 691, 229, 6]` → the
  transformer backbone and the interval scorer's q, k and diagonal for the 88 keys. Pedals, velocity and offset heads
  are left out.
- **Decoder** (`engine/transkun.js`, reference; the same in Swift): Transkun's semi-Markov Viterbi per key over those
  scores; a note is an interval that doesn't start at the clip's first frame; time = begin frame × 1024/44100 s.
  Checked identical to Transkun's own decoding on all 88 keys of a real clip.
- **iPad plugin** (`native/plugins/transkun/`, a local Capacitor plugin with a Swift package, so `npx cap sync` wires
  it in and `project.pbxproj` stays untouched): the model and tables as package resources; `start()` compiles and loads the
  model (once; kept in Application Support) and runs it twice on silence, `push({ samples })` adds base64 16-bit samples at 44.1 kHz to a 16 s ring, `listen()`
  runs the model on the last 16 s and the decoder and returns `{ notes: [t, midi, dur, …], end, seconds }`
  (t from the clip's start, end = the clip's end on the sample count), `reset()`.
- **Web side** (`notelisten.js`): a Transkun backend chosen when the app runs natively and the plugin answers; the
  microphone's samples resampled to 44.1 kHz and pushed in blocks; each look takes notes from [cut, end − trim) and
  hands them to the follower exactly like 1.2. The pace's run time is the plugin's own measure.
- **Follower**: the 1.2 note belief and rules, with settings tuned on the memos for Transkun's notes (`notes` settings
  may get a Transkun set).
- **Measure**: the memos through the engine with Transkun's notes (whole-file notes late by the look's delay, and a
  live-like file made clip by clip from the exported model), against 1.2 with Basic Pitch and sound alone; synthetic
  suites unchanged.

## Left to the builder

The trim and the settings tuned on the memos. (Decided while building: fp16 network, fp32 outputs.)

## Constraints

The repository is public: no recordings, transcriptions or scores derived from the owner's files. Never edit
`project.pbxproj`. Synthetic suites must stay unchanged. Transkun's MIT license goes in the app's open-source
licenses.
