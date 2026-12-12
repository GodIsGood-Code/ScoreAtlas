// "Read the music for me": sends a piece's PDF to ScoreAtlas's reading server (Audiveris on api.atlas619.com, see
// server/), follows its progress, and brings the sheet music (MusicXML) back. Readings carry on while the pianist
// does other things, and after the app is closed and opened again (the list is kept in localStorage "pt-reading").
// The server deletes the PDF once it's read and the sheet music once it's fetched.

export const READER_URL = (() => { try { return localStorage.getItem("pt-reader-url") || "https://api.atlas619.com"; } catch { return "https://api.atlas619.com"; } })();
const LIST = "pt-reading";

function deviceId() {
  try {
    let id = localStorage.getItem("pt-device");
    if (!id) { id = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2)); localStorage.setItem("pt-device", id); }
    return id;
  } catch { return ""; }
}

export class Reader {
  // onReady(job, files: [{ name, bytes }]) when sheet music has come back; onChange() whenever a status changes
  constructor({ onReady, onChange, url = READER_URL, every = 3000 }) {
    Object.assign(this, { onReady, onChange, url, every });
    this.jobs = [];
    try { this.jobs = JSON.parse(localStorage.getItem(LIST) || "[]"); } catch {}
    // an upload the app was closed during never reached the server
    for (const j of this.jobs) if (j.state === "sending") Object.assign(j, { state: "failed", error: "Sending the PDF was interrupted. Try again." });
    // one reading per piece (versions before 0.6.0.2 could start several): keep the newest, and tell the server to drop
    // the others so they don't hold up the queue
    const keep = new Map();
    for (const j of this.jobs) {
      const k = keep.get(j.key);
      if (!k || (j.started || 0) > (k.started || 0)) keep.set(j.key, j);
    }
    for (const j of this.jobs) if (keep.get(j.key) !== j && j.id && j.state !== "failed") fetch(`${this.url}/v1/jobs/${j.id}`, { method: "DELETE" }).catch(() => {});
    if (keep.size !== this.jobs.length) { this.jobs = [...keep.values()]; try { localStorage.setItem(LIST, JSON.stringify(this.jobs)); } catch {} }
    this.timer = 0;
    if (this.jobs.some((j) => j.state === "queued" || j.state === "reading" || j.state === "fetching")) this.schedule(500);
  }

  save() { try { localStorage.setItem(LIST, JSON.stringify(this.jobs)); } catch {} if (this.onChange) this.onChange(); }

  // the reading for a piece, if any: { key, name, state: queued|reading|fetching|failed, page, pages, position, error }
  of(key) { return this.jobs.find((j) => j.key === key) || null; }
  get active() { return this.jobs.filter((j) => j.state !== "failed"); }

  // other: { name, pages } when the PDF sent is a cleaner copy of the piece, not the PDF the pianist reads from
  async start(key, name, pdfBytes, other = null) {
    const old = this.of(key);
    if (old && old.state !== "failed") return old; // already sending or being read: a second tap does nothing
    if (old) this.forget(key);
    // counted at once, before the upload (which takes a few seconds), so the button shows progress straight away and
    // nothing can start a second reading of this piece meanwhile
    const job = { key, name, id: null, state: "sending", page: 0, pages: 0, position: 0, started: Date.now(), misses: 0, other };
    this.jobs.push(job);
    this.save();
    const fail = (msg) => { this.jobs = this.jobs.filter((x) => x !== job); this.save(); throw new Error(msg); };
    let res, body;
    try {
      res = await fetch(`${this.url}/v1/read?name=${encodeURIComponent(name)}`, {
        method: "POST", body: pdfBytes, headers: { "Content-Type": "application/pdf", "X-ScoreAtlas-Device": deviceId() },
      });
      body = await res.json().catch(() => ({}));
    } catch {
      return fail("Can't reach the ScoreAtlas reader. Check the internet connection and try again.");
    }
    if (res.status !== 202) return fail(body.error || `The reader said no (${res.status}).`);
    if (!this.jobs.includes(job)) { fetch(`${this.url}/v1/jobs/${body.id}`, { method: "DELETE" }).catch(() => {}); return null; } // cancelled meanwhile
    Object.assign(job, { id: body.id, state: body.state, pages: body.pages, position: body.position });
    this.save();
    this.schedule(this.every);
    return job;
  }

  // stop following a reading (and tell the server to throw it away)
  forget(key) {
    const j = this.of(key);
    if (!j) return;
    this.jobs = this.jobs.filter((x) => x !== j);
    if (j.id && j.state !== "failed") fetch(`${this.url}/v1/jobs/${j.id}`, { method: "DELETE" }).catch(() => {});
    this.save();
  }

  schedule(ms) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.poll(), ms);
  }

  async poll() {
    const live = this.jobs.filter((j) => j.state === "queued" || j.state === "reading" || j.state === "fetching");
    for (const j of live) {
      try {
        const res = await fetch(`${this.url}/v1/jobs/${j.id}`, { cache: "no-store" });
        const s = await res.json().catch(() => ({}));
        j.misses = 0;
        if (res.status === 404) { Object.assign(j, { state: "failed", error: "The reading was lost on the server (it may have restarted). Try again." }); continue; }
        if (!res.ok) continue;
        Object.assign(j, { page: s.page, pages: s.pages, position: s.position });
        if (s.state === "failed") { Object.assign(j, { state: "failed", error: s.error || "Audiveris couldn't read this PDF.", reason: s.reason || null }); continue; }
        if (s.state === "done") {
          j.state = "fetching";
          j.skipped = s.skipped || [];
          const files = [];
          for (const name of s.files) {
            const f = await fetch(`${this.url}/v1/jobs/${j.id}/files/${encodeURIComponent(name)}`, { cache: "no-store" });
            if (!f.ok) throw new Error(String(f.status));
            files.push({ name, bytes: new Uint8Array(await f.arrayBuffer()) });
          }
          fetch(`${this.url}/v1/jobs/${j.id}`, { method: "DELETE" }).catch(() => {});
          this.jobs = this.jobs.filter((x) => x !== j);
          this.save();
          try { await this.onReady(j, files); } catch (e) { console.warn("reader: couldn't add the sheet music", e); }
          continue;
        }
        j.state = s.state;
      } catch {
        // offline for a moment: keep trying (a reading waits on the server for an hour)
        j.misses = (j.misses || 0) + 1;
      }
    }
    this.save();
    if (this.jobs.some((j) => j.state === "queued" || j.state === "reading" || j.state === "fetching")) {
      const offline = live.some((j) => j.misses > 3);
      this.schedule(offline ? 15000 : this.every);
    }
  }
}

// The bar numbers printed where lines of music start on the pianist's pages: small pictures of those corners go to
// the reader, which sends back the digits it reads in each (nothing is kept on the server)
export async function readNumbers(crops, url = READER_URL) {
  const res = await fetch(`${url}/v1/numbers`, {
    method: "POST", body: JSON.stringify({ crops }), headers: { "Content-Type": "application/json", "X-ScoreAtlas-Device": deviceId() },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !Array.isArray(body.texts)) throw new Error(body.error || `The reader said no (${res.status}).`);
  return body.texts;
}

// A short status for the library and the Piece panel
export function readingText(j) {
  if (!j) return "";
  if (j.state === "failed") return failureText(j);
  if (j.state === "fetching") return "Almost ready…";
  if (j.state === "sending") return "Sending the PDF…";
  if (j.state === "queued") return j.position > 1 ? `Waiting to be read (${j.position - 1} ahead)…` : "Waiting to be read…";
  const what = j.other ? "Reading the cleaner copy" : "Reading the music";
  if (j.page) return `${what}: page ${Math.min(j.page, j.pages)} of ${j.pages}…`;
  return `${what}…`;
}

// How far along a reading is, 0 to 1 (null while waiting or sending: no way to tell yet)
export function readingShare(j) {
  if (!j || j.state === "failed") return null;
  if (j.state === "fetching") return 1;
  if (j.state === "reading" && j.pages) return Math.max(0.04, Math.min(1, (Math.max(1, j.page) - 0.5) / j.pages));
  return null;
}

// Why a reading failed, in plain words, from the reason the reader sends back (server/reader.mjs failureReason)
const pagesText = (pages) => !pages || !pages.length ? "" : pages.length === 1 ? ` on page ${pages[0]}` : pages.length <= 4 ? ` on pages ${pages.slice(0, -1).join(", ")} and ${pages[pages.length - 1]}` : ` on ${pages.length} pages`;
export function failureText(j) {
  const r = j.reason, on = r ? pagesText(r.pages) : "";
  const copy = j.other ? "the cleaner copy" : "this PDF";
  if (!r) return j.error || `Couldn't read the music in ${copy}.`;
  switch (r.code) {
    case "no-staves": return `The reader found no staff lines${on}. If that's a cover or a page of words, take it out (Edit pages) and try again; if it's music, the scan may be too faint.`;
    case "low-res": return `The staff lines${on} are too small or blurry for the reader. A sharper scan (300 dpi) or a cleaner copy usually works.`;
    case "page-error": return `The reader got stuck${on}: something there confused it. A cleaner copy usually works, or take that page out (Edit pages).`;
    case "timeout": return `Reading ${copy} took too long: it may be very long or very dense. Try a shorter part (Edit pages can make a copy with fewer pages).`;
    default: return `The reader couldn't make out the music in ${copy}. A cleaner, straighter copy usually works.`;
  }
}
