// Unit checks of reading MusicXML and the order measures are played in.  node tests/score-unit.js
import { readScore, playOrder, keepParts, withPageStarts, parsePageStarts, suggestParts, shiftPages, fitMeters } from "../engine/score.js";

// A one-staff score; each measure: { notes: "C4 D4" (quarters), marks: MusicXML to put first, end: MusicXML to put last }
function xml(measures, { divisions = 1 } = {}) {
  const body = measures.map((m, i) => `<measure number="${i + 1}">${i === 0 ? `<attributes><divisions>${divisions}</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>` : ""}${m.marks || ""}${
    (m.notes || "C4 C4 C4 C4").split(" ").map((n) => `<note><pitch><step>${n[0]}</step><octave>${n.slice(-1)}</octave></pitch><duration>${divisions}</duration></note>`).join("")
  }${m.end || ""}${m.raw || ""}</measure>`).join("");
  return `<?xml version="1.0"?><!DOCTYPE score-partwise><score-partwise version="3.1"><part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list><part id="P1">${body}</part></score-partwise>`;
}
const fwd = `<barline location="left"><repeat direction="forward"/></barline>`;
const back = (times) => `<barline location="right"><repeat direction="backward"${times ? ` times="${times}"` : ""}/></barline>`;
const ending = (num, type, loc = "left") => `<barline location="${loc}"><ending number="${num}" type="${type}"/></barline>`;
const dir = (inner) => `<direction><direction-type>${inner}</direction-type></direction>`;
const sound = (attrs) => `<sound ${attrs}/>`;

let fails = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  (got ${JSON.stringify(got)}, want ${JSON.stringify(want)})`}`);
};
const order = (ms) => playOrder(readScore(xml(ms))).map((i) => i + 1);

check("plain", order([{}, {}, {}]), [1, 2, 3]);
check("repeat from the start", order([{}, { end: back() }, {}]), [1, 2, 1, 2, 3]);
check("repeat a middle passage", order([{}, { marks: fwd }, { end: back() }, {}]), [1, 2, 3, 2, 3, 4]);
check("repeat three times", order([{ marks: fwd }, { end: back(3) }, {}]), [1, 2, 1, 2, 1, 2, 3]);
check("first and second endings", order([{ marks: fwd }, {}, { marks: ending("1", "start"), end: ending("1", "stop", "right") + back() }, { marks: ending("2", "start"), end: ending("2", "stop", "right") }, {}]), [1, 2, 3, 1, 2, 4, 5]);
check("two repeats in a row", order([{ marks: fwd }, { end: back() }, { marks: fwd }, { end: back() }]), [1, 2, 1, 2, 3, 4, 3, 4]);
check("D.C. al Fine (sound marks)", order([{}, { raw: sound('fine="yes"') }, {}, { raw: sound('dacapo="yes"') }]), [1, 2, 3, 4, 1, 2]);
check("D.C. al Fine (words only)", order([{}, { marks: dir("<words>Fine</words>") }, {}, { marks: dir("<words>D.C. al Fine</words>") }]), [1, 2, 3, 4, 1, 2]);
check("D.C. with repeats skipped after the jump", order([{ marks: fwd }, { end: back() }, { raw: sound('dacapo="yes"') }]), [1, 2, 1, 2, 3, 1, 2, 3]);
check("D.S. al Coda", order([{}, { marks: dir("<segno/>") + sound('segno="s"') }, { raw: sound('tocoda="c"') }, { raw: sound('dalsegno="s"') }, { marks: dir("<coda/>") + sound('coda="c"') }, {}]), [1, 2, 3, 4, 2, 3, 5, 6]);
check("al Fine with the Fine not read: stop at the repeat sign", order([{ marks: fwd }, { end: back() }, {}, { marks: dir("<words>Da Capo a ine</words>") }]), [1, 2, 1, 2, 3, 4, 1, 2]);

// Reading notes: chords, two voices (backup), ties, rests
{
  const s = readScore(`<?xml version="1.0"?><score-partwise><part-list/><part id="P1"><measure number="1"><attributes><divisions>2</divisions></attributes>
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>2</duration></note>
    <note><chord/><pitch><step>E</step><octave>4</octave></pitch><duration>2</duration></note>
    <note><rest/><duration>2</duration></note>
    <note><pitch><step>G</step><alter>1</alter><octave>4</octave></pitch><duration>4</duration><tie type="start"/></note>
    <backup><duration>8</duration></backup>
    <note><pitch><step>C</step><octave>3</octave></pitch><duration>8</duration></note>
  </measure><measure number="2">
    <note><pitch><step>G</step><alter>1</alter><octave>4</octave></pitch><duration>2</duration><tie type="stop"/></note>
    <note><pitch><step>A</step><octave>4</octave></pitch><duration>6</duration></note>
  </measure></part></score-partwise>`);
  const m1 = s.measures[0].notes.map((n) => `${n.midi}@${n.start}+${n.length}`);
  check("chord, rest, second voice", m1, ["60@0+1", "64@0+1", "68@2+3", "48@0+4"]);
  check("a tied note isn't struck again", s.measures[1].notes.map((n) => `${n.midi}@${n.start}`), ["69@1"]);
  check("measure length", s.measures.map((m) => m.quarters), [4, 4]);
}
// Parts, and the pianist's own page breaks given as bar numbers
{
  const note = (step, octave, dur = 4) => `<note><pitch><step>${step}</step><octave>${octave}</octave></pitch><duration>${dur}</duration></note>`;
  const bar = (n, body) => `<measure number="${n}">${n === 1 ? "<attributes><divisions>1</divisions></attributes>" : ""}${body}</measure>`;
  const s = readScore(`<?xml version="1.0"?><score-partwise><part-list>
    <score-part id="P1"><part-name>Piano</part-name></score-part><score-part id="P2"><part-name>Violin</part-name></score-part></part-list>
    <part id="P1">${bar(1, note("C", 4))}${bar(2, note("D", 4))}${bar(3, note("E", 4))}${bar(4, note("F", 4))}</part>
    <part id="P2">${bar(1, note("G", 5))}${bar(2, note("A", 5))}${bar(3, note("B", 5))}${bar(4, note("C", 6))}</part></score-partwise>`);
  check("part names", s.parts.map((p) => p.name), ["Piano", "Violin"]);
  check("notes know their part", s.measures[0].notes.map((n) => n.part), [0, 1]);
  check("keep only the piano part", keepParts(s, [0]).measures.map((m) => m.notes.map((n) => n.midi).join()), ["60", "62", "64", "65"]);
  check("keeping no parts means all of them", keepParts(s, []).measures[0].notes.length, 2);
  const paged = withPageStarts(s, [3]);
  check("bar numbers give the pages", paged.measures.map((m) => m.page), [1, 1, 2, 2]);
  check("... and the page count", paged.pages, 2);
  check("reading typed bar numbers", parsePageStarts("12, 27 41;  60"), [12, 27, 41, 60]);
  check("page turns from bar numbers", playOrder(paged).map((i) => paged.measures[i].page), [1, 1, 2, 2]);
}
// Which parts the pianist plays: the piano (by name or two staves), and tiny misread bits grouped
check("piano suggested among choir parts", suggestParts([{ name: "Part I", staves: 1, notes: 97 }, { name: "l ;", staves: 1, notes: 7 }, { name: "Piano", staves: 2, notes: 960 }]), { mine: [2], fragments: [1] });
check("a two-staff part counts as piano", suggestParts([{ name: "", staves: 2, notes: 300 }, { name: "Orchestra", staves: 1, notes: 200 }]).mine, [0]);
check("a concerto: only the solo part, not the orchestra or bits of it", suggestParts([{ name: "Voice", staves: 1, notes: 19 }, { name: "(Solo)", staves: 2, notes: 7488 }, { name: "Klavier II", staves: 2, notes: 2153 }, { name: "II", staves: 2, notes: 489 }, { name: "H", staves: 2, notes: 387 }]).mine, [1]);
check("two pianos without a solo label: Piano II is the orchestra", suggestParts([{ name: "Piano I", staves: 2, notes: 900 }, { name: "Piano II", staves: 2, notes: 800 }]).mine, [0]);
// a two-piano score whose labels the reader garbled: parts playing beside the main one are the orchestra or bits of it;
// a piano split by the reader on other lines keeps all its bits; similar sizes keep both (a duet, say)
check("garbled two-piano labels: the main piano part alone", suggestParts([
  { name: "Voice", staves: 1, notes: 20, bars: 5, along: [0, 0, 0, 0] },
  { name: "Klawer l", staves: 2, notes: 7253, bars: 493, along: [0, 0, 215, 68] },
  { name: "Klawer [I", staves: 2, notes: 2439, bars: 241, along: [0, 215, 0, 0] },
  { name: "11", staves: 2, notes: 231, bars: 24, along: [0, 19, 0, 0] }]).mine, [1]);
check("one piano split by the reader on other lines: all its bits", suggestParts([
  { name: "Piano", staves: 2, notes: 900, bars: 40, along: [0, 0] },
  { name: "Pianc", staves: 2, notes: 300, bars: 12, along: [0, 0] }]).mine, [0, 1]);
check("two pianos of similar size side by side: both", suggestParts([
  { name: "Piano A", staves: 2, notes: 900, bars: 40, along: [0, 40] },
  { name: "Piano B", staves: 2, notes: 800, bars: 40, along: [40, 0] }]).mine, [0, 1]);
{
  const xml = `<?xml version="1.0"?><score-partwise><part-list><score-part id="P1"><part-name>A</part-name></score-part><score-part id="P2"><part-name>B</part-name></score-part></part-list>
<part id="P1"><measure number="1"><attributes><divisions>1</divisions></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration></note></measure><measure number="2"><note><pitch><step>D</step><octave>4</octave></pitch><duration>4</duration></note></measure></part>
<part id="P2"><measure number="1"><attributes><divisions>1</divisions></attributes><note><pitch><step>E</step><octave>3</octave></pitch><duration>4</duration></note></measure><measure number="2"><note><rest/><duration>4</duration></note></measure></part></score-partwise>`;
  const s = readScore(new TextEncoder().encode(xml));
  check("parts know the bars they play in, and with whom", s.parts.map((p) => [p.bars, p.along]), [[2, [0, 1]], [1, [1, 0]]]);
}
check("no clear piano: keep everything", suggestParts([{ name: "Flute", staves: 1, notes: 300 }, { name: "Piano", staves: 2, notes: 100 }]).mine, null);
{
  const one = { measures: [1, 2, 3, 4].map((n) => ({ number: String(n), page: n < 3 ? 1 : 2, notes: [] })), pages: 2 };
  check("music starting on page 5, bar numbers", withPageStarts(one, [3], 5).measures.map((m) => m.page), [5, 5, 6, 6]);
  check("music starting on page 5, its own pages", shiftPages(one, 5).measures.map((m) => m.page), [5, 5, 6, 6]);
  check("... and the last page", [withPageStarts(one, [3], 5).pages, shiftPages(one, 5).pages], [6, 6]);
}
// Bars read too long squeezed back to the meter (1.2.1)
{
  const ts = (b, t) => `<attributes><time><beats>${b}</beats><beat-type>${t}</beat-type></time></attributes>`;
  const dbl = `<barline location="right"><bar-style>light-light</bar-style></barline>`;
  check("time signatures read (3+2/8 adds up)", readScore(xml([{}, { marks: ts("3+2", 8), notes: "C4" }, {}])).measures.map((m) => m.time), [4, 2.5, 0]);
  const long = "C4 D4 E4 F4 G4 A4"; // six quarters where four fit (a missed triplet mark)
  // 4/4, a few bars read too long: squeezed to 4, notes kept in proportion
  const a = readScore(xml([{}, { notes: long }, {}, {}, {}, {}, {}, {}, {}, {}]));
  const fa = fitMeters(a);
  check("4/4 with a bar too long: squeezed to 4", [fa.fitted, fa.score.measures[1].quarters, fa.score.measures[1].notes.map((n) => Math.round(n.start * 300) / 300)], [1, 4, [0, 0.6667, 1.3333, 2, 2.6667, 3.3333].map((x) => Math.round(x * 300) / 300)]);
  check("... the others left alone, and fitting again changes nothing", [fa.score.measures[0] === a.measures[0], fitMeters(fa.score).fitted], [true, 0]);
  // many bars read short (3 quarters) in 4/4 don't make it 3/4: the printed meter holds while its bars are common
  const b = readScore(xml([{}, { notes: "C4 C4 C4" }, { notes: "C4 C4 C4" }, { notes: "C4 C4 C4" }, {}, { notes: long }, {}, {}]));
  check("4/4 with short bars stays 4/4", [fitMeters(b).meter[0], fitMeters(b).fitted], [4, 1]);
  // a missed change back to 4/4 after a double bar: the stretch read as "6/4" has hardly any 6-quarter bars
  const c = readScore(xml([{ marks: ts(6, 4), notes: long }, { notes: long }, { notes: long, end: dbl }, {}, {}, {}, { notes: long }, {}, { notes: "C4 C4 C4 C4 C4" }, {}]));
  const fc = fitMeters(c);
  check("a missed 4/4 after a 6/4 passage: 6 then 4", [fc.meter, fc.fitted], [[6, 6, 6, 4, 4, 4, 4, 4, 4, 4], 2]);
  // a cadenza written as one long bar is left as it is
  const d = readScore(xml([{}, {}, { notes: "C4 D4 E4 F4 G4 A4 B4 C5 D5 E5 F5 G5" }, {}]));
  check("a cadenza bar (12 quarters in 4/4) left alone", fitMeters(d).fitted, 0);
}
// Pages: Audiveris numbers each page by its sheet in the PDF (a sheet it couldn't read leaves a gap); other files count new-page
{
  const pr = (attrs) => `<print ${attrs}/>`;
  const aud = (x) => x.replace("<score-partwise version=\"3.1\">", "<score-partwise version=\"3.1\"><identification><encoding><software>Audiveris 5.9.0</software></encoding></identification>");
  const ms = [{ marks: pr('page-number="1"') }, { marks: pr('new-system="yes"') }, { marks: pr('new-page="yes" page-number="3"') }, { marks: pr('new-system="yes"') }, { marks: pr('new-page="yes" page-number="4"') }];
  const pages = (sc) => sc.measures.map((m) => [m.page, m.system]);
  check("Audiveris page numbers: sheet 2 missing leaves page 2 empty", pages(readScore(aud(xml(ms)))), [[1, 1], [1, 2], [3, 1], [3, 2], [4, 1]]);
  check("... other software: pages counted", pages(readScore(xml(ms))), [[1, 1], [1, 2], [2, 1], [2, 2], [3, 1]]);
  const first = [{ marks: pr('page-number="2"') }, { marks: pr('new-page="yes" page-number="3"') }];
  check("... sheet 1 missing: the music starts on page 2", pages(readScore(aud(xml(first)))), [[2, 1], [3, 1]]);
  const same = [{ marks: pr('page-number="1"') }, { marks: pr('new-page="yes" page-number="1"') }];
  check("... two Audiveris pages on one sheet stay on that page", pages(readScore(aud(xml(same)))), [[1, 1], [1, 2]]);
  check("... music starts on page 3: a file starting on page 2 moves by one", pages(shiftPages(readScore(aud(xml(first))), 3)), [[3, 1], [4, 1]]);
  check("... music starts on page 3: a plain file moves by two", pages(shiftPages(readScore(xml([{}, { marks: pr('new-page="yes"') }])), 3)), [[3, 1], [4, 1]]);
}
process.exit(fails ? 1 : 0);
