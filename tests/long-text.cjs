// Long names and long messages everywhere: every screen is opened with very long piece, setlist, take, part and
// bookmark names, long reading statuses and failure reasons, at iPad sizes (portrait and landscape, iPad mini) and a
// phone, and checked for text that overlaps other text or buttons, is cut off without an ellipsis, spills out of its
// button or card, or goes off the screen sideways.
//   NODE_PATH="$(npm root -g)" node tests/long-text.cjs [--shots]
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const { serve } = require('./serve.cjs');

const ROOT = path.resolve(__dirname, '..');
const SHOTS = process.argv.includes('--shots');
const OUT = path.join(__dirname, 'output/long-text');
fs.mkdirSync(OUT, { recursive: true });

const LONG = 'Schumann Klavierkonzert a-moll Op. 54 — I. Allegro affettuoso (Henle Urtext, Ausgabe für zwei Klaviere) cleaner copy';
const NOSPACE = 'Rachmaninoff_Piano_Concerto_No2_in_C_minor_Op18_I_Moderato_scan_final_FINAL_v3';
const SETLIST = 'Spring recital at the conservatory — second half, concerto and encores (with orchestra reduction)';

// runs in the page: problems with the text inside the given roots
function audit(rootSels) {
  const problems = [];
  const describe = (el) => {
    const id = el.id ? `#${el.id}` : '';
    const cls = typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '';
    return `${el.tagName.toLowerCase()}${id}${cls}`;
  };
  const shown = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !el.closest('[hidden], [aria-hidden="true"]');
  const inter = (a, b, tol = 2) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > tol && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > tol;
  const inside = (a, b, tol = 1.5) => a.left >= b.left - tol && a.right <= b.right + tol && a.top >= b.top - tol && a.bottom <= b.bottom + tol;
  const W = innerWidth;
  for (const sel of rootSels) {
    for (const root of document.querySelectorAll(sel)) {
      if (!shown(root)) continue;
      const texts = [];
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let n; (n = walker.nextNode());) {
        if (!n.textContent.trim()) continue;
        const el = n.parentElement;
        if (!el || !shown(el) || el.closest('svg, option, select, script, style, template, textarea')) continue;
        const r = document.createRange(); r.selectNodeContents(n);
        let rects = [...r.getClientRects()];
        // text cut short on purpose (an ellipsis or a line clamp) is only seen inside its box
        const clampBox = (() => { for (let a = el; a && a !== root.parentElement; a = a.parentElement) { const as = getComputedStyle(a); if ((as.textOverflow === 'ellipsis' && /hidden|clip/.test(as.overflowX)) || +as.webkitLineClamp > 0) return a.getBoundingClientRect(); } return null; })();
        if (clampBox) rects = rects.map((q) => { const l = Math.max(q.left, clampBox.left), t = Math.max(q.top, clampBox.top), rr = Math.min(q.right, clampBox.right), b = Math.min(q.bottom, clampBox.bottom); return { left: l, top: t, right: rr, bottom: b, width: rr - l, height: b - t }; });
        rects = rects.filter((q) => q.width > 1 && q.height > 1);
        if (rects.length) texts.push({ el, rects, text: n.textContent.trim().slice(0, 40) });
      }
      // boxes text must not run into (other buttons, fields, pictures)
      const boxes = [...root.querySelectorAll('button, input:not([type=hidden]), select, img, canvas, .lib-thumb')].filter(shown).map((b) => ({ b, r: b.getBoundingClientRect() })).filter((x) => x.r.width > 2 && x.r.height > 2);
      for (const t of texts) {
        const say = (what) => problems.push(`${sel} · ${describe(t.el)} “${t.text}”: ${what}`);
        const s = getComputedStyle(t.el);
        const ellipsis = s.textOverflow === 'ellipsis' || +s.webkitLineClamp > 0 || (t.el.parentElement && +getComputedStyle(t.el.parentElement).webkitLineClamp > 0);
        for (const q of t.rects) {
          if (q.left < -1 || q.right > W + 1) { say('goes off the screen sideways'); break; }
        }
        // cut off by a parent that hides overflow (scrolling areas are fine; ellipsis/line clamps are on purpose)
        if (!ellipsis) {
          for (let a = t.el; a && a !== document.body; a = a.parentElement) {
            const as = getComputedStyle(a);
            const clipX = /hidden|clip/.test(as.overflowX), clipY = /hidden|clip/.test(as.overflowY);
            if (!clipX && !clipY) continue;
            if (+as.webkitLineClamp > 0 || as.textOverflow === 'ellipsis') break;
            const ar = a.getBoundingClientRect();
            const cut = t.rects.some((q) => (clipX && (q.left < ar.left - 1.5 || q.right > ar.right + 1.5)) || (clipY && (q.top < ar.top - 1.5 || q.bottom > ar.bottom + 1.5)));
            if (cut) { say(`cut off by ${describe(a)}`); break; }
          }
        }
        // spills out of its own button, chip, card or bar
        const box = t.el.closest('button, .btn, .chip, .setlist-chip, .lib-piece, .menu-item, .toast, .floatbar, .segmented, .ready-chip, .note-input');
        if (box && root.contains(box)) {
          const br = box.getBoundingClientRect();
          if (t.rects.some((q) => !inside(q, br))) say(`spills out of ${describe(box)}`);
        }
        // runs into another button or picture
        for (const { b, r } of boxes) {
          if (b.contains(t.el) || t.el.contains(b)) continue;
          if (t.el.closest('label') && t.el.closest('label').contains(b)) continue; // a field's own label
          if (t.el.closest('button') && b.matches('.lib-open')) continue; // a library card's buttons sit in room kept for them (the words are checked against them below)
          if (t.rects.some((q) => inter(q, r))) { say(`overlaps ${describe(b)}`); break; }
        }
      }
      // text over text
      for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
        const a = texts[i], b = texts[j];
        if (a.el === b.el) continue;
        if (a.rects.some((q) => b.rects.some((p) => inter(q, p, 3)))) problems.push(`${sel} · “${a.text}” (${describe(a.el)}) overlaps “${b.text}” (${describe(b.el)})`);
      }
    }
  }
  if (document.scrollingElement.scrollWidth > W + 1) problems.push(`the page scrolls sideways (${document.scrollingElement.scrollWidth} > ${W})`);
  return [...new Set(problems)];
}

const ROOTS = ['.rail', '#library', '#card', '#report', '#settingsPanel', '#helpPanel', '#readAsk', '#barsAsk', '#toast', '#modebar', '#replayBar', '#hearBar', '#metroBar', '#markBar', '#gotoMenu', '#practiceMenu', '#viewMenu', '#status', '#zoomChip', '#pagesPanel', '#tour'];

(async () => {
  const server = await serve(ROOT);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-long-'));
  fs.copyFileSync(path.join(__dirname, 'fixtures/aba_dc.pdf'), path.join(tmp, `${LONG}.pdf`));
  fs.copyFileSync(path.join(__dirname, 'fixtures/aba_dc.mxl'), path.join(tmp, `${LONG}.mxl`));
  fs.copyFileSync(path.join(__dirname, 'fixtures/scan-test.pdf'), path.join(tmp, `${NOSPACE}.pdf`));
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'pt-long-prof-')), { viewport: { width: 810, height: 1080 } });
  const page = ctx.pages()[0] || (await ctx.newPage());
  page.on('pageerror', (e) => console.log('page error:', e.message));
  await page.goto('http://localhost:8765/');
  await page.waitForTimeout(1500);
  // pieces with long names (one without spaces), the long one with sheet music; handed over inside the page because
  // Playwright's setInputFiles drops accented names
  const give = (files) => page.evaluate(async (files) => {
    const dt = new DataTransfer();
    for (const [src, name] of files) dt.items.add(new File([await (await fetch(src)).arrayBuffer()], name));
    const i = document.querySelector('#fileInput'); i.files = dt.files; i.dispatchEvent(new Event('change', { bubbles: true }));
  }, files);
  await give([['tests/fixtures/scan-test.pdf', `${NOSPACE}.pdf`]]);
  await page.waitForFunction((n) => document.querySelector('#libraryBtn').textContent.includes(n.slice(0, 20)), NOSPACE, { timeout: 30000 });
  await give([['tests/fixtures/aba_dc.pdf', `${LONG}.pdf`], ['tests/fixtures/aba_dc.mxl', `${LONG}.mxl`]]);
  await page.waitForFunction(() => /Sheet music: 16 measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 30000 });
  // readings in progress and failed, a long setlist, a long bookmark and a kept take, all seeded in storage
  await page.evaluate(async ({ LONG, NOSPACE, SETLIST }) => {
    const store = await import('/store.js');
    const metas = await store.listMeta();
    const long = metas.find((m) => m.name.startsWith('Schumann')), nos = metas.find((m) => m.name.startsWith('Rach'));
    localStorage.setItem('pt-reader-url', 'http://127.0.0.1:9');
    localStorage.setItem('pt-reading', JSON.stringify([
      { key: long.key, name: LONG + '.pdf', id: 'x1', state: 'reading', page: 12, pages: 31, position: 0, started: Date.now(), misses: 0, other: { name: LONG + '.pdf', pages: 31 } },
      { key: nos.key, name: NOSPACE + '.pdf', id: 'x2', state: 'failed', reason: { code: 'low-res', pages: [2, 5, 9, 14, 21] }, started: Date.now(), other: { name: 'x.pdf', pages: 3 } },
    ]));
    await store.saveSetlists([{ id: 's1', name: SETLIST, items: [long.key, nos.key] }]);
    for (const m of [long, nos]) await store.saveLesson(`${m.key}|bookmarks`, { list: [{ page: 2, name: 'Cadenza — the long bit before the orchestra comes back in (practice slowly)' }, { page: 1, name: NOSPACE }] });
  }, { LONG, NOSPACE, SETLIST });
  await page.reload();
  await page.waitForFunction(() => /Sheet music: 16 measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 30000 });

  const esc = async () => { for (let i = 0; i < 3; i++) await page.keyboard.press('Escape'); };
  const card = async () => { await esc(); if (await page.isHidden('#card')) await page.click('#helpBtn'); };
  const screens = {
    'Top bar': async () => { await esc(); },
    'Library': async () => { await esc(); await page.click('#libraryBtn'); await page.click('.lib-tab[data-tab="pieces"]'); await page.waitForSelector('.lib-piece'); },
    'Library, confirming a removal': async () => { await page.click('.lib-piece[data-piece^="Schumann"] .lib-actions button:has-text("Remove")'); await page.waitForTimeout(100); },
    'Library, setlists': async () => { await page.click('.lib-tab[data-tab="setlists"]'); await page.waitForTimeout(150); },
    'Library, editing a setlist': async () => { const b = await page.$('#library .lib-list li button'); if (b) await b.click(); await page.waitForTimeout(150); },
    'Setlist playing (chip)': async () => {
      await esc(); await page.click('#libraryBtn'); await page.click('.lib-tab[data-tab="setlists"]');
      const play = await page.$('#library button:has-text("Play")'); if (play) await play.click();
      await page.waitForTimeout(800); await esc();
    },
    'Piece panel, reading': async () => { await card(); },
    'Piece panel, score options': async () => { await card(); await page.click('#scoreOpts summary').catch(() => {}); await page.waitForTimeout(150); },
    'Piece panel, failed': async () => {
      await esc(); await page.click('#libraryBtn'); await page.click('.lib-tab[data-tab="pieces"]'); await page.click(`.lib-piece[data-piece^="Rach"] .lib-open`); await page.waitForTimeout(1200); await card();
    },
    'Read the music card': async () => { await esc(); await page.evaluate((n) => { document.getElementById('readAskTitle').textContent = `Read the music in “${n}”?`; document.getElementById('readAsk').hidden = false; }, LONG); },
    'Match the bars card': async () => {
      await page.evaluate(() => { document.getElementById('readAsk').hidden = true; });
      await page.evaluate(() => { const c = document.getElementById('barsAsk'); if (c) c.hidden = false; const t = c && c.querySelector('h2, h3, .title'); if (t) t.textContent = 'Match the bars of “Schumann Klavierkonzert a-moll Op. 54 — I. Allegro affettuoso (Henle Urtext)” to your pages'; });
    },
    'Go to menu': async () => { await page.evaluate(() => { const c = document.getElementById('barsAsk'); if (c) c.hidden = true; }); await esc(); await page.click('#pageNum'); await page.waitForTimeout(200); },
    'Practice menu': async () => { await esc(); await page.click('#practiceBtn'); },
    'View menu': async () => { await esc(); await page.click('#viewBtn'); },
    'Settings': async () => { await esc(); await page.click('#viewBtn'); await page.click('#openSettings'); await page.click('.licenses summary').catch(() => {}); },
    'Help': async () => { await esc(); await page.click('#viewBtn'); await page.click('#openHelp'); await page.click('#readHelp summary').catch(() => {}); },
    'History': async () => { await esc(); await page.click('#practiceBtn'); await page.click('#historyBtn'); },
    'Metronome': async () => { await esc(); await page.click('#practiceBtn'); await page.click('#openMetro'); },
    'Mark toolbar': async () => { if (await page.isVisible('#metroBar')) await page.click('#metroClose'); await esc(); await page.click('#markBtn'); await page.click('[data-tool="stamp"]'); },
    'Toast': async () => { await page.click('#markDone'); await page.evaluate((n) => { const t = document.getElementById('toast'); t.textContent = `Added the sheet music of “${n}” (the first of 3 movements; add the others from Sheet music options).`; t.hidden = false; t.classList.add('show'); }, LONG); },
    'Status and mode bars': async () => { await page.evaluate(() => { const m = document.getElementById('modebar'); m.hidden = false; document.getElementById('modeText').textContent = 'Teaching from page 2 — play from the start of the page to the end of the section, then tap Done'; }); },
    'Replay bar': async () => { await page.evaluate((n) => { document.getElementById('modebar').hidden = true; const b = document.getElementById('replayBar'); b.hidden = false; document.getElementById('rpTitle').textContent = `Take: ${n}`; document.getElementById('rpTime').textContent = '12:34 / 45:06'; }, LONG); },
    'Hear bar': async () => { await page.evaluate((n) => { document.getElementById('replayBar').hidden = true; const b = document.getElementById('hearBar'); b.hidden = false; document.getElementById('hearWhat').textContent = `Left hand · ${n}`; document.getElementById('hearTime').textContent = '1:02 / 4:00'; }, LONG); },
    'Edit pages': async () => { await page.evaluate(() => { document.getElementById('hearBar').hidden = true; }); await card(); await page.click('#editPagesBtn'); await page.waitForTimeout(900); },
  };
  const sizes = [['iPad portrait', 810, 1080], ['iPad landscape', 1080, 810], ['iPad mini', 744, 1133], ['phone', 390, 844]];
  let total = 0;
  for (const [label, w, h] of sizes) {
    await page.setViewportSize({ width: w, height: h });
    await page.reload();
    await page.waitForFunction(() => /\d+ \/ \d+/.test(document.querySelector('#pageNum').value));
    await page.waitForTimeout(600);
    for (const [name, open] of Object.entries(screens)) {
      try { await open(); } catch (e) { console.log(`${label} · ${name}: couldn't open (${e.message.split('\n').slice(0, 6).join(' | ')})`); continue; }
      await page.waitForTimeout(250);
      const res = await page.evaluate(audit, ROOTS);
      total += res.length;
      console.log(`${label} · ${name}: ${res.length ? res.length + ' problem(s)' : 'ok'}`);
      for (const p of res.slice(0, 12)) console.log('   ' + p);
      if (SHOTS || res.length) await page.screenshot({ path: path.join(OUT, `${label} - ${name}.png`.replace(/[^\w .,-]/g, '')) });
    }
    if (await page.isVisible('#pagesPanel')) await page.click('.pe-close').catch(() => {});
    await esc();
  }
  console.log(total ? `${total} problems` : 'no layout problems with long text');
  await ctx.close(); server.close();
  process.exit(total ? 1 : 0);
})();
