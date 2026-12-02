// Calibrate to my piano in a real browser: a slow chromatic scale (made by the app's own synthesizer, three octaves,
// then chords) played through the fake microphone; the calibration must be learned and kept, the open piece's sheet
// music made again with it, and Forget the calibration must undo it.
//   NODE_PATH="$(npm root -g)" node tests/calibrate.cjs   (about three minutes)
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const { serve } = require('./serve.cjs');
const ROOT = path.resolve(__dirname, '..');

async function makeScale(file) {
  const { synthesize } = await import('../engine/synth.js');
  const notes = [];
  let t = 1;
  for (let m = 40; m <= 76; m++) { notes.push({ midi: m, t0: t, t1: t + 0.8 }); t += 1; }
  for (const chord of [[48, 52, 55, 60], [53, 57, 60, 65], [55, 59, 62, 67], [48, 55, 64, 72]]) { for (const m of chord) notes.push({ midi: m, t0: t, t1: t + 1.8 }); t += 2; }
  const sr = 44100, x = synthesize(notes, sr);
  const buf = Buffer.alloc(44 + x.length * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + x.length * 2, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(x.length * 2, 40);
  for (let i = 0; i < x.length; i++) buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(x[i] * 20000))), 44 + 2 * i);
  fs.writeFileSync(file, buf);
  return t;
}

(async () => {
  const server = await serve(ROOT);
  const results = [];
  const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  (' + extra + ')' : ''}`);
  const wav = path.join(os.tmpdir(), 'pt-scale.wav');
  const seconds = await makeScale(wav);
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'pt-cal-')), {
    viewport: { width: 1032, height: 1376 },
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${wav}%noloop`],
  });
  await ctx.addInitScript(() => { try { localStorage.setItem('pt-test-sample', '1'); localStorage.setItem('pt-calibrate-test', '1'); } catch {} });
  const page = ctx.pages()[0] || (await ctx.newPage());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://localhost:8765/');
  await page.waitForFunction(() => /Sheet music: 64 measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 60000 });
  await page.keyboard.press('Escape');
  await page.evaluate(() => document.querySelector('#openSettings').click());
  await page.click('#calibBtn');
  check('the calibration card opens', await page.isVisible('#calibCard'));
  await page.click('#calibStart');
  await page.waitForFunction(() => document.querySelector('#calibStart').textContent === 'Done', null, { timeout: 20000 });
  await page.waitForTimeout((seconds + 1) * 1000);
  await page.click('#calibStart');
  await page.waitForFunction(() => document.querySelector('#calibCard').hidden || /couldn't|Only|too short/.test(document.querySelector('#calibStatus').textContent), null, { timeout: 300000 });
  const cal = await page.evaluate(() => { try { return JSON.parse(localStorage.getItem('pt-calibration')); } catch { return null; } });
  const status = await page.$eval('#calibStatus', (x) => x.textContent);
  check('a calibration is learned and kept', !!(cal && cal.amps && cal.amps.length === 880), cal ? `${cal.keys} keys heard` : status);
  // the open piece is made again with it
  await page.waitForFunction(() => window.pageTurner.scoreVoiceTag && window.pageTurner.scoreVoiceTag > 0, null, { timeout: 120000 }).catch(() => {});
  const tag = await page.evaluate(() => window.pageTurner.scoreVoiceTag);
  check('the open piece\'s sheet music is made with it', cal && tag === cal.date, `tag ${tag}`);
  await page.evaluate(() => document.querySelector('#openSettings').click());
  check('Settings says it is calibrated', /Calibrated to your piano/.test(await page.$eval('#calibText', (x) => x.textContent)));
  await page.click('#calibUndo');
  await page.waitForFunction(() => window.pageTurner.scoreVoiceTag === 0, null, { timeout: 120000 }).catch(() => {});
  check('Forget the calibration undoes it', (await page.evaluate(() => localStorage.getItem('pt-calibration'))) === null && (await page.evaluate(() => window.pageTurner.scoreVoiceTag)) === 0);
  check('no page errors', !errors.length, errors.join(' | '));
  await ctx.close();
  server.close();
  console.log(results.join('\n'));
  process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
})();
