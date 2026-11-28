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
    this.timer = 0;
    if (this.jobs.some((j) => j.state === "queued" || j.state === "reading" || j.state === "fetching")) this.schedule(500);
  }

  save() { try { localStorage.setItem(LIST, JSON.stringify(this.jobs)); } catch {} if (this.onChange) this.onChange(); }

  // the reading for a piece, if any: { key, name, state: queued|reading|fetching|failed, page, pages, position, error }
  of(key) { return this.jobs.find((j) => j.key === key) || null; }
  get active() { return this.jobs.filter((j) => j.state !== "failed"); }

  async start(key, name, pdfBytes) {
    const old = this.of(key);
    if (old && old.state !== "failed") return old;
    if (old) this.forget(key);
    let res, body;
    try {
      res = await fetch(`${this.url}/v1/read?name=${encodeURIComponent(name)}`, {
        method: "POST", body: pdfBytes, headers: { "Content-Type": "application/pdf", "X-ScoreAtlas-Device": deviceId() },
      });
      body = await res.json().catch(() => ({}));
    } catch {
      throw new Error("Can't reach the ScoreAtlas reader. Check the internet connection and try again.");
    }
    if (res.status !== 202) throw new Error(body.error || `The reader said no (${res.status}).`);
    const job = { key, name, id: body.id, state: body.state, page: 0, pages: body.pages, position: body.position, started: Date.now(), misses: 0 };
    this.jobs.push(job);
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
        if (s.state === "failed") { Object.assign(j, { state: "failed", error: s.error || "Audiveris couldn't read this PDF." }); continue; }
        if (s.state === "done") {
          j.state = "fetching";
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

// A short status for the library and the Piece panel
export function readingText(j) {
  if (!j) return "";
  if (j.state === "failed") return j.error || "Couldn't read the music.";
  if (j.state === "fetching") return "Almost ready…";
  if (j.state === "queued") return j.position > 1 ? `Waiting to be read (${j.position - 1} ahead)…` : "Waiting to be read…";
  if (j.page) return `Reading the music: page ${Math.min(j.page, j.pages)} of ${j.pages}…`;
  return "Reading the music…";
}
