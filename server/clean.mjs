// Cleaner pages for Audiveris: every page of a PDF is drawn at 300 dpi in shades of gray (pdftoppm), straightened
// when the scan is curved (a bound book on a scanner or a phone photo: staff lines that bend across the page confuse
// Audiveris), its paper made white and its ink black-ish (faint scans, gray paper), and the pages are put back into a
// new PDF; pencil markings are taken out (removePencil: on the owner's Henle, following on a practice memo went from 47%
// to 58% of moments on the right bars). The straightening is the app's own (layout.js, a copy of engine/layout.js kept in step by the tests).
//
//   node clean.mjs IN.pdf OUT.pdf      (or: import { cleanPdf } from "./clean.mjs")
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import zlib from "node:zlib";
import { straighten } from "./layout.js";

const run = (cmd, args) => new Promise((res, rej) => execFile(cmd, args, { maxBuffer: 1 << 26 }, (e, out, err) => (e ? rej(new Error(`${cmd}: ${err || e.message}`)) : res(out))));

function readPgm(buf) {
  let pos = 0;
  const tok = () => {
    while (buf[pos] === 35 || /\s/.test(String.fromCharCode(buf[pos]))) { if (buf[pos] === 35) while (buf[pos] !== 10) pos++; pos++; }
    let s = "";
    while (!/\s/.test(String.fromCharCode(buf[pos]))) s += String.fromCharCode(buf[pos++]);
    return s;
  };
  if (tok() !== "P5") throw new Error("not a PGM");
  const w = +tok(), h = +tok(), max = +tok();
  pos++;
  if (max !== 255) throw new Error("16-bit PGM");
  return { w, h, gray: new Uint8Array(buf.buffer, buf.byteOffset + pos, w * h) };
}

// smaller copy (box average), for measuring the curve at the size the app's layout code is tuned for
function shrink(img, W) {
  const s = img.w / W, H = Math.round(img.h / s);
  const out = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    const y0 = Math.floor(y * s), y1 = Math.max(y0 + 1, Math.floor((y + 1) * s));
    for (let x = 0; x < W; x++) {
      const x0 = Math.floor(x * s), x1 = Math.max(x0 + 1, Math.floor((x + 1) * s));
      let sum = 0, n = 0;
      for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { sum += img.gray[yy * img.w + xx]; n++; }
      out[y * W + x] = sum / n;
    }
  }
  return { w: W, h: H, gray: out, scale: s };
}

// paper white, ink dark: stretch the levels between the ink and the paper (from the page's own brightness spread)
function levels(gray) {
  const hist = new Uint32Array(256);
  for (let i = 0; i < gray.length; i++) hist[gray[i]]++;
  const at = (q) => { let acc = 0; for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= q * gray.length) return v; } return 255; };
  const paper = at(0.5), ink = Math.min(at(0.01), paper - 40);
  if (paper - ink < 40) return gray;
  const lut = new Uint8Array(256);
  for (let v = 0; v < 256; v++) lut[v] = Math.max(0, Math.min(255, Math.round(((v - ink) / (paper - ink)) * 255)));
  for (let i = 0; i < gray.length; i++) gray[i] = lut[gray[i]];
  return gray;
}

// pure black and white at the threshold between ink and paper (Otsu's method on the page's brightness histogram)
function binarize(gray) {
  const hist = new Float64Array(256);
  for (let i = 0; i < gray.length; i++) hist[gray[i]]++;
  let sum = 0;
  for (let v = 0; v < 256; v++) sum += v * hist[v];
  let wB = 0, sumB = 0, best = 0, t = 128;
  for (let v = 0; v < 256; v++) {
    wB += hist[v];
    if (!wB) continue;
    const wF = gray.length - wB;
    if (!wF) break;
    sumB += v * hist[v];
    const mB = sumB / wB, mF = (sum - sumB) / wF, between = wB * wF * (mB - mF) ** 2;
    if (between > best) { best = between; t = v; }
  }
  for (let i = 0; i < gray.length; i++) gray[i] = gray[i] <= t ? 0 : 255;
  return gray;
}

// Pencil markings (fingerings, words written in): on a cleaned page printed ink reaches near-black in its middle,
// pencil never does (its darkest parts stay mid-gray). Every connected mark that never gets that dark is taken out.
// A pencil line that crosses printed ink joins it and stays (only the parts away from the print go).
// ledgers: short, flat, straight marks are kept (ledger lines: printed thin, so they never reach near-black on a scan;
// erasing them leaves high and low notes without their lines, 5-30 a page on the owner's Henle). Off by default: on
// the Henle, Audiveris then read the notes a little better (one look by notes 73.9 -> 75.0% right) but following on
// the memos came out a little worse (sound 64.6 -> 63.0, Transkun 74.3 -> 73.6). Sizes at 300 dpi.
export function removePencil(gray, w, h, { mark = 230, core = 40, minCore = 0.02, ledgers = false, scale = 1 } = {}) {
  const label = new Int32Array(w * h).fill(-1);
  const stack = new Int32Array(w * h);
  let removed = 0;
  const pix = [];
  for (let start = 0; start < w * h; start++) {
    if (label[start] !== -1 || gray[start] >= mark) continue;
    let sp = 0, cores = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
    pix.length = 0;
    stack[sp++] = start;
    label[start] = 1;
    while (sp) {
      const i = stack[--sp];
      pix.push(i);
      if (gray[i] < core) cores++;
      const x = i % w, y = (i - x) / w;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= w) continue;
          const j = yy * w + xx;
          if (label[j] === -1 && gray[j] < mark) { label[j] = 1; stack[sp++] = j; }
        }
      }
    }
    const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
    const flat = ledgers && ch <= 10 * scale && cw >= 12 * scale && cw <= 100 * scale && cw >= 3 * ch;
    if (!flat && cores < Math.max(3, minCore * pix.length)) {
      for (const i of pix) gray[i] = 255;
      removed += pix.length;
    }
  }
  return removed;
}

export function cleanPage(img, { straight = true, contrast = true, bw = false, pencil = true, ledgers = false } = {}) {
  let gray = img.gray;
  let curved = 0;
  if (straight) {
    const small = shrink(img, 1100);
    const s = straighten(small.gray, small.w, small.h);
    if (s) {
      curved = s.most * small.scale;
      const out = new Uint8Array(img.w * img.h).fill(255);
      const k = small.scale;
      for (let x = 0; x < img.w; x++) {
        const xs = x / k;
        for (let y = 0; y < img.h; y++) {
          const ys = y + s.shift(xs, y / k) * k, y0 = Math.floor(ys), f = ys - y0;
          if (y0 < 0 || y0 + 1 >= img.h) continue;
          out[y * img.w + x] = (1 - f) * gray[y0 * img.w + x] + f * gray[(y0 + 1) * img.w + x];
        }
      }
      gray = out;
    }
  }
  if (contrast) gray = levels(gray === img.gray ? Uint8Array.from(gray) : gray);
  if (pencil && contrast) removePencil(gray, img.w, img.h, { ledgers, scale: (img.dpi || 300) / 300 });
  if (bw) gray = binarize(gray === img.gray ? Uint8Array.from(gray) : gray);
  return { w: img.w, h: img.h, gray, curved, dpi: img.dpi };
}

// The staff spacing of a page in pixels: the most common sum of a black run and the white run below it, down the
// columns (Audiveris measures it the same way). Not meaningful on a page without staves.
export function staffSpacing(gray, w, h) {
  const combo = new Uint32Array(256);
  for (let x = 0; x < w; x += 3) {
    let y = 0;
    while (y < h && gray[y * w + x] >= 128) y++;
    while (y < h) {
      let b = 0, wh = 0;
      while (y < h && gray[y * w + x] < 128) { b++; y++; }
      while (y < h && gray[y * w + x] >= 128) { wh++; y++; }
      if (y < h && b + wh < 256) combo[b + wh]++;
    }
  }
  let best = 4;
  for (let v = 4; v < 256; v++) if (combo[v] > combo[best]) best = v;
  return best;
}

// How much to scale a page drawn at 300 dpi so that Audiveris can read it: staff lines too close together (a small
// page, or a scan shrunk to fit one: Audiveris gives up under 11 pixels between lines) are drawn bigger, to about 20
// pixels; a page too big for Audiveris (over 20 million pixels) is drawn smaller. 1 for most pages.
export function pageScale(spacing, w, h, { minSpacing = 13, target = 20, maxPixels = 19.5e6 } = {}) {
  let f = spacing < minSpacing ? target / Math.max(4, spacing) : 1;
  f = Math.min(f, Math.sqrt(maxPixels / (w * h)));
  return Math.abs(f - 1) < 0.05 ? 1 : f;
}

// A PDF of grayscale pages (one image each, Flate-compressed), sized so that Audiveris, which draws every PDF page at
// 300 dpi, gets each page's pixels one for one
function writePdf(pages) {
  const objs = [];
  const add = (body) => { objs.push(body); return objs.length; };
  const catalog = add(null), tree = add(null);
  const kids = [];
  for (const p of pages) {
    const data = zlib.deflateSync(Buffer.from(p.gray.buffer, p.gray.byteOffset, p.gray.length), { level: 6 });
    const img = add(Buffer.concat([Buffer.from(`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length ${data.length} >>\nstream\n`), data, Buffer.from("\nendstream")]));
    const W = (p.w * 72) / 300, H = (p.h * 72) / 300;
    const content = Buffer.from(`q ${W.toFixed(2)} 0 0 ${H.toFixed(2)} 0 0 cm /Im0 Do Q`);
    const c = add(Buffer.concat([Buffer.from(`<< /Length ${content.length} >>\nstream\n`), content, Buffer.from("\nendstream")]));
    kids.push(add(Buffer.from(`<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 ${W.toFixed(2)} ${H.toFixed(2)}] /Resources << /XObject << /Im0 ${img} 0 R >> >> /Contents ${c} 0 R >>`)));
  }
  objs[catalog - 1] = Buffer.from(`<< /Type /Catalog /Pages ${tree} 0 R >>`);
  objs[tree - 1] = Buffer.from(`<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] /Count ${kids.length} >>`);
  const parts = [Buffer.from("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n", "latin1")];
  const offsets = [];
  let at = parts[0].length;
  objs.forEach((body, i) => {
    offsets.push(at);
    const b = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), body, Buffer.from("\nendobj\n")]);
    parts.push(b);
    at += b.length;
  });
  const xref = [`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`, ...offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`)].join("");
  parts.push(Buffer.from(`${xref}trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${at}\n%%EOF\n`));
  return Buffer.concat(parts);
}

// IN.pdf -> OUT.pdf, cleaned; returns { pages, curved: [pixels of curve per page] }
export async function cleanPdf(inFile, outFile, opts = {}) {
  const dir = await fs.mkdtemp(path.join(opts.tmp || os.tmpdir(), "clean-"));
  try {
    const dpi = opts.dpi || 300;
    await run(opts.pdftoppm || "pdftoppm", ["-r", String(dpi), "-gray", inFile, path.join(dir, "p")]);
    const files = (await fs.readdir(dir)).filter((f) => f.endsWith(".pgm")).sort();
    const pages = [], curved = [];
    const scaled = [];
    for (const [i, f] of files.entries()) {
      let img = { ...readPgm(await fs.readFile(path.join(dir, f))), dpi };
      await fs.rm(path.join(dir, f));
      // a page Audiveris couldn't read at this size is drawn again at a size it can
      const k = opts.rescale === false ? 1 : pageScale(staffSpacing(img.gray, img.w, img.h), img.w, img.h);
      if (k !== 1) {
        const r = Math.round(dpi * k);
        await run(opts.pdftoppm || "pdftoppm", ["-r", String(r), "-gray", "-f", String(i + 1), "-l", String(i + 1), inFile, path.join(dir, "s")]);
        const sf = (await fs.readdir(dir)).find((x) => x.startsWith("s") && x.endsWith(".pgm"));
        img = { ...readPgm(await fs.readFile(path.join(dir, sf))), dpi: r };
        await fs.rm(path.join(dir, sf));
        scaled.push({ page: i + 1, dpi: r });
      }
      const c = cleanPage(img, opts);
      curved.push(Math.round(c.curved));
      pages.push(c);
    }
    await fs.writeFile(outFile, writePdf(pages));
    return { pages: pages.length, curved, scaled };
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [a, b, ...flags] = process.argv.slice(2);
  const dpiFlag = flags.find((f) => f.startsWith("--dpi="));
  cleanPdf(a, b, { straight: !flags.includes("--no-straight"), contrast: !flags.includes("--no-contrast"), bw: flags.includes("--bw"), pencil: !flags.includes("--no-pencil"), ledgers: flags.includes("--ledgers"), rescale: !flags.includes("--no-rescale"), dpi: dpiFlag ? +dpiFlag.slice(6) : 300 }).then((r) => console.log(JSON.stringify(r)));
}
