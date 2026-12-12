# Daily maintenance log

Read by the daily maintenance task ("ScoreAtlas daily maintenance") at the start of every run, and added to at the end
of every run with a few dated lines. The repository is public: no names, email addresses, sheet music, recordings or
anything personal here. Only versions, numbers, pass/fail, and decisions.

## Decisions that carry over

- **Audiveris: don't test again any tag listed here.** Only test a plain release tag newer than the newest one listed.
  - 5.11.0 (and 5.10.x): **not switching** (owner's decision, confirmed 2026-11-30). Tested 2026-11-30 against 5.9.0:
    same bar counts on the Étude (84/84), Warm-ups (55/64), aba_repeat/aba_dc/aba_rondo and fixture aba_dc (all exact);
    phone scan-test 32 vs 33 of 48 (worse); score-eval 34/34 and rondo 42/42 both; time about the same.
  - Notes for whoever tests the next release: 5.11.0 already guards the MetronomeInter crash (the Dockerfile's perl
    patch could be dropped); its `app/build.gradle` lists jai-core as `"javax.media:jai-core:1.1.3",`, so the
    Dockerfile's jai-core `sed` would need changing. In the cloud sandbox, Maven Central refuses some files (404): a
    Gradle init script in `~/.gradle/init.d/` adding `https://maven-central.storage-download.googleapis.com/maven2/`
    as a repository fixes the build.
- **Reader version 8** since 2026-12-01 (pages have pencil marks taken out before Audiveris reads them). Checked live
  that day: Warm-ups 59 of 64 bars in 57 s, same as before.
- **App version 1.0** is what goes to the App Store: **build 18** (2026-12-04, following keeps several guesses alive).
  The builds called 1.0 (16) and 1.0.0.1 (17) before it were renumbered 0.8.0.2 and 0.8.0.3 (pre-launch), like the
  earlier pre-launch builds on 2026-12-02. Calibration was removed from the app.
- **Test environment:** `tests/reader-server.mjs` needs `tesseract-ocr` installed (apt), or its bar-number test fails.

## Runs

### 2026-11-30
- Feedback: none. App not on the App Store yet (us, gb, ca, au, de). Gmail: nothing new from the last 26 h. Web search:
  nothing. GitHub issues/comments and Pages deploys: not checked (access refused that day).
- Server: version 7, 0.5–0.8 s, queued 0. Live Warm-ups reading 62 s, 59 of 64 bars. `/v1/numbers` → "185".
- Site and web app: all 200, www redirects.
- Tests: all pass (reader-server after installing tesseract-ocr).
- Bills: nothing new.
- Audiveris: 5.11.0 tested, not switched (see above).

### 2026-12-01
- Feedback: none. App not on the App Store yet (us, gb, ca, au, de). GitHub issues/comments: none. Gmail: nothing
  relevant in the last 26 h. Web search: nothing about this app.
- Server: version 7, 0.5 s, queued 0, reading 0. Live Warm-ups reading 68 s, 59 of 64 bars. `/v1/numbers` → "185".
- Site and web app: all 200, www redirects. Pages deploys: all succeeded.
- Tests: all pass (reader-server after installing tesseract-ocr again).
- Bills: nothing.
- Audiveris: newest release still 5.11.0 (already tested); nothing to do.

### 2026-12-02
- Feedback: none. App not on the App Store yet (us, gb, ca, au, de). GitHub issues/comments: none. Gmail: nothing
  relevant in the last 26 h. Web search: nothing about this app.
- Server: version 8, 0.5 s, queued 0, reading 0. Live Warm-ups reading 58 s, 59 of 64 bars. `/v1/numbers` → "185".
- Site and web app: all 200, www redirects. Pages deploys: all succeeded.
- Tests: all pass (reader-server after installing tesseract-ocr again).
- Bills: nothing.
- Audiveris: newest release still 5.11.0 (already tested); nothing to do.

### 2026-12-03
- Feedback: none. App not on the App Store yet (us, gb, ca, au, de). GitHub issues/comments: none. Gmail: nothing
  relevant in the last 26 h. Web search: nothing about this app.
- Server: version 8, 0.5 s, queued 0, reading 0. Live Warm-ups reading 51 s, 59 of 64 bars. `/v1/numbers` → "185".
- Site and web app: all 200, www redirects. Pages deploys: all succeeded.
- Tests: all pass (reader-server after installing tesseract-ocr again).
- Bills: nothing.
- Audiveris: newest release still 5.11.0 (already tested); nothing to do.

### 2026-12-04
- Feedback: none. App not on the App Store yet (us, gb, ca, au, de). GitHub issues/comments: none. Gmail: nothing
  relevant in the last 26 h. Web search: nothing about this app.
- Server: version 8, 0.5 s, queued 0, reading 0. Live Warm-ups reading 51 s, 59 of 64 bars. `/v1/numbers` → "185".
- Site and web app: all 200, www redirects. Pages deploys: all succeeded.
- Tests: all pass (reader-server with tesseract-ocr installed).
- Bills: nothing.
- Audiveris: newest release still 5.11.0 (already tested); nothing to do.

### 2026-12-05
- Feedback: none. App not on the App Store yet (us, gb, ca, au, de). GitHub issues/comments: none. Gmail: nothing
  relevant in the last 26 h. Web search: nothing about this app.
- Server: version 8, 0.56 s, queued 0, reading 0. Live Warm-ups reading 51 s, 59 of 64 bars. `/v1/numbers` → "185".
- Site and web app: all 200, www redirects. Pages deploys: all succeeded.
- Tests: all pass (reader-server with tesseract-ocr installed). run-tests' microphone check failed 3 times ("quiet"):
  this test machine took 5–6 s to show C · E · G and the test waited 4 s (passes with a longer wait; no listening code
  changed since it last passed). Test environment, not the app: the wait is now up to 10 s.
- Bills: nothing.
- Audiveris: newest release still 5.11.0 (already tested); nothing to do.

### 2026-12-06
- Feedback: none. App not on the App Store yet (us, gb, ca, au, de). GitHub issues/comments: none. Gmail: nothing
  relevant in the last 26 h. Web search: nothing about this app.
- Server: version 8, 0.51 s, queued 0, reading 0. Live Warm-ups reading 50 s, 59 of 64 bars. `/v1/numbers` → "185".
- Site and web app: all 200, www redirects. Pages deploys: all succeeded.
- Tests: all pass (reader-server after `apt-get update` then installing tesseract-ocr: without the update the install
  silently failed and the bar-number test read nothing).
- Bills: nothing.
- Audiveris: newest release still 5.11.0 (already tested); nothing to do.

### 2026-12-07
- Feedback: none. App not on the App Store yet (us, gb, ca, au, de). GitHub issues/comments: none. Gmail: nothing
  relevant in the last 26 h. Web search: nothing about this app.
- Server: version 8, 0.49 s, queued 0, reading 0. Live Warm-ups reading 50 s, 59 of 64 bars. `/v1/numbers` → "185".
- Site and web app: all 200, www redirects. Pages deploys: all succeeded.
- Tests: all pass (reader-server with tesseract-ocr installed after `apt-get update`).
- Bills: nothing.
- Audiveris: newest release still 5.11.0 (already tested); nothing to do.

### 2026-12-08
- Feedback: none. App not on the App Store yet (us, gb, ca, au, de). GitHub issues/comments: none. Gmail: nothing
  relevant in the last 26 h. Web search: nothing about this app.
- Server: version 8, 0.68 s, queued 0, reading 0. Live Warm-ups reading 50 s, 59 of 64 bars. `/v1/numbers` → "185".
- Site and web app: all 200, www redirects. Pages deploys: all succeeded.
- Tests: all pass (reader-server with tesseract-ocr installed after `apt-get update`).
- Bills: nothing.
- Audiveris: newest release still 5.11.0 (already tested); nothing to do.

### 2026-12-09
- Feedback: none. App not on the App Store yet (us, gb, ca, au, de; build 18 submitted for review 2026-12-09).
  GitHub issues/comments: none. Gmail: nothing relevant in the last 26 h. Web search: nothing about this app.
- Server: version 8, 0.54 s, queued 0, reading 0. Live Warm-ups reading 50 s, 59 of 64 bars. `/v1/numbers` → "185".
- Site and web app: all 200, www redirects. Pages deploys: all succeeded.
- Tests: all pass (tesseract-ocr already installed).
- Bills: nothing.
- Audiveris: newest release still 5.11.0 (already tested); nothing to do.
- Later the same day (by hand): **live on the App Store** (id6844851225, 1.0 build 18, `com.atlas619.scoreatlas.app`).
  From now on, check reviews at https://itunes.apple.com/us/rss/customerreviews/id=6844851225/sortby=mostrecent/json.
  Site: App Store buttons, Smart App Banner (`apple-itunes-app` meta) on every page. Coherence check: server 8,
  live Warm-ups 45 s, 59 of 64 bars; all pages 200. The in-app Get the iPad app / Rate ScoreAtlas buttons (Settings →
  About) reach iPad users with the next upload (build 19).

### 2026-12-10
- Feedback: none. App Store (live, 1.0): no ratings or reviews yet (us, gb, ca, au, de). The iTunes lookup by bundle ID
  sometimes answers resultCount 0 and then 1 on the next try (Apple's cache; the app is listed): retry before reporting.
  GitHub issues/comments: none. Gmail: nothing relevant in the last 26 h. Web search: nothing about this app.
- Server: version 8, 0.49 s, queued 0, reading 0. Live Warm-ups reading 50 s, 59 of 64 bars. `/v1/numbers` → "185".
- Site and web app: all 200, www redirects. Pages deploys: all succeeded.
- Tests: all pass.
- Bills: nothing.
- Audiveris: newest release still 5.11.0 (already tested); nothing to do.

### 2026-12-11
- Feedback: none. App Store (live, 1.0): no ratings or reviews yet (us, gb, ca, au, de). GitHub issues/comments: none.
  Gmail: nothing relevant in the last 26 h. Web search: nothing about this app.
- Server: version 8, 0.53 s, queued 0, reading 0. Live Warm-ups reading 51 s, 59 of 64 bars. `/v1/numbers` → "185".
- Site and web app: all 200, www redirects. Pages deploys: all succeeded.
- Tests: all pass (reader-server after installing tesseract-ocr in the fresh container).
- Bills: nothing.
- Audiveris: newest release still 5.11.0 (already tested); nothing to do.

### 2026-12-12
- Feedback: none. App Store (live, 1.0): no ratings or reviews yet (us, gb, ca, au, de). GitHub issues/comments: none.
  Gmail: nothing relevant in the last 26 h (one App Store marketing pitch, ignored). Web search: nothing about this app.
- Server: version 8, 0.43 s, queued 0, reading 0. Live Warm-ups reading 50 s, 59 of 64 bars. `/v1/numbers` → "185".
- Site and web app: all 200, www redirects. Pages deploys: all succeeded (one cancelled 2026-12-11 11:51, superseded
  by the next run seconds later: normal).
- Tests: all pass (reader-server after installing tesseract-ocr in the fresh container).
- Bills: nothing.
- Audiveris: newest release still 5.11.0 (already tested); nothing to do.
