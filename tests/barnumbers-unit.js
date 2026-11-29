// The bar numbers printed at the start of each line, put together from imperfect OCR and barline counts
//   node tests/barnumbers-unit.js
import { solveBarNumbers, barsPerSystem } from "../engine/barnumbers.js";

const results = [];
const check = (name, ok, extra = "") => results.push(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  (" + extra + ")" : ""}`);
// make lines: [page, true first bar, bars in the line, what OCR read, barline count]
const lines = (rows) => rows.map(([page, , , text, bars]) => ({ page, text, bars }));
const truth = (rows) => rows.map((r) => r[1]);

// a concerto-like piece numbered straight through, with the usual OCR trouble
{
  const rows = [
    [1, 1, 3, "", 3], [1, 4, 4, "4", 4], [1, 8, 4, "8", 4],
    [2, 12, 7, "12", 7], [2, 19, 3, "", 3], [2, 22, 3, "22", 3], [2, 25, 3, "25", 3],
    [3, 28, 3, "2", 3], [3, 31, 4, "", 4], [3, 35, 5, "35", 5], [3, 40, 5, "40 2", 5], // a fingering digit beside 40
    [4, 45, 4, "45", 4], [4, 49, 4, "49", 4], [4, 53, 4, "53", 4], [4, 57, 6, "67", 6], // 57 misread as 67
    [5, 63, 5, "63", 5], [5, 68, 3, "68", 3], [5, 71, 3, "71", 3], [5, 74, 3, "74000", 3],
    [6, 77, 4, "77 4", 4], [6, 81, 4, "81", 5], [6, 85, 4, "85", 4], [6, 89, 4, "89", 4], // a double bar counted twice
    [7, 93, 4, "5 9", 4], [7, 97, 3, "97", 3], [7, 100, 3, "1000", 3], [7, 103, 4, "103", 4],
  ];
  const r = solveBarNumbers(lines(rows));
  const want = truth(rows);
  const wrong = want.filter((n, i) => r.starts[i] !== n).length;
  check("numbered straight through: every line's first bar", wrong === 0, `${wrong} wrong: ${r.starts.join(",")}`);
  check("page starts", JSON.stringify(r.pageStarts) === JSON.stringify({ 1: 1, 2: 12, 3: 28, 4: 45, 5: 63, 6: 77, 7: 93 }), JSON.stringify(r.pageStarts));
  check("lines read exactly are marked sure, guessed ones not", r.sure[1] && !r.sure[8]);
  const per = barsPerSystem(lines(rows), r.starts);
  check("bars per line follow from the numbers", per[0] === 3 && per[3] === 7 && per[21] === 4, per.join(","));
}
// numbering that starts again on each page (exercises, movements), first lines unnumbered
{
  const rows = [
    [1, 1, 4, "", 4], [1, 5, 5, "5", 5], [1, 10, 5, "10", 5], [1, 15, 2, "15", 2],
    [2, 17, 4, "", 5], [2, 21, 5, "5", 5], [2, 26, 5, "10", 5], [2, 31, 2, "15", 2],
    [3, 33, 5, "", 5], [3, 38, 5, "6", 5], [3, 43, 5, "11", 5], [3, 48, 1, "16", 1],
  ];
  const r = solveBarNumbers(lines(rows));
  check("numbering that starts again: bars counted from the start of the piece", JSON.stringify(r.pageStarts) === JSON.stringify({ 1: 1, 2: 17, 3: 33 }), JSON.stringify(r.pageStarts));
  check("... and the printed numbers kept too", r.printed[5] === 5 && r.printed[9] === 6, r.printed.join(","));
}
// a cadenza page: barline counts are nonsense there, the printed numbers carry it
{
  const rows = [
    [1, 402, 4, "402", 4], [1, 406, 5, "", 7], [1, 411, 5, "4 5", 6], [1, 416, 4, "416 3", 5],
    [1, 420, 4, "420", 4], [1, 424, 5, "", 8], [1, 429, 5, "429", 15], [2, 434, 4, "434", 4],
  ];
  const r = solveBarNumbers(lines(rows), { first: 402 });
  check("a cadenza: the numbers read win over barline counts", r.starts[6] === 429 && r.pageStarts[2] === 434, r.starts.join(","));
}
check("nothing to read gives nothing", solveBarNumbers([]).starts.length === 0);

console.log(results.join("\n"));
process.exit(results.some((x) => x.startsWith("FAIL")) ? 1 : 0);
