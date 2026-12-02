// Lays out the calibration exercise (tools/make_calibration.py) as a Letter-size PDF: samples/calibration.pdf
//   node tools/make_calibration_pdf.cjs
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
const svg = fs.readFileSync(path.join(root, 'samples/calibration-pages/page1.svg'), 'utf8');
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@page { size: Letter; margin: 0 }
body { margin: 0; font-family: "DejaVu Serif", "Liberation Serif", serif; color: #111 }
.pg { width: 8.5in; height: 11in; box-sizing: border-box; padding: 0.6in 0.6in 0.5in; position: relative }
h1 { font-size: 22pt; font-weight: normal; text-align: center; margin: 0 0 4pt }
.sub { text-align: center; font-style: italic; color: #333; font-size: 11pt; margin-bottom: 14pt }
ol { font-size: 11pt; line-height: 1.45; margin: 0 0 14pt 0; padding-left: 20pt }
.music svg { width: 100%; height: auto; display: block }
footer { position: absolute; bottom: 0.4in; left: 0; right: 0; text-align: center; font-size: 9pt; color: #555 }
</style></head><body><section class="pg">
<h1>Calibrating ScoreAtlas to your piano</h1>
<div class="sub">About a minute and a half · play at your usual practice spot, with the iPad where it usually is</div>
<ol>
<li>In ScoreAtlas, open <b>Calibrate to my piano</b> and tap <b>Start</b>.</li>
<li>Play the chromatic scale slowly, every key, one note a beat, each held its whole beat, at your usual loudness.</li>
<li>Play the four chords with the pedal, as you usually would, then tap <b>Done</b>.</li>
</ol>
<div class="music">${svg}</div>
<footer>ScoreAtlas · calibration</footer></section></body></html>`;
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.setContent(html, { waitUntil: 'load' });
  await p.pdf({ path: path.join(root, 'samples/calibration.pdf'), format: 'Letter', printBackground: true });
  await p.setViewportSize({ width: 816, height: 1056 });
  await p.screenshot({ path: '/tmp/claude-0/-home-user/f106d5c3-cf90-5c17-8084-38c3c9ff74f7/scratchpad/calibration.png', fullPage: true });
  await b.close();
  console.log('samples/calibration.pdf');
})();
