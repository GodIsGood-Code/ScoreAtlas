// "Read the music for me" in a real browser: a PDF added without sheet music, the permission card, progress in the
// Piece panel and the library, the sheet music arriving and Follow ready; a reading that carries on after a reload;
// a failed reading with Try again; Cancel.
//   NODE_PATH="$(npm root -g)" node tests/reader-app.cjs                  (a stand-in Audiveris, about 40 s)
//   READER=http://localhost:8792 NODE_PATH="$(npm root -g)" node tests/reader-app.cjs   (a running server, e.g. the
//   Docker image: docker run -p 8792:8080 -e TRUST_PROXY=0 scoreatlas-reader)
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const { spawn } = require('child_process');
const { serve } = require('./serve.cjs');

const ROOT = path.resolve(__dirname, '..');
const ORIGIN = 'http://localhost:8765';

(async () => {
  let readerProc = null, READER = process.env.READER;
  if (!READER) {
    READER = 'http://localhost:8793';
    readerProc = spawn(process.execPath, [path.join(ROOT, 'server/reader.mjs')], {
      env: { ...process.env, PORT: '8793', DATA: fs.mkdtempSync(path.join(os.tmpdir(), 'reader-')), AUDIVERIS: path.join(__dirname, 'fake-audiveris.sh'), FAKE_SLOW: '1.5', TRUST_PROXY: '0', WORKERS: '1' },
      stdio: 'ignore',
    });
    await new Promise((r) => setTimeout(r, 600));
  }
  const server = await serve(ROOT);
  // stop the stand-in reader and wait until its port is free (the next one takes the same port)
  const stopReader = async () => {
    if (!readerProc || readerProc.exitCode !== null || readerProc.signalCode !== null) return;
    const gone = new Promise((r) => readerProc.once('exit', r));
    readerProc.kill();
    await gone;
    await new Promise((r) => setTimeout(r, 300));
  };
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'pt-read-')), { viewport: { width: 1032, height: 1376 } });
  await ctx.addInitScript((u) => { try { localStorage.setItem('pt-reader-url', u); localStorage.setItem('pt-test-read', '1'); } catch {} }, READER);
  const page = ctx.pages()[0] || (await ctx.newPage());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const results = [];
  const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  (' + extra + ')' : ''}`);
  const info = () => page.textContent('#lessonInfo');
  await page.goto(`${ORIGIN}/`);
  await page.waitForFunction(() => /\d+ \/ \d+/.test(document.querySelector('#pageNum').value));

  // ---------- a PDF without its sheet music ----------
  await page.setInputFiles('#fileInput', [path.join(__dirname, 'fixtures/aba_dc.pdf')]);
  const asked = await page.waitForSelector('#readAsk:not([hidden])', { timeout: 10000 }).then(() => true, () => false);
  check('adding a PDF without sheet music offers to read it', asked && /aba_dc/.test(await page.textContent('#readAskTitle')), await page.textContent('#readAskTitle').catch(() => ''));
  await page.waitForTimeout(400); // the card fades in
  await page.screenshot({ path: path.join(__dirname, 'output/read-ask.png') });
  await page.click('#readYes');
  check('the card closes and reading starts', await page.isHidden('#readAsk'));
  if (await page.isHidden('#card')) await page.click('#helpBtn');
  const showing = await page.waitForFunction(() => /Sending|Reading the music|Waiting to be read|Almost ready/.test(document.querySelector('#readLabel').textContent), null, { timeout: 15000 }).then(() => true, () => false);
  check('the button becomes the progress, and can\'t be tapped again', showing && await page.isVisible('#readBtn') && await page.isDisabled('#readBtn') && await page.isVisible('#readStop'), await page.textContent('#readLabel'));
  await page.screenshot({ path: path.join(__dirname, 'output/reading.png') });
  const ready = await page.waitForFunction(() => /Sheet music: 16 measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 240000 }).then(() => true, () => false);
  check('the sheet music arrives and is added', ready, await info());
  check('Follow is ready, and the button is gone', (await page.getAttribute('#followBtn', 'data-ready')) === 'true' && await page.isHidden('#readBtn') && await page.isHidden('#readStop'));
  check('the measures are found on the pages', (await page.evaluate(() => window.pageTurner.layoutOnPage().length)) >= 6);
  check('the Piece panel says reading isn\'t perfect yet', await page.evaluate(() => !document.getElementById('readCaveat').hidden));

  // ---------- read from the Piece panel, then reload while it's being read ----------
  await page.evaluate(async () => {
    const pdf = await (await fetch('samples/warm-ups.pdf')).arrayBuffer();
    window.__file = new File([pdf], 'Warm-ups copy.pdf', { type: 'application/pdf' });
  });
  // add the sample under another name: no sheet music
  await page.evaluate(() => { const dt = new DataTransfer(); dt.items.add(window.__file); const i = document.querySelector('#fileInput'); i.files = dt.files; i.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForSelector('#readAsk:not([hidden])', { timeout: 10000 });
  await page.click('#readNo');
  if (await page.isHidden('#card')) await page.click('#helpBtn');
  check('Not now leaves the button in the Piece panel', await page.isVisible('#readBtn') && await page.isEnabled('#readBtn'));
  await page.click('#readBtn');
  await page.check('#readAlways');
  await page.click('#readYes');
  // tapping again and again (the owner's iPad queued the same piece many times): still one reading
  for (let i = 0; i < 6; i++) await page.evaluate(() => document.getElementById('readBtn').click());
  await page.waitForFunction(() => /Reading|Waiting/.test(document.querySelector('#readLabel').textContent), null, { timeout: 15000 }).catch(() => {});
  for (let i = 0; i < 4; i++) await page.evaluate(() => document.getElementById('readBtn').click());
  const jobs = await page.evaluate(() => JSON.parse(localStorage.getItem('pt-reading') || '[]').length);
  const queued = await (await fetch(`${READER}/v1/health`)).json();
  check('tapping Read again and again starts one reading', jobs === 1 && queued.queued + queued.reading <= 1, `${jobs} in the app, server: ${JSON.stringify(queued)}`);
  await page.keyboard.press('Escape');
  await page.click('#libraryBtn');
  await page.waitForSelector('.lib-piece');
  const libLine = await page.$eval('.lib-piece[data-piece="Warm-ups copy"] .lib-reading', (e) => e.textContent).catch(() => '');
  check('the library shows the reading too', /Reading|Waiting|Almost/.test(libLine), libLine);
  await page.screenshot({ path: path.join(__dirname, 'output/reading-library.png') });
  await page.reload();
  await page.waitForFunction(() => /\d+ \/ \d+/.test(document.querySelector('#pageNum').value));
  const after = await page.waitForFunction(() => /Sheet music: \d+ measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 300000 }).then(() => true, () => false);
  check('a reading carries on after the app is reopened', after, await info());

  // ---------- "always read" remembered: the next PDF is read without asking ----------
  if (!process.env.READER) {
    // ---------- a reading that fails, then Cancel ----------
    await stopReader();
    readerProc = spawn(process.execPath, [path.join(ROOT, 'server/reader.mjs')], {
      env: { ...process.env, PORT: '8793', DATA: fs.mkdtempSync(path.join(os.tmpdir(), 'reader-')), AUDIVERIS: path.join(__dirname, 'fake-audiveris.sh'), FAKE_FAIL: '1', FAKE_SLOW: '0.2', TRUST_PROXY: '0' },
      stdio: 'ignore',
    });
    await new Promise((r) => setTimeout(r, 600));
    await page.evaluate(async () => {
      const pdf = await (await fetch('tests/fixtures/scan-test.pdf')).arrayBuffer();
      const dt = new DataTransfer(); dt.items.add(new File([pdf], 'Scanned piece.pdf', { type: 'application/pdf' }));
      const i = document.querySelector('#fileInput'); i.files = dt.files; i.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const noAsk = await page.waitForSelector('#readAsk:not([hidden])', { timeout: 2500 }).then(() => false, () => true);
    check('with "always read" on, the next PDF is read without asking', noAsk);
    if (await page.isHidden('#card')) await page.click('#helpBtn');
    const failed = await page.waitForFunction(() => /got stuck on page 2/.test(document.querySelector('#readText').textContent), null, { timeout: 30000 }).then(() => true, () => false);
    check('a failed reading says so, and the button says Try again', failed && await page.isEnabled('#readBtn') && /Try again/.test(await page.textContent('#readLabel')), await page.textContent('#readText'));
    check('it offers a cleaner copy and the reasons', await page.isVisible('#readClean') && await page.isVisible('#readWhy'));
    await page.screenshot({ path: path.join(__dirname, 'output/read-failed.png') });
    await page.click('#readWhy');
    const helpOpen = await page.waitForFunction(() => !document.getElementById('helpPanel').hidden && document.getElementById('readHelp').open, null, { timeout: 5000 }).then(() => true, () => false);
    check('What can I do? opens the troubleshooting guide', helpOpen);
    await page.keyboard.press('Escape');
    if (await page.isHidden('#card')) await page.click('#helpBtn');
    await page.click('#readCancel');
    check('Dismiss clears it and the button comes back', await page.isHidden('#readStatus') && /Read the music for me/.test(await page.textContent('#readLabel')));

    // ---------- read the notes from a cleaner copy (the reader works again) ----------
    await stopReader();
    readerProc = spawn(process.execPath, [path.join(ROOT, 'server/reader.mjs')], {
      env: { ...process.env, PORT: '8793', DATA: fs.mkdtempSync(path.join(os.tmpdir(), 'reader-')), AUDIVERIS: path.join(__dirname, 'fake-audiveris.sh'), FAKE_SLOW: '0.3', TRUST_PROXY: '0' },
      stdio: 'ignore',
    });
    await new Promise((r) => setTimeout(r, 600));
    const pickClean = async (file, name) => page.evaluate(async ({ file, name }) => {
      const bytes = await (await fetch(file)).arrayBuffer();
      const dt = new DataTransfer(); dt.items.add(new File([bytes], name, { type: 'application/pdf' }));
      const i = document.querySelector('#cleanInput'); i.files = dt.files; i.dispatchEvent(new Event('change', { bubbles: true }));
    }, { file, name });
    check('the cleaner-copy link is offered for a piece without sheet music', await page.isVisible('#cleanBtn'));
    // a cleaner copy with the same number of pages (3, like this scan): used as it is
    await pickClean('tests/fixtures/scan-test.pdf', 'Clean edition.pdf');
    const progress = await page.waitForFunction(() => /cleaner copy/.test(document.querySelector('#readLabel').textContent), null, { timeout: 10000 }).then(() => true, () => false);
    check('the button says it is reading the cleaner copy', progress, await page.textContent('#readLabel'));
    const used = await page.waitForFunction(() => /Sheet music: 16 measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 60000 }).then(() => true, () => false);
    check('a cleaner copy with the same pages is used at once, the pianist\'s pages stay', used && (await page.evaluate(() => document.querySelector('#pageNum').value || document.querySelector('#pageNum').textContent)).endsWith('/ 3'), await page.textContent('#lessonInfo'));
    // a cleaner copy laid out differently (4 pages for this 3-page scan): match the bars
    await page.click('#scoreOpts summary').catch(() => {});
    await pickClean('samples/warm-ups.pdf', 'Other edition.pdf');
    const asked = await page.waitForSelector('#barsAsk:not([hidden])', { timeout: 60000 }).then(() => true, () => false);
    const rows = await page.$$eval('.bars-row', (r) => r.length);
    check('a cleaner copy with other pages asks which bar starts each page', asked && rows === 3, `${rows} pages`);
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(__dirname, 'output/match-bars.png') });
    const readNote = await page.waitForFunction(() => /Filled in|No bar numbers|Couldn't read/.test(document.querySelector('#barsReadNote').textContent), null, { timeout: 60000 }).then(() => true, () => false);
    const readVals = await page.$$eval('.bars-row input', (l) => l.map((i) => i.value));
    check('the bar numbers printed on the pianist\'s pages fill the boxes (a blurry phone scan: within 2 bars)', readNote && Math.abs(readVals[1] - 17) <= 2 && Math.abs(readVals[2] - 33) <= 4 && /Filled in/.test(await page.textContent('#barsReadNote')), `${readVals.join(', ')} · ${await page.textContent('#barsReadNote')}`);
    const inputs = await page.$$('.bars-row input');
    await inputs[1].fill('6');
    await inputs[2].fill('11');
    await page.click('#barsOk');
    const matched = await page.waitForFunction(() => /Sheet music: 16 measures on 3 pages/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 60000 }).then(() => true, () => false);
    const opts = await page.inputValue('#barsInput');
    check('after matching, the sheet music follows the pianist\'s 3 pages with those bars', matched && /6, 11/.test(opts), `${await page.textContent('#lessonInfo')} · ${opts}`);
    // Sheet music options: read this PDF again (the new reading replaces the cleaner copy's, no bar numbers needed)
    if (await page.isHidden('#card')) await page.click('#helpBtn');
    if (!(await page.evaluate(() => document.getElementById('scoreOpts').open))) await page.click('#scoreOpts summary');
    await page.click('#readAgain');
    const again = await page.waitForFunction(() => /Sheet music: 16 measures on 2 pages/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 60000 }).then(() => true, () => false);
    check('Read this PDF again replaces the sheet music with a reading of the PDF itself', again && (await page.inputValue('#barsInput')) === '', `${await page.textContent('#lessonInfo')} · bars "${await page.inputValue('#barsInput')}"`);
  }

  check('no page errors', errors.length === 0, errors.join(' | '));
  console.log(results.join('\n'));
  await ctx.close();
  server.close();
  if (readerProc) readerProc.kill();
  process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
})();
