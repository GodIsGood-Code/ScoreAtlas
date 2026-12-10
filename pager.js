// The page scrubber: a slim line along the bottom of the music that opens into a scroll bar when touched.
// Drag along it to see a small picture of each page (with its bars and bookmarks), let go to go there.
// A touch that doesn't move only opens it, so a stray touch at the bottom of the page never jumps anywhere.

export class Pager {
  /**
   * el: the .pager element (role="slider"). opts:
   *  count(), page(), span() (pages showing at once: 1, or 2 side by side), visible() (false hides it),
   *  go(n) (go to page n), thumb(n) → Promise<canvas> (a small picture of page n), info(n) → { bars, marks: [names] },
   *  marks() → [{ page, name }] (bookmarks: their pages' dots get a ring).
   */
  constructor(el, opts) {
    this.el = el;
    this.o = opts;
    this.track = el.querySelector(".pager-track");
    this.dots = el.querySelector(".pager-dots");
    this.fill = el.querySelector(".pager-fill");
    this.knob = el.querySelector(".pager-knob");
    this.peek = el.querySelector(".pager-peek");
    this.peekPic = el.querySelector(".peek-pic");
    this.peekTitle = el.querySelector(".peek-title");
    this.peekText = el.querySelector(".peek-text");
    this.drag = null; // { id, x, moved, page }
    this.target = 0; // the page the peek shows
    this.closeTimer = 0;
    this.thumbTimer = 0;
    this.drawn = ""; // what the dots were drawn for
    this.at = null; // the dot under the finger
    el.addEventListener("pointerdown", (e) => this.down(e));
    el.addEventListener("pointermove", (e) => this.move(e));
    el.addEventListener("pointerup", (e) => this.up(e));
    el.addEventListener("pointercancel", (e) => this.up(e, true));
    el.addEventListener("keydown", (e) => this.key(e));
    el.addEventListener("focus", () => this.open());
    el.addEventListener("blur", () => { if (!this.drag) this.close(); });
    window.addEventListener("resize", () => { this.drawn = ""; this.update(); });
  }

  get isOpen() { return this.el.dataset.open === "true"; }

  // Called whenever the page, the piece, the view or the mode changes
  update() {
    const n = this.o.count(), on = n >= 3 && this.o.visible();
    this.el.hidden = !on;
    if (!on) { this.close(true); return; }
    const page = this.o.page(), span = Math.min(this.o.span(), n);
    const first = span > 1 ? (page % 2 ? page : page - 1) : page;
    this.el.setAttribute("aria-valuemax", String(n));
    this.el.setAttribute("aria-valuenow", String(page));
    this.el.setAttribute("aria-valuetext", span > 1 && first < n ? `Pages ${first} and ${first + 1} of ${n}` : `Page ${page} of ${n}`);
    // the part of the piece showing, as a share of the line
    const a = (first - 1) / n, w = Math.min(span, n - first + 1) / n;
    this.el.style.setProperty("--a", a.toFixed(4));
    this.el.style.setProperty("--w", w.toFixed(4));
    this.el.style.setProperty("--n", String(n));
    const marks = this.o.marks() || [];
    const width = this.track.clientWidth || 700;
    const key = `${n}|${width}|${marks.map((m) => m.page).join(",")}`;
    if (key !== this.drawn) {
      this.drawn = key;
      // one dot for each page, evenly spaced; bookmarked pages get a brass ring. The dots shrink when the pages are
      // many (at least 2 px, at most 5 px; half the space between them)
      const gap = width / n;
      this.el.style.setProperty("--dot", `${Math.max(2, Math.min(5, gap * 0.5)).toFixed(2)}px`);
      this.el.style.setProperty("--dot-open", `${Math.max(2.5, Math.min(7, gap * 0.55)).toFixed(2)}px`);
      const marked = new Set(marks.map((m) => m.page));
      this.dots.textContent = "";
      this.at = null;
      for (let p = 1; p <= n; p++) {
        const i = document.createElement("i");
        i.style.left = `${((p - 0.5) / n) * 100}%`;
        if (marked.has(p)) i.className = "bm";
        this.dots.append(i);
      }
    }
    // the page showing: its dots (two side by side) are brighter under the brass capsule
    for (let p = 1; p <= n; p++) {
      const i = this.dots.children[p - 1];
      if (i) i.classList.toggle("on", p >= first && p < first + span);
    }
  }

  pageAt(x) {
    const r = this.track.getBoundingClientRect(), n = this.o.count();
    const f = Math.max(0, Math.min(0.99999, (x - r.left) / Math.max(1, r.width)));
    return Math.floor(f * n) + 1;
  }

  open() {
    clearTimeout(this.closeTimer);
    if (this.isOpen) return;
    this.el.dataset.open = "true";
  }
  close(now) {
    clearTimeout(this.closeTimer);
    const shut = () => { if (this.drag) return; delete this.el.dataset.open; this.el.dataset.peek = "false"; };
    if (now) shut();
    else this.closeTimer = setTimeout(shut, 1600);
  }

  down(e) {
    if (e.button > 0 || this.drag) return;
    e.preventDefault();
    e.stopPropagation();
    const wasOpen = this.isOpen;
    this.open();
    this.el.setPointerCapture?.(e.pointerId);
    this.drag = { id: e.pointerId, x: e.clientX, moved: false, wasOpen, start: this.pageAt(e.clientX) };
    this.showPeek(this.drag.start, e.clientX);
  }
  move(e) {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    e.stopPropagation();
    if (Math.abs(e.clientX - d.x) >= 6) d.moved = true;
    this.showPeek(this.pageAt(e.clientX), e.clientX);
  }
  up(e, cancel) {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    e.stopPropagation();
    this.drag = null;
    const n = this.pageAt(e.clientX);
    // a drag, or a tap once it was already open, goes there; a first tap only opens it
    if (!cancel && (d.moved || d.wasOpen) && n !== this.o.page()) this.o.go(n);
    this.el.dataset.peek = "false";
    this.target = 0;
    if (this.at) { this.at.classList.remove("at"); this.at = null; }
    this.close();
  }
  key(e) {
    // arrows and Page Up/Down turn pages as the pedal does (the app's own keys); Home and End go to the ends
    const n = this.o.count(), p = this.o.page();
    const to = { Home: 1, End: n }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    if (to !== p) this.o.go(to);
  }

  // the small card above the finger: the page's picture, its number, its bars and bookmarks
  showPeek(n, x) {
    const r = this.el.getBoundingClientRect(), half = (this.peek.offsetWidth || 150) / 2;
    const host = this.el.offsetParent ? this.el.offsetParent.getBoundingClientRect() : r;
    // keep the card inside the music's area
    const left = Math.max(host.left + 8 + half, Math.min(host.right - 8 - half, x)) - r.left;
    this.peek.style.left = `${left}px`;
    // the knob sits on the dot of the page under the finger
    const t = this.track.getBoundingClientRect();
    this.el.style.setProperty("--x", `${(((n - 0.5) / this.o.count()) * t.width).toFixed(1)}px`);
    this.el.dataset.peek = "true";
    const dot = this.dots.children[n - 1] || null;
    if (dot !== this.at) { if (this.at) this.at.classList.remove("at"); if (dot) dot.classList.add("at"); this.at = dot; }
    if (n === this.target) return;
    this.target = n;
    const count = this.o.count(), info = this.o.info(n) || {};
    this.peekTitle.textContent = `Page ${n} of ${count}`;
    const parts = [info.bars, ...(info.marks || [])].filter(Boolean);
    this.peekText.textContent = parts.join(" · ");
    this.peekText.hidden = !parts.length;
    this.peek.dataset.current = String(n === this.o.page());
    // the picture: drawn once the finger rests on a page a moment (scrubbing fast draws nothing)
    clearTimeout(this.thumbTimer);
    const have = this.peekPic.firstChild;
    if (have && have.dataset.page === String(n)) return;
    this.peekPic.dataset.loading = "true";
    this.thumbTimer = setTimeout(() => {
      this.o.thumb(n).then((c) => {
        if (this.target !== n || !c) return;
        c.dataset.page = String(n);
        this.peekPic.replaceChildren(c);
        this.peekPic.dataset.loading = "false";
      }, () => {});
    }, 60);
  }
}
