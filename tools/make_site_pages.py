"""Builds the website's document pages (privacy, support, terms, open source, 404) from the texts below, with the
site's header and footer. Run after changing a text:  python3 tools/make_site_pages.py
The privacy policy and support page are also written to the app's own copies (../privacy.html, ../support.html), so
the app, the App Store listing and the website always say the same thing."""
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HERE = os.path.join(ROOT, "site")
EMAIL = "heart.of.Eitanium@gmail.com"  # published at the owner's request
UPDATED = "December 2026"

def site_page(title, desc, body, eyebrow="ScoreAtlas"):
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{title}</title>
<meta name="description" content="{desc}">
<meta name="theme-color" content="#14110e">
<meta name="apple-itunes-app" content="app-id=6844851225">
<link rel="icon" href="favicon.png">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<link rel="stylesheet" href="site.css">
</head>
<body>
<header class="top solid">
  <div class="wrap">
    <a class="brand" href="./"><img src="img/icon-192.png" alt="" width="36" height="36">ScoreAtlas</a>
    <nav aria-label="Site"><a href="./#features">Features</a><a href="support.html">Support</a><a class="pill" href="https://apps.apple.com/us/app/scoreatlas/id6844851225">Get the app</a></nav>
  </div>
</header>
<div class="docpage">
<main class="doc">
<p class="eyebrow">{eyebrow}</p>
{body}
</main>
</div>
<footer>
  <div class="wrap">
    <a class="brand" href="./"><img src="img/icon-192.png" alt="" width="30" height="30">ScoreAtlas</a>
    <nav aria-label="More"><a href="privacy.html">Privacy</a><a href="support.html">Support</a><a href="terms.html">Terms</a><a href="open-source.html">Open source</a></nav>
    <small>© 2026 Ethan Chen</small>
  </div>
</footer>
</body>
</html>
"""

def app_page(title, body, eyebrow="ScoreAtlas"):
    """The app's own copy (styled by doc.css, as before)"""
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<link rel="stylesheet" href="vendor/fonts/fonts.css">
<link rel="stylesheet" href="doc.css">
</head>
<body>
<main class="doc">
<p class="eyebrow">{eyebrow}</p>
{body}
</main>
</body>
</html>
"""

PRIVACY = f"""<h1>Privacy Policy</h1>
<p class="updated">Last updated: {UPDATED}</p>
<p>ScoreAtlas is made by Ethan Chen.</p>
<p class="short"><b>In short:</b> your music, recordings and markings stay on your iPad. The only time anything leaves it is when you
ask ScoreAtlas to read the music in a PDF: then that PDF goes to ScoreAtlas's own reader, which deletes it as soon as the notes
are read. No account, no ads, no tracking.</p>

<h2>What the app keeps, and where</h2>
<p>ScoreAtlas stores the following only on your device, in the app's own storage:</p>
<ul>
<li>the PDFs you open (your library) and your setlists;</li>
<li>sheet music (MusicXML), whether you added it or ScoreAtlas read it for you, and what the app learns when you teach it a piece
or from your playing (a description of how passages sounded, not a recording), including notes it corrected from your playing;</li>
<li>your Apple Pencil markings;</li>
<li>summaries of your practice sessions (which bars you played, tempo, hesitations, notes checked) and where you last stopped;</li>
<li>recordings you chose to keep (Keep this take);</li>
<li>your settings.</li>
</ul>
<p>Deleting a piece from the library deletes what the app kept about it; deleting the app deletes everything.</p>

<h2>Reading the music in a PDF</h2>
<p>When you tap <b>Read the music for me</b> (or allow ScoreAtlas to read PDFs as you add them), the app sends that PDF over a
secure (HTTPS) connection to ScoreAtlas's reader at api.atlas619.com, a server run by ScoreAtlas, where the open-source program
Audiveris reads the notes. Then:</p>
<ul>
<li>the PDF is deleted from the server as soon as it has been read, and the sheet music as soon as the app has fetched it
(anything left over is deleted within an hour, for example if the app was closed);</li>
<li>nothing is kept, looked at, shared or used for anything else, and nothing is used to train any software;</li>
<li>the request carries no name, account or contact information. The app sends a random number made on your iPad, and the
server sees your internet address as every website does; both are used only to keep anyone from overloading the reader (a daily
limit), are not stored with the file, and are forgotten at the end of the day.</li>
</ul>
<h2>Reading the bar numbers on your pages</h2>
<p>When ScoreAtlas reads the music in a PDF for you (to check the reader's bars against the numbers printed on the pages), when
the notes come from a cleaner copy laid out differently from your PDF, or when you tap <b>Read them from my pages</b> in Sheet
music options, the app reads the bar numbers printed on your own pages to match the bars to them. It sends only small
pictures of the corner where each line of music starts (a few centimeters, where the bar number is printed), never the whole
page, to the same reader, which reads the digits and deletes the pictures at once. The same rules apply: nothing is kept,
and the daily limit counts the request the same way.</p>
<p>The server keeps no record of what was read. Reading is never done without you asking for it.</p>

<h2>The microphone</h2>
<p>ScoreAtlas uses the microphone only while you have Follow or Teach turned on (or the microphone check), to follow your playing
and turn the pages. The sound is analyzed on your iPad as you play and never sent anywhere. The most recent session is kept in the
device's memory so you can listen back to it or check your notes (the note recognition runs on your iPad too), and is discarded
when you start a new session or close the app, unless you tap Keep this take: then it is saved on your iPad until you delete it.
Recordings leave your iPad only when you share one yourself.</p>

<h2>No accounts, ads or tracking</h2>
<p>There is no sign-in. ScoreAtlas contains no advertising, no analytics and no third-party tracking, and it does not sell or
share personal information of any kind. This website sets no cookies and uses no analytics.</p>

<h2>Network use</h2>
<p>Apart from reading PDFs as described above, the app works without an internet connection. On the website version, when online,
it may download its own updated files. These requests contain no information about you or your music.</p>

<h2>Children</h2>
<p>ScoreAtlas is suitable for all ages and collects no personal information from anyone, including children.</p>

<h2>Changes</h2>
<p>If this policy ever changes, the new version will be posted on this page with a new date.</p>

<h2>Contact</h2>
<p>Questions? Email Ethan Chen at <a href="mailto:{EMAIL}">{EMAIL}</a>, or open an issue at
<a href="https://github.com/GodIsGood-code/ScoreAtlas/issues">github.com/GodIsGood-code/ScoreAtlas/issues</a>.</p>
"""

SUPPORT = f"""<h1>Support</h1>
<p>ScoreAtlas shows your sheet music on iPad and turns the pages by listening to you play. Get it free on the
<a href="https://apps.apple.com/us/app/scoreatlas/id6844851225">App Store</a>. Inside the app, tap View and then Help for a full guide.</p>

<h2>Common questions</h2>
<details><summary>How do I get a piece ready to follow?</summary>
<p>Add its PDF (Library → Add music). ScoreAtlas offers to read the music for you: tap Read the music. In a minute or two the
sheet music is added and Follow is ready. You can keep using the app meanwhile, or close it: the reading carries on and is added
the next time you open the piece.</p></details>
<details><summary>The reading failed. Why, and what can I do?</summary>
<p>When a reading fails, the app says why (tap <b>What can I do?</b> under Piece for the full guide):</p>
<ul>
<li><b>No staff lines found on a page:</b> a cover, title or text page, a photo, or a very faint scan. Take non-music pages
out with Edit pages and try again; scan faint pages darker.</li>
<li><b>Staff lines too small or blurry:</b> a low-resolution scan or a distant phone photo. Scan at 300 dpi, fill the page
with the music, keep it flat and straight.</li>
<li><b>The reader got stuck on a page:</b> handwriting, stamps or stickers over the music, or a curled page. A cleaner copy
usually works, or take that page out.</li>
<li><b>Took too long:</b> a very long or dense score. Read one movement at a time (Edit pages → Save as a copy).</li>
</ul>
<p><b>Try a cleaner copy:</b> pick a sharper scan or a clean edition of the same music (IMSLP has free public-domain
editions of most classical pieces). Your own pages and markings stay on screen; only the notes come from the cleaner copy.
If its pages are laid out differently, the app reads the bar numbers printed on your pages to match the bars to them, and
shows each page's corner so you can check. Or add a MusicXML file, or Teach the piece: play it once while turning the pages yourself.</p></details>
<details><summary>Follow gets lost in some places.</summary>
<p>The reader can misread a few bars on a difficult scan. If it loses you, press and hold the bar you're playing for half
a second and it carries on from there; turning to the page you're on yourself also helps. A cleaner copy (Piece → Sheet
music options → Read the notes again from a cleaner copy) usually helps; Teach is the backup for pieces that won't read
well. With Learn from my playing on (Settings), the app looks back over each session and keeps the passages it is sure
of, so following gets better where you practice. Settings → Turn pages earlier or later adjusts the timing.</p></details>
<details><summary>The app doesn't turn pages when I play.</summary>
<p>Each piece needs its sheet music (read by ScoreAtlas, or a MusicXML file you add) or one taught playthrough. Tap Piece to
see which it has. Then tap Follow and play.</p></details>
<details><summary>The microphone doesn't work.</summary>
<p>Open the iPad's Settings, find ScoreAtlas (or Safari, if you use the website), and allow the microphone. Then try Help →
Check the microphone and the pedal: the note names should light up as you play.</p></details>
<details><summary>Pages turn too early or too late for me.</summary>
<p>Open Settings in the app and move Turn pages earlier or later.</p></details>
<details><summary>I already have the sheet music as a file.</summary>
<p>Add it with its PDF (Library → Add music, pick both), or open the piece and tap Piece → Add sheet music. MusicXML files
(.mxl, .musicxml) from MuseScore, Audiveris, Sibelius, Finale or Dorico work.</p></details>
<details><summary>Does my music leave my iPad?</summary>
<p>Only when ScoreAtlas reads the music in a PDF for you: the PDF goes to ScoreAtlas's reader and is deleted as soon as it has
been read (and, to match the bars to your pages, small pictures of where the bar numbers are printed). Everything
else stays on your device. See the <a href="privacy.html">privacy policy</a>.</p></details>

<h2>Contact</h2>
<p>Found a problem or have an idea? Email Ethan Chen at <a href="mailto:{EMAIL}">{EMAIL}</a>, or open an issue at
<a href="https://github.com/GodIsGood-code/ScoreAtlas/issues">github.com/GodIsGood-code/ScoreAtlas/issues</a>.</p>
"""

TERMS = f"""<h1>Terms of Use</h1>
<p class="updated">Last updated: {UPDATED}</p>
<p>ScoreAtlas is free. By using the app or its music reader you agree to these few terms.</p>
<h2>Your music</h2>
<p>Use ScoreAtlas with music you have the right to use: music you bought, own, wrote, or that is in the public domain. ScoreAtlas
reads a PDF only to give you its notes for your own practice and performance; it doesn't keep, publish or share your files.</p>
<h2>The music reader</h2>
<p>The reader is offered as is, for personal use, with daily limits so it stays available to everyone. Please don't use it in
bulk, automate it, or use it for anything other than ScoreAtlas. Readings can contain mistakes; check important passages.</p>
<h2>No warranty</h2>
<p>ScoreAtlas is provided as is, without warranty of any kind. Page turns, readings and note checks are done by software and
can be wrong, so keep your own copy of the music close at hand when it matters, such as on stage. To the extent the law allows,
the maker of ScoreAtlas isn't liable for any loss from using it.</p>
<h2>Changes</h2>
<p>These terms may be updated; the new version will be posted here with a new date.</p>
<h2>Contact</h2>
<p><a href="mailto:{EMAIL}">{EMAIL}</a></p>
"""

OPEN_SOURCE = """<h1>Open source</h1>
<p>ScoreAtlas's own code is public at <a href="https://github.com/GodIsGood-code/ScoreAtlas">github.com/GodIsGood-code/ScoreAtlas</a>.
It is built on the following open-source software, with thanks.</p>
<h2>The music reader: Audiveris</h2>
<p>ScoreAtlas's reader (api.atlas619.com) runs <a href="https://github.com/Audiveris/audiveris">Audiveris</a> 5.9.0, an
optical music recognition program by Hervé Bitteur and contributors, licensed under the
<a href="https://www.gnu.org/licenses/agpl-3.0.html">GNU Affero General Public License, version 3</a>. Its complete source code is
at <a href="https://github.com/Audiveris/audiveris/tree/5.9.0">github.com/Audiveris/audiveris (tag 5.9.0)</a>. ScoreAtlas uses it
as a separate program, built with a few changes of ours: one optional library Audiveris doesn't use for exporting
is left out, a one-line fix stops a crash on some tempo markings (in <code>MetronomeInter.java</code>; it made a whole PDF fail to
read), and our fixes to how it reads scans (octave lines, crashes that stopped a page, the other pages kept when one page
fails, beams, notes on ledger lines, key signatures with closely packed flats, clefs in the middle of a line, chords that
were left out of the export). Each fix is a patch file in
<a href="https://github.com/GodIsGood-code/ScoreAtlas/tree/main/server/audiveris-patches">server/audiveris-patches</a>, saying what it
changes and why: the source of our build is Audiveris 5.9.0 plus those files, under the same license. Before Audiveris reads a PDF, ScoreAtlas's own code straightens curved pages and evens out their contrast (scans of bound
books often have bent staff lines); the program itself is unchanged by that. Exactly how the reader is built and run (the
build recipe, Docker image and the small service around it) is public in
<a href="https://github.com/GodIsGood-code/ScoreAtlas/tree/main/server">ScoreAtlas's server folder</a>. Its text recognition uses
<a href="https://github.com/tesseract-ocr/tesseract">Tesseract</a> language data (Apache 2.0), and the bar numbers printed on your
pages are read by the Tesseract program itself (Apache 2.0, the Ubuntu package).</p>
<h2>In the app</h2>
<ul>
<li><a href="https://github.com/mozilla/pdf.js">PDF.js</a>: shows PDFs. Apache 2.0.</li>
<li><a href="https://github.com/Hopding/pdf-lib">pdf-lib</a>: edits pages and builds marked-up PDFs. MIT.</li>
<li><a href="https://github.com/tensorflow/tfjs">TensorFlow.js</a> and <a href="https://github.com/spotify/basic-pitch-ts">Basic Pitch</a>:
hear the notes for Check my notes, on the device. Apache 2.0.</li>
<li><a href="https://github.com/Yujia-Yan/Transkun">Transkun</a> (Yujia Yan): hears the notes for Listen for notes in the iPad app,
on the iPad's AI chip. MIT.</li>
<li><a href="https://github.com/101arrowz/fflate">fflate</a>: unzips sheet music files. MIT.</li>
<li><a href="https://capacitorjs.com">Capacitor</a>: the iPad app around the web app. MIT.</li>
<li>Typefaces: Atkinson Hyperlegible, Fraunces and IBM Plex Mono. SIL Open Font License.</li>
</ul>
<p>Their license texts are in the app's <a href="https://github.com/GodIsGood-code/ScoreAtlas/tree/main/vendor">vendor folder</a>.</p>
"""

NOT_FOUND = """<h1>Page not found</h1>
<p>That page isn't here. <a href="./">Go to the ScoreAtlas home page</a>.</p>
"""

pages = {
    "privacy.html": ("ScoreAtlas Privacy Policy", "How ScoreAtlas handles your music: it stays on your iPad.", PRIVACY),
    "support.html": ("ScoreAtlas Support", "Help with ScoreAtlas, the iPad sheet music app that turns its own pages.", SUPPORT),
    "terms.html": ("ScoreAtlas Terms of Use", "The terms for using ScoreAtlas and its music reader.", TERMS),
    "open-source.html": ("ScoreAtlas Open Source", "The open-source software ScoreAtlas is built on, including Audiveris.", OPEN_SOURCE),
    "404.html": ("Page not found · ScoreAtlas", "Page not found.", NOT_FOUND),
}
for name, (title, desc, body) in pages.items():
    with open(os.path.join(HERE, name), "w") as f:
        f.write(site_page(title, desc, body))
# the app's own copies (the website's links are relative, so point them at atlas619.com)
for name, title, body in (("privacy.html", "ScoreAtlas Privacy Policy", PRIVACY), ("support.html", "ScoreAtlas Support", SUPPORT)):
    with open(os.path.join(ROOT, name), "w") as f:
        f.write(app_page(title, body.replace('href="privacy.html"', 'href="https://atlas619.com/privacy.html"')))
print("pages written")
