# The ScoreAtlas server (atlas619.com)

One rented computer runs three things:

- **the website**, https://atlas619.com (the files in `site/`);
- **the music reader**, https://api.atlas619.com: the app sends it a PDF, it reads the notes with
  [Audiveris](https://github.com/Audiveris/audiveris) 5.9.0 and sends back the sheet music (`reader.mjs`, built into a
  Docker image by `Dockerfile`);
- **Caddy**, which gets and renews the HTTPS certificates by itself (`Caddyfile`).

Once it's set up, the server updates itself: every 15 minutes it checks GitHub, so a change Claude publishes reaches
the website at once and the reader within about half an hour (it rebuilds only when its own files changed).

## Setting it up (about an hour, most of it waiting)

### 1. Buy the domain

At [Cloudflare](https://www.cloudflare.com/products/registrar/), [Porkbun](https://porkbun.com) or
[Namecheap](https://www.namecheap.com): search for **atlas619.com** and buy it (about $10–15 a year). Turn on
auto-renew. You don't need any extras they offer (email, hosting, "privacy" is usually free and fine to keep).

### 2. Rent the server

[Hetzner Cloud](https://www.hetzner.com/cloud) is the recommendation (good value, simple):

1. Make an account (they may ask for ID or a small prepayment the first time).
2. **Create a project**, then **Add Server**:
   - **Location:** Hillsboro, OR (US West), or Ashburn, VA (US East).
   - **Image:** Ubuntu 24.04.
   - **Type:** aim for **8 GB of memory** (reads two pieces at once); 4 GB works too (one at a time). Hetzner's US
     locations cost much more than its European ones (late 2026: CPX21, 4 GB, $37/month in Hillsboro); a German or
     Finnish location is fine, since distance doesn't matter for this. The setup fits itself to the memory.
   - **SSH key:** if you don't have one, skip it; Hetzner emails a root password instead.
   - **Name:** `scoreatlas`.
3. Click **Create & Buy**. Write down the server's **IPv4 address** (four numbers like `5.78.123.45`).

(DigitalOcean, Vultr or Linode work the same way: Ubuntu 24.04, 4 CPUs, 8 GB.)

### 3. Point the domain at the server

At the company where you bought the domain, open its **DNS** settings and add three records, each with the server's
IPv4 address:

| Type | Name | Value |
|---|---|---|
| A | `@` (or leave empty: the domain itself) | the server's IPv4 address |
| A | `www` | the same address |
| A | `api` | the same address |

On Cloudflare, set each one to **DNS only** (the gray cloud, not orange). Changes usually work within minutes.

### 4. Run the setup

On a Mac: open **Terminal** and type (with your server's address):

```bash
ssh root@5.78.123.45
```

Type `yes` if asked, then the root password from Hetzner's email (nothing shows while you type; that's normal). If it
asks you to choose a new password, do. You're now typing on the server. Paste this one line and press Return:

```bash
curl -fsSL https://raw.githubusercontent.com/GodIsGood-code/ScoreAtlas/main/server/setup.sh | bash -s atlas619.com
```

It installs everything and builds the reader. The first time takes **10 to 20 minutes**. When it says **Done**, open
these in Safari:

- https://atlas619.com: the website
- https://api.atlas619.com/v1/health: should show `{"ok":true,...}`

Then tell Claude, who checks it from here too. Type `exit` to leave the server.

## Later

- **Updates** happen by themselves. To force one now: `ssh root@ADDRESS`, then `/opt/scoreatlas/server/update.sh`.
- **Is it working?** https://api.atlas619.com/v1/health shows how many pieces are waiting or being read.
- **Logs** (no names or files are logged): `cd /opt/scoreatlas/server && docker compose logs --tail 50 reader`.
- **Limits** (in `/opt/scoreatlas/server/.env`, then `docker compose up -d`): `WORKERS` (pieces read at once; setup
  picks 2 with 8 GB of memory, 1 with 4 GB, and the matching `JAVA_OPTS` memory), `DAILY_JOBS` (pieces a day per iPad, default 10), `DAILY_PAGES` (default 200), `MAX_PAGES` (per PDF, default
  60), `MAX_MB` (default 40).
- **Cost:** the server bill (about $15 a month) plus the domain (about $12 a year). Hetzner's console shows usage.
- **Security:** only SSH and the web are open (a firewall), Ubuntu installs security updates by itself, the reader
  runs as an ordinary user with no special permissions inside its container, and uploaded files are deleted within
  an hour.

## How the reader works (for Claude)

`reader.mjs`, no dependencies: `POST /v1/read?name=` (PDF body, header `X-ScoreAtlas-Device`) → 202 `{ id, pages,
position }`; `GET /v1/jobs/:id` → `{ state: queued|reading|done|failed, position, page, pages, files, error }` (page
from Audiveris's "Loaded image #N"); `GET /v1/jobs/:id/files/:name`; `DELETE /v1/jobs/:id`; `POST /v1/numbers` (JSON `{ crops: [base64 PNG] }`, up
to 400 small pictures of where lines of music start on the pianist's own pages → `{ texts }`, the digits Tesseract reads
in each; `DAILY_NUMBERS` (40) a day per device; pictures deleted at once); `GET /v1/health`. A queue
runs `WORKERS` Audiveris processes (`-batch -export`, 45 min limit, `-Xmx3g`) on pages first straightened and cleaned by `clean.mjs` (300 dpi, the app's `straighten` from a copy of engine/layout.js kept equal by reader-server.mjs; the original PDF is tried if nothing is read from the cleaned one; `CLEAN=0` turns it off); the PDF is deleted once read, the job
when fetched or `KEEP_MIN` (60) after it ends, everything at start. Daily limits per device id and per address (the
address limit is `IP_FACTOR` (4) times larger, for shared Wi-Fi), counted in memory with hashed keys. CORS for
atlas619.com, godisgood-code.github.io, `capacitor://localhost` and `http://localhost:8765` (tests). Tests:
`node tests/reader-server.mjs` (a stand-in Audiveris, `tests/fake-audiveris.sh`) and `tests/reader-app.cjs` (the app).
Measured with the real image: 4 clean pages in 43 s, a 3-page phone scan in 47 s.
