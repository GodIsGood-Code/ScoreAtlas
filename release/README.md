# Getting ScoreAtlas onto the App Store

Everything written so far for the release, and what's left. The app will launch free.

## Ready

- `app-store.md`: name, subtitle, description, promotional text, keywords, category, age rating, what's new, the
  microphone permission text, the App Privacy answers (since 0.6: User Content, not linked to you, for the reader),
  notes for Apple's reviewer and a list of the screenshots. All within Apple's length limits.
- Screenshots: `screenshots/` (10, iPad 13-inch size), made by `tools/make_screenshots.cjs` from the sample music and a
  public-domain Chopin edition.
- Website (live): https://atlas619.com, with privacy (https://atlas619.com/privacy.html), support,
  terms and open-source pages (`site/`, pages written by `tools/make_site_pages.py`; the app's own `privacy.html` and
  `support.html` are written from the same texts).
- The music reader: `server/` (Audiveris on the rented server; owner's steps in `server/README.md`).
- In the app: a first-launch tour, Settings (page-turn timing, highlight, tap to turn, appearance, open-source
  licenses) and Help; no test labels or version tag in the top bar; Check my notes marked Beta.
- Accessibility: `tests/a11y.cjs` (axe-core, WCAG 2.1 A and AA) passes on every main screen, light and dark.
- Speed: `tests/speed.cjs` with the CPU slowed 4x and 6x (a stand-in for older iPads): listening keeps up, page turns
  under 0.15 s, first launch with the sample ready in about 8–13 s.
- App icons: `icons/`, including `icon-1024.png` for the App Store (no transparency), drawn from `icons/logo.svg` by `tools/make_icons.cjs`,
  which also fills the iPad app's icon and launch screen.

## Still to do

0. ~~The server and the domain~~: done (Hetzner CX23 in Helsinki, atlas619.com at Cloudflare), checked live.
1. ~~Apple Developer account~~: done.
2. **Try the packaged app on the iPad** (`native/README.md`: GitHub Desktop, open `native/ios/App/App.xcodeproj`,
   pick the team, Run). Check: the microphone permission prompt, the Bluetooth pedal, Apple Pencil, pinch to zoom,
   opening PDFs and MusicXML from Files and AirDrop, Check my notes (speed on the iPad's graphics chip), Hear the
   music, Edit pages, holding a bar (I'm here), talking while following, and that the library survives restarts.
3. ~~Set the version to 1.0~~: done (Info.plist 1.0, **build 18**, 2026-12-04: following keeps several guesses alive;
   Settings → About says 1.0). Builds 16 and 17, uploaded earlier as 1.0, were renumbered 0.8.0.2 and 0.8.0.3
   (pre-launch); build 18 replaces them as 1.0: in App Store Connect, pick build 18 for version 1.0 (if 16 or 17 is
   already waiting for review, remove it from review first). If App Store Connect has a draft version with another
   number (1.0.1, 1.1, 1.2), change its number to 1.0 there (or delete it) before attaching the build.
4. ~~Fill in App Store Connect~~: done (2026-12-08/09; build 18 uploaded from Terminal with `xcodebuild -exportArchive`
   because Distribute App did nothing). For the record: create the app (bundle ID `com.atlas619.scoreatlas.app`), paste the texts from
   `app-store.md`, upload the 10 screenshots from `screenshots/` (in the order listed in `app-store.md`), answer the privacy (see `app-store.md`) and age (4+)
   questions, set the price to Free, upload the build from Xcode (Product →
   Archive → Distribute App), and submit for review (usually a day or two).
5. **Optional: TestFlight** first, to let a friend or teacher try the build before the public release.
6. **The server must be running** during Apple's review (the reviewer may try Read the music).
7. Done (2026-12-09): live at https://apps.apple.com/us/app/scoreatlas/id6844851225; the website, support page and
   README link to it.
8. The Mac helper (`mac/`) is no longer needed now that the app reads music itself; it stays in the project but is no
   longer mentioned in the app or the support page.

## Done since the groundwork

- Backup and restore (Settings → Backup), and sharing a setlist with its music (versions 0.4.2 and 0.5.1).
- Wrong-note detection (0.5), trouble spots, hands separately, hear the music, page tools, stamps and text notes
  (0.5.1); pinch to zoom and kept takes (0.5.2).
- Launch polish (0.5.4.2): What's new and the version tag removed, Beta label, licenses in Settings, accessibility
  fixes, the sample's sheet music fixed (its bar boxes were wrong), speed check, final texts and screenshots.
- Read the music for me (0.6): the reading server (`server/`, Audiveris 5.9.0 in Docker, Caddy HTTPS, setup and
  self-updating scripts), the app side (`reader.js`: permission card, progress in the Piece panel and library, sheet
  music added when ready, carries on after a restart), the website (`site/`), privacy/support/terms/open-source
  pages, app ID `com.atlas619.scoreatlas.app`.
- Readings of hard scans and printed bar numbers (0.6.2): the server straightens curved pages and evens out the ink
  before reading; the app reads the bar numbers printed on the pianist's pages; pages turn during rests at a page's end.
- Following (0.7–0.8): Learn from my playing, talking ignored, I'm here (hold a bar), picking up where you left off,
  run-throughs, misread notes corrected from your playing (strictly); pencil marks taken out before reading.
- 0.8.0.2–0.8.0.3: calibration (tried in 0.8) removed; fixes from a whole practice session (rest turns on two-piano
  scores, stuck following, boxes on badly read pages).
- 1.2 (next upload, build 22; send this instead of builds 19–21 if they weren't sent): following by notes (Settings →
  Listen for notes, beta): in the iPad app Transkun (MIT) listens on the Neural Engine through Core ML (the app's own
  plugin, `native/plugins/transkun`: Xcode fetches nothing new, the model is inside it); in Safari Basic Pitch. The
  first time Follow listens for notes, Core ML prepares the model for the iPad (a few seconds, once).
- 1.1.2 (build 21; builds 19 (1.1) and 20 (1.1.1) only if they weren't sent: send 1.1.2 instead): what it
  learned from your playing can now overrule the tracker when they clearly disagree (finding the pianist again after a
  restart in a passage practiced before).
- 1.1.1 (build 20): a scroll bar under the music
  for long pieces (slide along it: a picture of each page with its bars and bookmarks; let go to go there).
- 1.1 (build 19): Learn from my playing looks back over each session with hindsight and keeps the
  passages it is sure of; following then listens for the pianist's own playing there beside the sheet music (on the
  owner's Schumann recordings about +1 to +4 points of the right bar, more with more practice recorded).
- 1.0 (build 18, live): following keeps several guesses about where you are alive and moves only when one
  clearly wins (on a 43-minute practice recording the right bar 58.7% → about 65% of the time), and every document checked
  against the app.
