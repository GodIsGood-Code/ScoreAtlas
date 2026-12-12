// The ScoreAtlas reading service: takes a PDF of sheet music, reads it with Audiveris, hands back MusicXML (.mxl).
// No dependencies beyond Node itself. Runs inside the Docker image (see Dockerfile) behind Caddy (HTTPS).
//
//   POST   /v1/read?name=Piece.pdf     body: the PDF (application/pdf)      → 202 { id, pages, position }
//   GET    /v1/jobs/:id                 → { state: queued|reading|done|failed, position, pages, page, files, error }
//   GET    /v1/jobs/:id/files/:name     → the .mxl
//   DELETE /v1/jobs/:id                 → removes the job and its files at once
//   POST   /v1/numbers                  body: { crops: [PNG as base64] }       → { texts: [digits read in each] }
//          (small pictures of the corner where a line of music starts, cut out by the app from the pianist's own pages,
//          so it can tell the printed bar numbers; nothing is kept)
//   GET    /v1/health                   → { ok, version, queued, reading }
//
// Privacy: files live only in DATA/jobs/<id>/, are deleted when the app has fetched them (DELETE) or KEEP_MIN after
// the reading ends, and everything is cleared at start. No names, addresses or files are logged; the rate limits keep
// only counts per device and address for the current day, in memory.

import http from "node:http";
import { spawn, execFile } from "node:child_process";
import { randomUUID, createHash } from "node:crypto";
import fs from "node:fs/promises";
import { createReadStream, createWriteStream } from "node:fs";
import path from "node:path";
import { cleanPdf } from "./clean.mjs";

const env = (k, d) => (process.env[k] === undefined || process.env[k] === "" ? d : process.env[k]);
export const CONFIG = {
  port: +env("PORT", 8080),
  data: env("DATA", "/data"),
  audiveris: env("AUDIVERIS", "/opt/audiveris/bin/Audiveris"),
  tesseract: env("TESSERACT", "tesseract"),
  clean: env("CLEAN", "1") === "1", // straighten and clean the pages before Audiveris reads them (clean.mjs)
  dailyNumbers: +env("DAILY_NUMBERS", 40), // bar-number readings per iPad a day
  workers: +env("WORKERS", 2),
  maxMB: +env("MAX_MB", 40),
  maxPages: +env("MAX_PAGES", 60),
  dailyJobs: +env("DAILY_JOBS", 10), // per iPad
  dailyPages: +env("DAILY_PAGES", 200),
  ipFactor: +env("IP_FACTOR", 4), // per internet address: several iPads may share one (a school's or church's Wi-Fi)
  queueMax: +env("QUEUE_MAX", 40),
  timeoutMin: +env("JOB_TIMEOUT_MIN", 45), // cleaned pages are read at 300 dpi: a 31-page concerto took 10.5 min on 4 cores
  keepMin: +env("KEEP_MIN", 60),
  origins: env("ORIGINS", "https://atlas619.com,https://www.atlas619.com,https://godisgood-code.github.io,capacitor://localhost,http://localhost:8765").split(",").map((s) => s.trim()),
  trustProxy: env("TRUST_PROXY", "1") === "1",
};
const VERSION = "10"; // raise when the reader changes: /v1/health shows it, so a deploy can be checked from outside

const jobs = new Map(); // id -> job
const queue = []; // ids waiting
let running = 0;
const counts = new Map(); // `${day}|${who}` -> { jobs, pages }

const day = () => new Date().toISOString().slice(0, 10);
const hash = (s) => createHash("sha256").update(s).digest("hex").slice(0, 16); // never keep addresses as they are
const safeName = (s) => (String(s || "music").replace(/\.pdf$/i, "").replace(/[^\p{L}\p{N} ._()-]+/gu, " ").trim().slice(0, 80) || "music");

function json(res, code, obj, headers = {}) {
  res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers });
  res.end(JSON.stringify(obj));
}

function cors(req, res) {
  const o = req.headers.origin;
  if (o && CONFIG.origins.includes(o)) {
    res.setHeader("Access-Control-Allow-Origin", o);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-ScoreAtlas-Device");
    res.setHeader("Access-Control-Max-Age", "86400");
  }
}

function clientIp(req) {
  const fwd = CONFIG.trustProxy && req.headers["x-forwarded-for"];
  return (fwd ? String(fwd).split(",")[0] : req.socket.remoteAddress || "").trim();
}

// Pages in a PDF: pdfinfo if it's there, else count page objects
async function pageCount(file) {
  const viaInfo = await new Promise((resolve) => execFile("pdfinfo", [file], { timeout: 15000 }, (err, out) => {
    const m = !err && /Pages:\s+(\d+)/.exec(out);
    resolve(m ? +m[1] : 0);
  }));
  if (viaInfo) return viaInfo;
  const text = (await fs.readFile(file)).toString("latin1");
  return (text.match(/\/Type\s*\/Page(?!s)/g) || []).length;
}

function position(id) { const i = queue.indexOf(id); return i < 0 ? 0 : i + 1; }

function publicJob(j) {
  return { id: j.id, state: j.state, position: position(j.id), pages: j.pages, page: j.page, files: j.files, error: j.error || null, reason: j.reason || null, skipped: j.skipped || [] };
}

// Why a reading failed, from what Audiveris said along the way (only these signs are kept, never the music):
// { code, pages } with code one of no-staves (no staff lines found: not sheet music, or very faint), low-res (staff
// lines too close together: a small or blurry scan), page-error (Audiveris broke down on a page), timeout, unknown
export function failureReason(signs, timedOut) {
  if (timedOut) return { code: "timeout", pages: [] };
  // (a one-page PDF's lines carry no page number: page 1)
  const pagesWith = (re) => [...new Set(signs.filter((x) => re.test(x.text)).map((x) => x.page || 1))].sort((a, b) => a - b);
  const lowRes = pagesWith(/too low interline/i);
  if (lowRes.length) return { code: "low-res", pages: lowRes };
  const noStaves = pagesWith(/No regularly spaced lines found|No significant black lines found|flagged as invalid|raw line clusters: 0 /i);
  const broke = pagesWith(/Error in performing/);
  if (broke.length) return { code: "page-error", pages: broke };
  if (noStaves.length) return { code: "no-staves", pages: noStaves };
  return { code: "unknown", pages: [] };
}

async function removeJob(id) {
  const j = jobs.get(id);
  if (!j) return;
  jobs.delete(id);
  const qi = queue.indexOf(id);
  if (qi >= 0) queue.splice(qi, 1);
  if (j.child) { try { j.child.kill("SIGKILL"); } catch {} }
  await fs.rm(j.dir, { recursive: true, force: true }).catch(() => {});
}

async function findFiles(dir, ext) {
  const out = [];
  for (const e of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await findFiles(p, ext)));
    else if (e.name.toLowerCase().endsWith(ext)) out.push(p);
  }
  return out.sort();
}

function pump() {
  while (running < CONFIG.workers && queue.length) {
    const id = queue.shift();
    const j = jobs.get(id);
    if (j) read(j);
  }
}

function read(j) {
  running++;
  j.state = "reading";
  j.page = 0;
  j.started = Date.now();
  // Straightened, cleaner pages first (a curved scan of a bound book confuses Audiveris: on one concerto it read 15
  // bars for 12 and garbled the parts, cleaned it read 12); if that fails for any reason, the PDF as it came
  const input = path.join(j.dir, "in.pdf"), cleaned = path.join(j.dir, "clean.pdf");
  const prepared = CONFIG.clean
    ? cleanPdf(input, cleaned, { tmp: j.dir }).then(() => cleaned, (e) => { console.log("cleaning failed:", e && e.message); return input; })
    : Promise.resolve(input);
  prepared.then((file) => {
    if (!jobs.has(j.id)) { running--; pump(); return; } // cancelled while cleaning
    startAudiveris(j, file);
  });
}

function startAudiveris(j, file) {
  const outDir = path.join(j.dir, "out");
  // Audiveris starts a new movement at any line of music that sits to the right of the line above or below: on scans
  // (crooked pages, strips pasted slightly askew) that split one piece into several "movements", and the app adds only
  // the first one, so the rest of the piece wasn't followed (4 of 30 public scanned pieces). With the switch off a PDF is
  // one piece: a PDF of several movements is followed across all of them.
  const args = ["-batch", "-export", "-constant", "org.audiveris.omr.sheet.ProcessingSwitches.indentations=false", "-output", outDir, file];
  const child = spawn(CONFIG.audiveris, args, { cwd: j.dir, stdio: ["ignore", "pipe", "pipe"] });
  j.child = child;
  let tail = "", rest = "";
  j.signs = [];
  j.done = null;
  const onData = (buf) => {
    const s = buf.toString();
    tail = (tail + s).slice(-4000);
    const lines = (rest + s).split("\n");
    rest = lines.pop().slice(-2000); // a line cut between two chunks is read with the next
    // the lines that explain a failure, with the page they're about ("[name#3]")
    for (const line of lines) {
      // our patched Audiveris exports the pages read when another fails: "... exporting the 3 sheets done: [#1#2#4]"
      const d = /exporting the \d+ sheets done: \[([#\d]+)\]/.exec(line);
      if (d) j.done = d[1].split("#").filter(Boolean).map(Number);
      if (!/too low interline|No regularly spaced lines|No significant black lines|flagged as invalid|Error in performing|raw line clusters: 0 /i.test(line)) continue;
      const m = /#(\d+)\]/.exec(line);
      if (j.signs.length < 50) j.signs.push({ page: m ? +m[1] : 0, text: line.slice(0, 300) });
    }
    // Audiveris says "Loaded image #N" as it starts each page
    for (const m of s.matchAll(/Loaded image #(\d+)/g)) j.page = Math.max(j.page, +m[1]);
  };
  child.stdout.on("data", onData);
  child.stderr.on("data", onData);
  const timer = setTimeout(() => { j.timedOut = true; try { child.kill("SIGKILL"); } catch {} }, CONFIG.timeoutMin * 60000);
  child.on("close", async (code) => {
    clearTimeout(timer);
    j.child = null;
    running--;
    try {
      if (!jobs.has(j.id)) return; // removed meanwhile
      const found = await findFiles(outDir, ".mxl");
      // nothing read from the cleaned pages: try the PDF as it came, once (cleaning helps most scans, not every one)
      const original = path.join(j.dir, "in.pdf");
      if (!found.length && file !== original && !j.timedOut && !j.retried) {
        j.retried = true;
        j.signs = [];
        j.page = 0;
        console.log("nothing read from the cleaned pages: trying the original PDF");
        running++; // startAudiveris counts itself out again when it closes
        startAudiveris(j, original);
        return;
      }
      if (found.length) {
        // name them after the piece; movements keep Audiveris's ".mvtN"
        j.files = [];
        for (const f of found) {
          const mvt = /\.(mvt\d+)\.mxl$/i.exec(f);
          const name = `${j.name}${mvt ? "." + mvt[1] : ""}.mxl`;
          await fs.rename(f, path.join(j.dir, name));
          j.files.push(name);
        }
        // pages Audiveris broke down on while the others were read (not blank pages: those aren't music)
        if (j.done && j.pages) j.skipped = Array.from({ length: j.pages }, (_, i) => i + 1).filter((p) => !j.done.includes(p) && j.signs.some((x) => x.page === p && /Error in performing/.test(x.text)));
        j.state = "done";
      } else {
        j.state = "failed";
        j.error = j.timedOut ? "Reading took too long." : "Audiveris couldn't read music in this PDF.";
        j.reason = failureReason(j.signs, j.timedOut);
        if (code && !j.timedOut) console.log(`job failed (exit ${code}): ${tail.split("\n").slice(-3).join(" | ").slice(0, 300)}`);
      }
      j.page = j.pages;
      await fs.rm(outDir, { recursive: true, force: true }).catch(() => {});
      await fs.rm(path.join(j.dir, "in.pdf"), { force: true }).catch(() => {});
      await fs.rm(path.join(j.dir, "clean.pdf"), { force: true }).catch(() => {});
      j.ended = Date.now();
      console.log(`job ${j.state}: ${j.pages} pages in ${Math.round((j.ended - j.started) / 1000)} s`);
    } finally {
      pump();
    }
  });
}

// Count against today's limits; false if over
function allow(who, pages) {
  const d = day();
  for (const k of [...counts.keys()]) if (!k.startsWith(d)) counts.delete(k);
  const cs = who.map((w) => counts.get(`${d}|${w}`) || { jobs: 0, pages: 0 });
  const over = (c, i) => { const f = who[i].startsWith("ip:") ? CONFIG.ipFactor : 1; return c.jobs + 1 > CONFIG.dailyJobs * f || c.pages + pages > CONFIG.dailyPages * f; };
  if (cs.some(over)) return false;
  who.forEach((w, i) => counts.set(`${d}|${w}`, { jobs: cs[i].jobs + 1, pages: cs[i].pages + pages }));
  return true;
}

async function handleRead(req, res, url) {
  if (queue.length >= CONFIG.queueMax) return json(res, 503, { error: "The reader is busy right now. Try again in a few minutes." });
  const len = +(req.headers["content-length"] || 0);
  if (len > CONFIG.maxMB * 1048576) return json(res, 413, { error: `That PDF is over ${CONFIG.maxMB} MB.` });
  const id = randomUUID();
  const dir = path.join(CONFIG.data, "jobs", id);
  await fs.mkdir(dir, { recursive: true });
  const file = path.join(dir, "in.pdf");
  // receive the body, stopping at the size limit
  let size = 0, tooBig = false;
  await new Promise((resolve, reject) => {
    const out = createWriteStream(file);
    req.on("data", (c) => {
      size += c.length;
      if (size > CONFIG.maxMB * 1048576) { tooBig = true; req.unpipe(out); out.end(); req.resume(); }
    });
    req.pipe(out);
    out.on("finish", resolve);
    out.on("error", reject);
    req.on("error", reject);
  }).catch(() => { tooBig = tooBig || false; });
  const fail = async (code, msg) => { await fs.rm(dir, { recursive: true, force: true }).catch(() => {}); json(res, code, { error: msg }); };
  if (tooBig) return fail(413, `That PDF is over ${CONFIG.maxMB} MB.`);
  const head = Buffer.alloc(5);
  const fh = await fs.open(file, "r");
  await fh.read(head, 0, 5, 0);
  await fh.close();
  if (head.toString("latin1") !== "%PDF-") return fail(415, "That file isn't a PDF.");
  const pages = await pageCount(file);
  if (!pages) return fail(422, "That PDF has no pages ScoreAtlas can read.");
  if (pages > CONFIG.maxPages) return fail(413, `That PDF has ${pages} pages; the reader takes up to ${CONFIG.maxPages}.`);
  const device = String(req.headers["x-scoreatlas-device"] || "").slice(0, 64);
  const who = [`ip:${hash(clientIp(req))}`, ...(device ? [`dev:${hash(device)}`] : [])];
  // the same PDF from the same iPad while it's still waiting or being read (a button tapped twice): the same reading
  const sum = createHash("sha256").update(await fs.readFile(file)).digest("hex");
  const sender = who[who.length - 1];
  const twin = [...jobs.values()].find((x) => x.sum === sum && x.sender === sender && (x.state === "queued" || x.state === "reading"));
  if (twin) { await fs.rm(dir, { recursive: true, force: true }).catch(() => {}); return json(res, 202, publicJob(twin)); }
  if (!allow(who, pages)) return fail(429, "You've read a lot of music today. Try again tomorrow.");
  const j = { id, dir, name: safeName(url.searchParams.get("name")), pages, page: 0, state: "queued", files: [], created: Date.now(), sum, sender };
  jobs.set(id, j);
  queue.push(id);
  pump();
  json(res, 202, publicJob(j));
}

// Bar numbers: the app sends small pictures (the top-left corner of each line of music on the pianist's pages) and
// gets back the digits Tesseract reads in each. Pictures are written to a scratch folder, read, and deleted at once.
const numberCounts = new Map(); // `${day}|${who}` -> requests
async function handleNumbers(req, res) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > 6 * 1048576) return json(res, 413, { error: "Too many pictures at once." });
    chunks.push(c);
  }
  let crops;
  try { crops = JSON.parse(Buffer.concat(chunks).toString("utf8")).crops; } catch { crops = null; }
  if (!Array.isArray(crops) || !crops.length || crops.length > 400) return json(res, 400, { error: "Send { crops: [...] } with 1 to 400 pictures." });
  const device = String(req.headers["x-scoreatlas-device"] || "").slice(0, 64);
  const who = device ? `dev:${hash(device)}` : `ip:${hash(clientIp(req))}`;
  const d = day();
  for (const k of [...numberCounts.keys()]) if (!k.startsWith(d)) numberCounts.delete(k);
  const n = numberCounts.get(`${d}|${who}`) || 0;
  if (n >= CONFIG.dailyNumbers * (who.startsWith("ip:") ? CONFIG.ipFactor : 1)) return json(res, 429, { error: "Too many bar-number readings today. Try again tomorrow." });
  numberCounts.set(`${d}|${who}`, n + 1);
  const dir = path.join(CONFIG.data, "numbers", randomUUID());
  await fs.mkdir(dir, { recursive: true });
  const texts = new Array(crops.length).fill("");
  try {
    const one = async (i) => {
      const buf = Buffer.from(String(crops[i] || "").replace(/^data:image\/png;base64,/, ""), "base64");
      if (buf.length < 8 || buf.length > 200000 || buf.readUInt32BE(0) !== 0x89504e47) return; // not a PNG
      const f = path.join(dir, `${i}.png`);
      await fs.writeFile(f, buf);
      texts[i] = await new Promise((resolve) => {
        execFile(CONFIG.tesseract, [f, "-", "--psm", "6", "-c", "tessedit_char_whitelist=0123456789"],
          // Tesseract's own language data (the Ubuntu package's), not the older data kept for Audiveris, which reads
          // stray 1s into small bar numbers ("101" for 10)
          { timeout: 15000, env: { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== "TESSDATA_PREFIX")), OMP_THREAD_LIMIT: "1" } },
          (err, out) => resolve(err ? "" : String(out).replace(/\s+/g, " ").trim().slice(0, 40)));
      });
    };
    let next = 0;
    await Promise.all([0, 1].map(async () => { while (next < crops.length) await one(next++); }));
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
  json(res, 200, { texts });
}

export async function handle(req, res) {
  cors(req, res);
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
  const url = new URL(req.url, "http://x");
  const parts = url.pathname.split("/").filter(Boolean);
  try {
    if (req.method === "GET" && url.pathname === "/v1/health") {
      return json(res, 200, { ok: true, version: VERSION, queued: queue.length, reading: running });
    }
    if (req.method === "POST" && url.pathname === "/v1/read") return await handleRead(req, res, url);
    if (req.method === "POST" && url.pathname === "/v1/numbers") return await handleNumbers(req, res);
    if (parts[0] === "v1" && parts[1] === "jobs" && parts[2]) {
      const j = jobs.get(parts[2]);
      if (!j) return json(res, 404, { error: "That reading isn't on the server any more. Try again." });
      if (req.method === "DELETE" && parts.length === 3) { await removeJob(j.id); res.writeHead(204); return res.end(); }
      if (req.method === "GET" && parts.length === 3) return json(res, 200, publicJob(j));
      if (req.method === "GET" && parts[3] === "files" && parts[4]) {
        const name = decodeURIComponent(parts[4]);
        if (j.state !== "done" || !j.files.includes(name)) return json(res, 404, { error: "No such file." });
        const p = path.join(j.dir, name);
        const st = await fs.stat(p);
        res.writeHead(200, { "Content-Type": "application/vnd.recordare.musicxml", "Content-Length": st.size, "Cache-Control": "no-store" });
        return createReadStream(p).pipe(res);
      }
    }
    json(res, 404, { error: "Not found." });
  } catch (e) {
    console.log("error:", e && e.message);
    if (!res.headersSent) json(res, 500, { error: "Something went wrong on the server." });
  }
}

// Old jobs go: KEEP_MIN after they end, and anything older than a day
async function sweep() {
  const now = Date.now();
  for (const j of [...jobs.values()]) {
    if ((j.ended && now - j.ended > CONFIG.keepMin * 60000) || now - j.created > 86400000) await removeJob(j.id);
  }
}

export async function start() {
  await fs.rm(path.join(CONFIG.data, "jobs"), { recursive: true, force: true }).catch(() => {});
  await fs.mkdir(path.join(CONFIG.data, "jobs"), { recursive: true });
  const server = http.createServer(handle);
  server.requestTimeout = 10 * 60000; // slow uploads on hotel Wi-Fi
  setInterval(sweep, 60000).unref();
  await new Promise((r) => server.listen(CONFIG.port, r));
  console.log(`ScoreAtlas reader on port ${CONFIG.port}, ${CONFIG.workers} at a time`);
  return server;
}

if (import.meta.url === `file://${process.argv[1]}`) start();
