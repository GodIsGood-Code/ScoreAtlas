// The bar numbers printed at the start of each line of music (system), read from the pianist's own pages: the
// text read near each system's start (by OCR, on the reading server) plus a count of the barlines in each system
// are put together into one number per system. OCR misses some numbers, reads fingering digits beside them
// ("77 4"), doubles a digit ("2255") or misreads one ("67" for 57); barline counts are off now and then (a double
// bar counted twice). The numbers must rise from system to system by about the count of bars in the system, so
// the best-fitting sequence is chosen (dynamic programming over the systems in reading order).
//
// solveBarNumbers([{ page, bars, text }], { first }) -> { starts: [first bar of each system, counted from the start
//   of the piece], printed: [the number printed there], sure: [bool], pageStarts: { page: first bar on that page } }
// (counted bars and printed numbers differ where the printing starts again from 1: a new movement or exercise)

const KEEP = 60; // states kept per system

function candidatesOf(text) {
  const out = new Map(); // value -> cost
  const add = (v, c) => { if (v > 0 && v < 5000 && (!out.has(v) || out.get(v) > c)) out.set(v, c); };
  const tokens = String(text || "").match(/\d+/g) || [];
  tokens.forEach((t, i) => {
    add(parseInt(t, 10), 0);
    // one digit too many (a doubled digit, or a fingering number run into it)
    if (t.length >= 3) for (let k = 0; k < t.length; k++) add(parseInt(t.slice(0, k) + t.slice(k + 1), 10), 0.8);
    // a number split in two ("1 85")
    if (i + 1 < tokens.length && t.length + tokens[i + 1].length <= 4) add(parseInt(t + tokens[i + 1], 10), 0.9);
  });
  return { values: out, read: tokens.length > 0, tokens };
}

export function solveBarNumbers(systems, { first = 1 } = {}) {
  if (!systems.length) return { starts: [], printed: [], sure: [], pageStarts: {} };
  const cand = systems.map((s) => candidatesOf(s.text));
  // A state is (c, o): the line starts at bar c counted from the start of the piece, and its printed number is c - o
  // (o changes where the printing starts counting again: a new movement or exercise numbered from 1)
  const emit = (i, v) => {
    const c = cand[i];
    if (c.values.has(v)) return c.values.get(v);
    if (i === 0 && v === first && !c.read) return 0; // the very first line usually has no number
    const sv = String(v);
    // part of the number read: its last digit or two ("5" for 185), or its first digits ("34" for 344)
    if (c.tokens.some((t) => t.length <= 2 && sv.length > t.length && sv.endsWith(t))) return 1.2;
    if (c.tokens.some((t) => t.length >= 2 && sv.length > t.length && sv.startsWith(t))) return 1.4;
    return c.read ? 3.2 : 1.4;
  };
  // how many bars a system holds: its barline count, when that's believable (a cadenza or a page of fast notes can
  // have very few or very many barline-like columns)
  const wantOf = (i) => { const b = systems[i].bars; return b >= 1 && b <= 10 ? b : null; };
  const step = (i, a, b) => {
    const d = b - a;
    if (d < 1 || d > 60) return Infinity;
    const want = wantOf(i);
    return want ? Math.min(4, 0.8 * Math.abs(d - want)) : Math.min(4, 0.25 * Math.abs(d - 5));
  };
  const RESTART = 2.5;
  const key = (c, o) => `${c}|${o}`;
  let layers = [];
  let cur = new Map();
  cur.set(key(first, 0), { c: first, o: 0, cost: emit(0, first), back: null });
  for (const t of cand[0].values.keys()) if (t !== first) cur.set(key(first, first - t), { c: first, o: first - t, cost: emit(0, t) + (t > 1 ? 0 : RESTART), back: null });
  layers.push(cur);
  for (let i = 1; i < systems.length; i++) {
    const prev = layers[i - 1];
    const next = new Map();
    const put = (c, o, cost, back) => { const k = key(c, o); if (!next.has(k) || next.get(k).cost > cost) next.set(k, { c, o, cost, back }); };
    const want = wantOf(i - 1) || 5;
    for (const [pk, st] of prev) {
      const tries = new Set();
      for (let d = -3; d <= 3; d++) tries.add(st.c + want + d);
      for (const t of cand[i].values.keys()) tries.add(t + st.o); // what was read, in the same numbering
      for (const c of tries) {
        const sc = step(i - 1, st.c, c);
        if (!Number.isFinite(sc)) continue;
        put(c, st.o, st.cost + sc + emit(i, c - st.o), pk);
        // the printing starts counting again here (only to a clearly smaller number)
        for (const t of cand[i].values.keys()) if (t < 0.5 * (c - st.o)) put(c, c - t, st.cost + sc + RESTART + emit(i, t), pk);
        // ... often at a line with no number printed (a new movement's first line), counting from 1
        if (!cand[i].read && c - st.o > 2) put(c, c - 1, st.cost + sc + RESTART, pk);
      }
    }
    layers.push(new Map([...next.entries()].sort((x, y) => x[1].cost - y[1].cost).slice(0, KEEP)));
  }
  let k = null, best = Infinity;
  for (const [kk, st] of layers[layers.length - 1]) if (st.cost < best) { best = st.cost; k = kk; }
  const starts = new Array(systems.length), printed = new Array(systems.length);
  for (let i = systems.length - 1; i >= 0; i--) { const st = layers[i].get(k); starts[i] = st.c; printed[i] = st.c - st.o; k = st.back; }
  const sure = printed.map((n, i) => cand[i].values.get(n) === 0 || (i === 0 && n === first && !cand[i].read));
  const pageStarts = {};
  systems.forEach((s, i) => { if (!(s.page in pageStarts)) pageStarts[s.page] = starts[i]; });
  return { starts, printed, sure, pageStarts };
}

// Bars in each system from the solved starts (the last system's from its barline count)
export function barsPerSystem(systems, starts) {
  return starts.map((n, i) => (i + 1 < starts.length ? starts[i + 1] - n : Math.max(1, systems[i].bars || 1)));
}

// Sheet music read from another edition (a cleaner copy) numbers its bars a little differently from the pianist's
// pages: the reader may miss a bar here, split one there, so its numbers fall behind (or run ahead of) the printed
// ones bit by bit through the piece (4 bars by bar 185 and 10 by the end, in one concerto). The two are tied together
// at landmarks both have: the first bar, the double bars (where sections end) and the last bar; in between, the
// difference is spread evenly. printedDoubles / readingDoubles: bar numbers that end at a double bar.
// Returns anchors [[printed, reading]], for printedToReading and readingToPrinted.
export function barMap({ printedLast, readingLast, printedDoubles = [], readingDoubles = [], printedFirst = 1, readingFirst = 1 }) {
  const anchors = [[printedFirst, readingFirst]];
  if (!(printedLast > printedFirst && readingLast > readingFirst)) return anchors;
  const ratio = (readingLast - readingFirst) / (printedLast - printedFirst);
  const guess = (p) => readingFirst + (p - printedFirst) * ratio;
  let lastR = readingFirst;
  for (const p of printedDoubles.filter((x) => x > printedFirst && x < printedLast).sort((a, b) => a - b)) {
    const want = guess(p), tol = Math.max(4, 0.04 * (p - printedFirst));
    let best = null;
    for (const r of readingDoubles) if (r > lastR && r < readingLast && Math.abs(r - want) <= tol && (best === null || Math.abs(r - want) < Math.abs(best - want))) best = r;
    if (best !== null) { anchors.push([p, best]); lastR = best; }
  }
  anchors.push([printedLast, readingLast]);
  return anchors;
}
const through = (x, anchors, from, to) => {
  if (anchors.length < 2) return x - anchors[0][from] + anchors[0][to];
  let k = 0;
  while (k + 2 < anchors.length && x > anchors[k + 1][from]) k++;
  const a = anchors[k], b = anchors[k + 1];
  return a[to] + ((x - a[from]) * (b[to] - a[to])) / Math.max(1, b[from] - a[from]);
};
export const printedToReading = (n, anchors) => Math.round(through(n, anchors, 0, 1));
export const readingToPrinted = (n, anchors) => Math.round(through(n, anchors, 1, 0));

// Repairs a reading's bars with the bar counts printed on the same pages (from the printed bar numbers). The reader's
// rhythms are often off (a 4/4 bar read as 4.5 or 6.5 beats), so lengths only hint: where a page has fewer bars than
// printed, the longest bar well over the page's usual length is cut into pieces of about that length (a barline the
// reader missed); where it has more, the shortest bar well under it joins its shorter neighbor (a barline it
// imagined). A page whose count can't be made right this way is left as it was. counts: page (1-based) -> bars printed.
export function repairBars(score, counts) {
  const ms = score.measures.map((m) => ({ ...m, notes: m.notes.map((n) => ({ ...n })) }));
  const median = (xs) => { const s = xs.slice().sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 4; };
  const keep = ["backward", "finalBar", "doubleBar", "dacapo", "dalsegno", "tocoda", "fine", "alFine"];
  const out = [];
  let changed = 0;
  for (const p of [...new Set(ms.map((m) => m.page))]) {
    const orig = ms.filter((m) => m.page === p);
    let page = orig.map((m) => ({ ...m, notes: m.notes.slice() }));
    const want = counts[p], usual = median(orig.map((m) => m.quarters));
    while (want > 0 && page.length > want) {
      let best = -1;
      page.forEach((m, i) => { if (!m.forward && !m.backward && !m.ending && m.quarters < 0.6 * usual && (best < 0 || m.quarters < page[best].quarters)) best = i; });
      if (best < 0) break;
      // join with the shorter neighbor on the same line
      const prev = best > 0 && page[best - 1].system === page[best].system ? best - 1 : -1;
      const next = best + 1 < page.length && page[best + 1].system === page[best].system ? best + 1 : -1;
      const j = prev < 0 ? next : next < 0 ? prev : page[prev].quarters <= page[next].quarters ? prev : next;
      if (j < 0) break;
      const [a, b] = j < best ? [page[j], page[best]] : [page[best], page[j]];
      a.notes = a.notes.concat(b.notes.map((n) => ({ ...n, start: n.start + a.quarters })));
      a.quarters += b.quarters;
      for (const k of keep) a[k] = a[k] || b[k];
      if (b.backward) a.times = b.times;
      page.splice(page.indexOf(b), 1);
    }
    while (want > 0 && page.length < want) {
      let best = -1;
      page.forEach((m, i) => { if (m.quarters >= 1.7 * usual && (best < 0 || m.quarters > page[best].quarters)) best = i; });
      if (best < 0) break;
      const a = page[best];
      const pieces = Math.max(2, Math.min(want - page.length + 1, Math.round(a.quarters / usual)));
      const len = a.quarters / pieces, parts = [];
      for (let k = 0; k < pieces; k++) {
        const lo = k * len, hi = (k + 1) * len;
        parts.push({ ...a, quarters: len, notes: a.notes.filter((n) => n.start >= lo - 1e-6 && (k === pieces - 1 || n.start < hi - 1e-6)).map((n) => ({ ...n, start: n.start - lo })),
          forward: k === 0 && a.forward, ending: k === 0 ? a.ending : null, segno: k === 0 && a.segno, coda: k === 0 && a.coda,
          ...Object.fromEntries(keep.map((x) => [x, k === pieces - 1 && a[x]])) });
      }
      page.splice(best, 1, ...parts);
    }
    if (want > 0 && page.length === want && orig.length !== want) { changed++; out.push(...page); } else out.push(...orig);
  }
  out.forEach((m, i) => { for (const n of m.notes) n.measure = i; });
  return { score: { ...score, measures: out }, changed };
}
