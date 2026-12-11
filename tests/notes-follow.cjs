// Listen for notes (1.2, beta) in the real browser, with the Warm-ups sample and its recording through the fake
// microphone: with the setting on, Follow listens for notes (the recognizer runs, notes reach the follower, Settings
// says how often) and page 2 still turns on time with no stray pages; when the recognizer can't load, or the device is
// too slow, following carries on by sound and Settings says why.
//   NODE_PATH="$(npm root -g)" node tests/notes-follow.cjs   (needs tests/output/scores/warmups_play.wav)
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const { serve } = require('./serve.cjs');

const ROOT = path.resolve(__dirname, '..');
const WAV = path.join(__dirname, 'output/scores/warmups_play.wav');
const TRUTH = JSON.parse(fs.readFileSync(path.join(__dirname, 'output/scores/warmups_play.json'), 'utf8'));

// A stand-in for the iPad app's Transkun plugin (Core ML can't run here): it counts the samples pushed and answers
// each look with the recording's notes (Basic Pitch's, from a file) in the last 16 s, from the clip's start
const BP = JSON.parse(fs.readFileSync(path.join(__dirname, 'output/scores/warmups_play.bp.json'), 'utf8'));
function standIn(failStart) {
  return [({ notes, failStart }) => {
    const tk = (window.__tk = { pushed: 0, sent: 0, looks: 0, resets: 0, started: 0 });
    const P = {
      async start() { tk.started++; if (failStart) throw new Error('test: no Neural Engine'); return { seconds: 0.2, loadSeconds: 1, fft: 'vDSP' }; },
      async push({ samples }) { const n = atob(samples).length / 2; tk.pushed += n; tk.sent += n; const at = window.pageTurner.audioTime; if (tk.first == null) tk.first = { at, sent: tk.sent }; tk.last = { at, sent: tk.sent }; },
      async reset() { tk.resets++; tk.pushed = 0; },
      async listen() {
        tk.looks++;
        const end = tk.pushed / 44100 + (tk.firstAt == null ? 0 : tk.firstAt), from = end - 16, out = [];
        for (const n of notes) if (n[0] >= from && n[0] < end) out.push(n[0] - from, n[1], n[2]);
        return { notes: out, end: tk.pushed, seconds: 0.2 };
      },
    };
    window.Capacitor = { isNativePlatform: () => true, convertFileSrc: (u) => u, Plugins: { Transkun: P } };
    // the clip's place in the recording: the engine's clock when the first samples were pushed
    const push = P.push;
    P.push = async (a) => { if (tk.firstAt == null) tk.firstAt = (window.pageTurner && window.pageTurner.audioTime) || 0; return push(a); };
  }, { notes: BP, failStart }];
}

async function open(extra, init) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-notes-'));
  const ctx = await chromium.launchPersistentContext(dir, {
    viewport: { width: 1032, height: 1376 },
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${WAV}%noloop`],
  });
  await ctx.addInitScript((x) => {
    try {
      localStorage.setItem('pt-test-sample', '1');
      localStorage.setItem('pt-settings', JSON.stringify({ notes: true }));
      for (const [k, v] of Object.entries(x)) localStorage.setItem(k, v);
    } catch {}
  }, extra);
  if (init) await ctx.addInitScript(...init);
  const page = ctx.pages()[0] || (await ctx.newPage());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://localhost:8765/');
  await page.waitForFunction(() => /Sheet music: 64 measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 60000 });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  return { ctx, page, errors };
}
async function follow(page, until) {
  await page.click('#followBtn');
  await page.waitForFunction(() => window.pageTurner.mode === 'follow');
  await page.waitForFunction((t) => window.pageTurner.audioTime > t, until, { timeout: 200000 });
  const notes = await page.evaluate(() => window.pageTurner.notes());
  const turns = await page.evaluate(() => window.pageTurner.turns.map((t) => ({ ...t })));
  await page.click('#followBtn');
  await page.waitForFunction(() => window.pageTurner.mode === 'idle');
  return { notes, turns };
}
async function statusText(page) {
  await page.evaluate(() => document.querySelector('#openSettings').click());
  await page.waitForTimeout(300);
  return page.$eval('#notesStatus', (e) => (e.hidden ? '' : e.textContent));
}

(async () => {
  const server = await serve(ROOT);
  const results = [];
  const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  (' + extra + ')' : ''}`);
  const page2 = TRUTH.pageStarts[1];
  let errors = [];
  const turnOk = (turns) => { const t = turns.find((x) => x.page === 2); return { ok: t && t.time < page2 && t.time > page2 - 3, text: t ? `${(t.time - page2).toFixed(2)} s` : 'no turn' }; };

  // 1. listening (headless Chromium has no graphics chip: the recognizer takes longer than real time here, so the
  // device's speed limit is lifted; the iPad measured 11.7x real time)
  let a = await open({ 'pt-test-notes-any-speed': '1' });
  let r = await follow(a.page, page2 + 3);
  check('Follow listens for notes', r.notes.listening && r.notes.heard >= 20, JSON.stringify({ heard: r.notes.heard, state: r.notes.state }));
  check('the follower weighs them', !!r.notes.est, JSON.stringify(r.notes.est));
  let t = turnOk(r.turns);
  check('page 2 comes a little before its first bar', t.ok, t.text);
  check('no stray page changes', r.turns.filter((x) => x.page !== 2).length === 0, JSON.stringify(r.turns));
  const said = await statusText(a.page);
  check('Settings says how often it listened', /listened for notes .*\(one listen took [\d.]+ s\)/.test(said), said);
  errors.push(...a.errors);
  await a.ctx.close();

  // 2. the recognizer can't load: following by sound
  a = await open({ 'pt-test-notes-fail': '1' });
  r = await follow(a.page, page2 + 3);
  t = turnOk(r.turns);
  check('recognizer missing: follows by sound, page 2 on time', !r.notes.listening && t.ok, `${t.text} ${JSON.stringify(r.notes.state)}`);
  check('recognizer missing: Settings says so', /couldn't load.*following by sound/.test(await statusText(a.page)));
  errors.push(...a.errors);
  await a.ctx.close();

  // 3. too slow
  a = await open({ 'pt-test-notes-slow': '2.5' });
  r = await follow(a.page, page2 + 3);
  t = turnOk(r.turns);
  check('too slow: follows by sound, page 2 on time', !r.notes.listening && t.ok, `${t.text} ${JSON.stringify(r.notes.state)}`);
  check('too slow: Settings says so', /too slow to listen for notes/.test(await statusText(a.page)));
  errors.push(...a.errors);
  await a.ctx.close();

  // 4. the iPad app with Transkun (a stand-in plugin): the sound reaches it at 44.1 kHz, its notes reach the follower
  a = await open({}, standIn(false));
  r = await follow(a.page, page2 + 3);
  const tk = await a.page.evaluate(() => ({ ...window.__tk, audio: window.pageTurner.audioTime }));
  t = turnOk(r.turns);
  check('Transkun: listens and the follower weighs its notes', r.notes.listening && r.notes.heard >= 20 && !!r.notes.est && r.notes.state.recognizer === 'Transkun', JSON.stringify({ heard: r.notes.heard, state: r.notes.state, tk }));
  const rate = (tk.last.sent - tk.first.sent) / Math.max(1, tk.last.at - tk.first.at);
  check('Transkun: sound sent at 44.1 kHz', tk.looks >= 5 && Math.abs(rate - 44100) < 2000, `${tk.looks} looks, ${Math.round(rate)} samples a second`);
  check('Transkun: page 2 on time, no stray pages', t.ok && r.turns.filter((x) => x.page !== 2).length === 0, `${t.text} ${JSON.stringify(r.turns)}`);
  const saidT = await statusText(a.page);
  check('Transkun: Settings names it', /Last time it listened for notes with Transkun .*one listen took/.test(saidT), saidT);
  errors.push(...a.errors);
  await a.ctx.close();

  // 5. Transkun won't start on this iPad: Basic Pitch instead
  a = await open({ 'pt-test-notes-any-speed': '1' }, standIn(true));
  r = await follow(a.page, page2 + 3);
  const tried = await a.page.evaluate(() => window.__tk.started);
  check('Transkun fails to start: Basic Pitch listens instead', tried === 1 && r.notes.listening && r.notes.state && r.notes.state.recognizer === 'Basic Pitch', JSON.stringify({ tried, heard: r.notes.heard, state: r.notes.state }));
  const saidF = await statusText(a.page);
  check('Transkun fails to start: Settings says why', /with Basic Pitch .*Transkun didn't start/.test(saidF), saidF);
  errors.push(...a.errors);
  await a.ctx.close();

  check('no page errors', errors.length === 0, errors.join(' | '));
  server.close();
  console.log(results.join('\n'));
  process.exitCode = results.some((x) => x.startsWith('FAIL')) ? 1 : 0;
})();
