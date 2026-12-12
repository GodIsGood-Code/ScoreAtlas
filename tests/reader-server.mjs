// The reading service (server/reader.mjs) with a stand-in Audiveris (or the real one: AUDIVERIS=path and REAL=1).
//   node tests/reader-server.mjs
//   REAL=1 AUDIVERIS=/opt/omr/audiveris/app/build/install/app/bin/Audiveris TESSDATA_PREFIX=... node tests/reader-server.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REAL = process.env.REAL === "1";
Object.assign(process.env, {
  PORT: "8791", DATA: fs.mkdtempSync(path.join(os.tmpdir(), "reader-")), WORKERS: "1", DAILY_JOBS: "4", IP_FACTOR: "3", MAX_PAGES: "10", KEEP_MIN: "60", TRUST_PROXY: "0",
});
if (!REAL) process.env.AUDIVERIS = path.join(HERE, "fake-audiveris.sh");
const { start, CONFIG } = await import("../server/reader.mjs");
const server = await start();
const B = `http://localhost:${CONFIG.port}`;
const results = [];
const check = (name, ok, extra = "") => results.push(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  (" + extra + ")" : ""}`);
const pdf = fs.readFileSync(path.join(HERE, REAL ? "../samples/warm-ups.pdf" : "fixtures/aba_dc.pdf"));
const send = (body, name = "Song.pdf", headers = {}) => fetch(`${B}/v1/read?name=${encodeURIComponent(name)}`, { method: "POST", body, headers: { "Content-Type": "application/pdf", "X-ScoreAtlas-Device": "dev-1", Origin: "capacitor://localhost", ...headers } });
const until = async (id, ms) => {
  const t = Date.now(), seen = new Set();
  for (;;) {
    const j = await (await fetch(`${B}/v1/jobs/${id}`)).json();
    seen.add(`${j.state}:${j.page}`);
    if (j.state === "done" || j.state === "failed" || Date.now() - t > ms) return { ...j, seen: [...seen] };
    await new Promise((r) => setTimeout(r, 200));
  }
};

const h = await (await fetch(`${B}/v1/health`)).json();
check("health", h.ok === true);
const pre = await fetch(`${B}/v1/read`, { method: "OPTIONS", headers: { Origin: "capacitor://localhost", "Access-Control-Request-Method": "POST" } });
check("the iPad app may call it (CORS)", pre.status === 204 && pre.headers.get("access-control-allow-origin") === "capacitor://localhost");
const other = await fetch(`${B}/v1/health`, { headers: { Origin: "https://evil.example" } });
check("other websites may not", !other.headers.get("access-control-allow-origin"));

const t0 = Date.now();
let r = await send(pdf, "Song in A A B A form (1).pdf");
let j = await r.json();
check("a PDF is taken", r.status === 202 && j.id && j.pages >= 1, `${r.status} ${JSON.stringify(j)}`);
const done = await until(j.id, REAL ? 300000 : 20000);
check("it is read into sheet music", done.state === "done" && done.files.length >= 1, `${done.state} ${JSON.stringify(done.files)} in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
check("progress shows the page being read", done.seen.some((s) => /^reading:[1-9]/.test(s)), done.seen.join(" "));
const f = await fetch(`${B}/v1/jobs/${j.id}/files/${encodeURIComponent(done.files[0])}`);
const bytes = Buffer.from(await f.arrayBuffer());
check("the file comes back (a zipped MusicXML)", f.status === 200 && bytes[0] === 0x50 && bytes[1] === 0x4b, `${done.files[0]}, ${bytes.length} bytes`);
const dir = path.join(process.env.DATA, "jobs", j.id);
check("the uploaded PDF is gone once read", !fs.existsSync(path.join(dir, "in.pdf")));
await fetch(`${B}/v1/jobs/${j.id}`, { method: "DELETE" });
check("deleting removes everything", !fs.existsSync(dir) && (await fetch(`${B}/v1/jobs/${j.id}`)).status === 404);

if (!REAL) {
  r = await send(Buffer.from("hello, not a pdf"));
  check("a file that isn't a PDF is refused", r.status === 415, String(r.status));
  // a PDF with too many pages
  const big = Buffer.from("%PDF-1.4\n" + Array.from({ length: 12 }, () => "<< /Type /Page >>").join("\n") + "\n%%EOF");
  r = await send(big);
  check("over the page limit is refused", r.status === 413 && /12 pages/.test((await r.json()).error));
  // a reading that fails
  process.env.FAKE_FAIL = "1";
  r = await send(pdf);
  j = await r.json();
  const bad = await until(j.id, 20000);
  check("a failed reading says so", bad.state === "failed" && /couldn't read/.test(bad.error), bad.error);
  delete process.env.FAKE_FAIL;
  // a page breaks down while the others are read: the reading is done, and says which page was skipped
  process.env.FAKE_PARTIAL = "1";
  r = await send(Buffer.concat([pdf, Buffer.from("\n% partial\n")]), "Partial.pdf", { "X-ScoreAtlas-Device": "dev-5" });
  j = await r.json();
  const part = await until(j.id, 20000);
  check("a page that breaks down is skipped, the rest is read", part.state === "done" && JSON.stringify(part.skipped) === "[2]", `${part.state} ${JSON.stringify(part.skipped)} of ${part.pages}`);
  delete process.env.FAKE_PARTIAL;
  // nothing read from the cleaned pages: the original PDF is tried and read
  process.env.FAKE_FAIL_CLEAN = "1";
  r = await send(Buffer.concat([pdf, Buffer.from("\n% fallback\n")]), "Fallback.pdf", { "X-ScoreAtlas-Device": "dev-4" });
  j = await r.json();
  const fb = await until(j.id, 20000);
  check("if the cleaned pages can't be read, the original PDF is", fb.state === "done", fb.state + " " + (fb.error || ""));
  delete process.env.FAKE_FAIL_CLEAN;
  // queue: one at a time
  process.env.FAKE_SLOW = "1";
  const variant = (n) => Buffer.concat([pdf, Buffer.from(`\n% copy ${n}\n`)]); // a different file each time
  const a = await (await send(variant("A"), "A.pdf", { "X-ScoreAtlas-Device": "dev-2" })).json();
  const b = await (await send(variant("B"), "B.pdf", { "X-ScoreAtlas-Device": "dev-2" })).json();
  check("a second piece waits its turn", b.position === 1 || b.state === "queued", JSON.stringify(b));
  const again = await (await send(variant("B"), "B.pdf", { "X-ScoreAtlas-Device": "dev-2" })).json();
  check("the same PDF sent twice from one iPad is one reading", again.id === b.id, `${again.id} vs ${b.id}`);
  // the daily limit (4 per device)
  r = await send(variant("C"), "C.pdf", { "X-ScoreAtlas-Device": "dev-2" });
  const r2 = await send(variant("D"), "D.pdf", { "X-ScoreAtlas-Device": "dev-2" });
  const r3 = await send(variant("E"), "E.pdf", { "X-ScoreAtlas-Device": "dev-2" });
  check("the daily limit holds (4 a day for this iPad)", r.status === 202 && r2.status === 202 && r3.status === 429, `${r.status} ${r2.status} ${r3.status}`);
  await until(b.id, 20000);
  delete process.env.FAKE_SLOW;
  check("an unknown reading is 404", (await fetch(`${B}/v1/jobs/nope`)).status === 404);
}

// bar numbers printed on the pianist's pages (needs Tesseract installed)
{
  const png = (n) => fs.readFileSync(path.join(HERE, `fixtures/barnumber-${n}.png`)).toString("base64");
  const r = await fetch(`${B}/v1/numbers`, { method: "POST", body: JSON.stringify({ crops: [png(185), png(77), "not a picture"] }), headers: { "Content-Type": "application/json", "X-ScoreAtlas-Device": "dev-3", Origin: "capacitor://localhost" } });
  const j = await r.json().catch(() => ({}));
  check("bar numbers are read from little pictures", r.status === 200 && j.texts && j.texts[0] === "185" && j.texts[1] === "77" && j.texts[2] === "", `${r.status} ${JSON.stringify(j)}`);
  const bad = await fetch(`${B}/v1/numbers`, { method: "POST", body: "{}", headers: { "Content-Type": "application/json" } });
  check("a bar-number request without pictures is refused", bad.status === 400);
  check("nothing is left behind", !fs.existsSync(path.join(process.env.DATA, "numbers")) || fs.readdirSync(path.join(process.env.DATA, "numbers")).length === 0);
}

// the server's copy of the layout code (it straightens pages before reading) must match the app's
check("server/layout.js is the same as engine/layout.js", fs.readFileSync(path.join(HERE, "../server/layout.js"), "utf8") === fs.readFileSync(path.join(HERE, "../engine/layout.js"), "utf8"), "copy engine/layout.js to server/");
{
  const { cleanPdf } = await import("../server/clean.mjs");
  const out = path.join(process.env.DATA, "cleaned.pdf");
  const r = await cleanPdf(path.join(HERE, "fixtures/scan-test.pdf"), out);
  const head = fs.readFileSync(out).subarray(0, 5).toString("latin1");
  check("pages are cleaned into a new PDF before reading", r.pages === 3 && head === "%PDF-", JSON.stringify(r));
}
{
  // pages whose staff lines are too close for Audiveris (under 13 px apart at 300 dpi) are drawn larger, and pages too
  // big for it (over 20 million pixels) smaller; others stay as they are
  const { staffSpacing, pageScale } = await import("../server/clean.mjs");
  const w = 400, h = 300, staff = (sp) => {
    const g = new Uint8Array(w * h).fill(255);
    for (let s = 0; s < 3; s++) for (let l = 0; l < 5; l++) { const y = 20 + s * 90 + l * sp; for (let x = 10; x < w - 10; x++) { g[y * w + x] = 0; g[(y + 1) * w + x] = 0; } }
    return g;
  };
  const s7 = staffSpacing(staff(7), w, h), s16 = staffSpacing(staff(16), w, h);
  check("staff spacing is measured", s7 === 7 && s16 === 16, `${s7} ${s16}`);
  check("small staves are drawn larger, big pages smaller, the rest kept", Math.abs(pageScale(7, 1157, 1631) - 20 / 7) < 0.01 && pageScale(16, 2550, 3300) === 1 && Math.abs(pageScale(16, 5479, 7725) - Math.sqrt(19.5e6 / (5479 * 7725))) < 0.001, `${pageScale(7, 1157, 1631)} ${pageScale(16, 2550, 3300)} ${pageScale(16, 5479, 7725)}`);
}
{
  // pencil (gray, never near-black) is taken out; a printed ledger line (gray on a scan too, but short, flat and
  // straight) stays with the ledger rule; a notehead (black) always stays
  const { removePencil } = await import("../server/clean.mjs");
  const w = 200, h = 100, page = () => { const g = new Uint8Array(w * h).fill(255);
    for (let y = 20; y < 26; y++) for (let x = 20; x < 54; x++) g[y * w + x] = 140; // ledger line 34 x 6 px
    for (let a = 0; a < 6.3; a += 0.01) { const x = Math.round(120 + 25 * Math.cos(a)), y = Math.round(50 + 25 * Math.sin(a)); g[y * w + x] = g[y * w + x + 1] = 150; } // pencil circle
    for (let y = 70; y < 80; y++) for (let x = 20; x < 34; x++) g[y * w + x] = 10; // notehead
    return g; };
  const g = page();
  removePencil(g, w, h, { ledgers: true });
  check("pencil is taken out, ledger lines (with the ledger rule) and notes stay", g[22 * w + 30] === 140 && g[50 * w + 145] === 255 && g[75 * w + 25] === 10);
  const g2 = page();
  removePencil(g2, w, h);
  check("by default the ledger line goes with the pencil (as shipped)", g2[22 * w + 30] === 255 && g2[50 * w + 145] === 255 && g2[75 * w + 25] === 10);
}

console.log(results.join("\n"));
server.close();
process.exit(results.some((x) => x.startsWith("FAIL")) ? 1 : 0);
