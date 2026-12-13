// Follows a performance through a taught piece and decides when to turn pages.
//
// A "lesson" is one earlier playthrough of the piece: its features (see features.js) plus the moments
// the pianist turned pages. While the piece is played again, two things work together:
//  - Tracking: every new frame of sound is matched against the lesson with online dynamic time warping.
//    For each moment of the lesson we keep the cost of the best way the performance could have arrived
//    there, allowing it to go slower or faster. The cheapest moment is where we think the pianist is.
//    When that passes a page turn, we turn.
//  - Searching (search.js): when we don't know where the pianist is (at the start, after a pause, or when
//    the tracking stops fitting), the last couple of seconds of playing are looked up in the whole piece.
//    If several places sound alike (a repeated section), the one on the page the pianist is looking at wins.
//    While tracking, the same search runs every half second to catch jumps to somewhere else.

import { FRAME_RATE } from "./features.js";
import { Searcher } from "./search.js";
import { Belief } from "./belief.js";
import { NoteMatcher, MATCH_SETTINGS } from "./notematch.js";
import { NoteBelief, NOTE_BELIEF } from "./notebelief.js";

export const FOLLOW_SETTINGS = {
  maxGap: 0.3, // seconds of silence kept; longer pauses are squeezed out of the lesson and ignored live
  stayCost: 0.05, // extra cost for the performance moving slower than the lesson
  skip2Cost: 0.02, // ... for moving up to 2x faster (cheaper, or the follower lags when you speed up)
  skip3Cost: 0.05, // ... for moving up to 3x faster
  silenceCost: 0.9, // cost of sound in one and silence in the other
  onsetWeight: 0.3, // how much "which notes were just struck" counts, versus "which notes sound"
  // ... and where the music was learned from sheet music: a real (pedaled) piano's onsets match the synthesized
  // ones poorly, so they count less there (the Schumann memo, after 0.6.2: fit 0.61 → 0.57 of the background at
  // 0.1; taught lessons keep 0.3, lowering it there too made practice finding worse)
  scoreOnsetWeight: 0.1,
  anticipation: 0.3, // seconds: turn this much before the moment the page was turned in the lesson
  scoreLead: 0.5, // seconds more for turns learned from sheet music: the eyes read ahead of the hands (owner, Test 8)
  farAgree: 1.2, // seconds that lookups must keep agreeing before a so-so match moves us to another page
  anchorTime: 30, // seconds a page the pianist turned to holds (renewed as they play on over page turns)
  anchorRatio: 0.6, // leaving that page needs a strong match this much better than the best place on it (owner, Test 13)
  unsureCost: 0.25, // recent match cost above which the follower is unsure and holds turns
  searchBack: 30, // seconds behind the current position still tracked (keeps long pieces light)
  // Practice: finding the pianist anywhere in the piece
  searchFactor: 4, // the search uses groups of this many frames
  pause: 1.0, // seconds of silence after which the pianist may restart anywhere
  queryLength: 2.5, // seconds of recent playing that are looked up
  barStartCost: 0, // after a restart, a place away from a bar's start costs this much more in the first look (see search.js)
  // after a restart, a match that begins at the piece's first bar costs (1 - this) as much (see search.js; 1.2.4: the owner
  // restarts at the top often, EOA +2.7 by sound; public practice with restarts at the top 83.75 -> 84.45, otherwise a tie)
  pieceStartBonus: 0.3,
  repeatTwins: false, // a repeat's passes are the same written bars: each candidate's twins join the lookup (see withTwins)
  opinionWeight: 0.5, // where the pianist's own takes cover a place, how much they count beside the sheet music (see search.js)
  // The takes can overrule "tracking well" (1.1.2): while the tracker still fits where it is, a far place that a take
  // covers is taken (with the usual votes) when it fits at most `takesOverrule` times the cost here and the take fits it at
  // most `takesOverruleTake` times its best near here. On the memos (takes learned from other sessions): 64.5 -> 65.4%,
  // no pairing worse; it mostly helps finding the pianist after a restart in a passage the tracker held on to wrongly.
  takesOverrule: 0.65,
  takesOverruleTake: 0.7,
  minQuery: 0.8, // seconds of playing needed before looking up
  searchEvery: 0.15, // seconds between lookups while lost
  checkEvery: 0.5, // seconds between lookups while tracking (to catch jumps)
  checkAfterPause: 0, // ... and while a jump is expected after a pause, until settled (0: checkEvery)
  searchCache: false, // searches share the rows of pair costs of the frames they have in common (see search.js)
  separation: 3, // seconds: places closer than this count as the same place
  goodCost: 0.2, // a lookup result must be at least this good to be trusted (good matches are about 0.03–0.06)
  // Compared with how well a typical place in the piece fits (the "background"), real playing matches at under
  // about 0.2 of it and random playing at over about 0.5, whatever the room or piano
  goodRatio: 0.35, // a lookup result must stand out at least this much to be trusted ...
  strongRatio: 0.2, // ... and this much to be acted on at once (otherwise two lookups in a row must agree)
  turnRatio: 0.4, // before a page turn, the recent playing must match the music before it at least this well
  lostRatio: 0.5, // two checks in a row fitting worse than this (wrong notes fit better) mean the pianist is lost
  trackRatio: 0.3, // the tracker's own match versus a random moment of the piece: real playing is usually under 0.3
  holdRelease: 0.3, // seconds of good tracking after a pause that show the pianist went on from where they were
  // Sections learned from sheet music match real playing less closely than a taught playthrough (no pedal,
  // dynamics or timing in the written notes): real playing fits at about 0.35–0.6 of the background there,
  // random playing at about 0.65–0.9. The same checks, with these limits:
  // Following by notes (1.2, engine/notebelief.js): with notes heard (hearNotes), a belief over places moved by them
  // decides where the pianist is, through the usual guards. Without notes nothing changes.
  notes: {
    startMass: 0.5, // searching: start following at the belief's likeliest place when it holds this much ...
    decideMass: 0.5, // following: move there when it holds this much ...
    over: 3, // ... and this many times the belief near where the follower is ...
    fitCost: 0.5, // ... and the notes fit there at most this badly (cost per note; noodling fits nowhere)
    // The notes vouch for where the follower is: when the last look put at least `vouch` of the note belief near it and
    // the notes fit there, a poor sound match (pedal, a dense passage) doesn't make it unsure or lost (0: off). The look
    // must come `vouchAfter` seconds after the last restart, pause or jump (before that, its notes belong elsewhere) and
    // at most `vouchFresh` seconds ago.
    vouch: 0.5,
    vouchAfter: 2.5,
    vouchFresh: 2.5,
    votes: 1, // ... in this many updates in a row
    anchorMass: 0.8, // leaving the page the pianist turned to (or started on) takes this much
    runMass: 0.8, // ... and so does leaving the place during a run-through
    chromaFit: 1, // ... and the last seconds' sound fit there at least as well as where the follower is (times this; 0: off)
    alike: 0.05, // a place on the page showing whose notes fit within this of the best is taken instead (copies)
    lag: 1, // seconds the notes arrive late, when the frames carry no time
    burstFor: 4, // seconds of faster listening after a restart, a jump or a page flip (see needsNotes)
    // (every 0.25: NOTE_BELIEF's tau was tuned with a look every 0.25 s; the app looks about once a second, so each
    // look's notes count more, by the time since the last. Memos at the real pace: Basic Pitch 69.2 -> 70.1%, Transkun
    // 74.3%. A fixed tau 0.0125 scored about the same on the memos but made looks every 0.25 s 4x too sure: stray
    // jumps between copies in score-eval HEARD=1.)
    belief: { every: 0.25 }, // settings over NOTE_BELIEF
    match: {}, // settings over MATCH_SETTINGS
  },
  score: { goodRatio: 0.6, strongRatio: 0.42, turnRatio: 0.65, lostRatio: 0.72, jumpMargin: 0.06, alikeMargin: 0.03, trackRatio: 0.55, tail: false, weakRatio: 0.76 },
  weakVotes: 3, // a so-so match on the page showing is taken once this many lookups in a row agree (see weakOnPage)
  runThrough: 30, // seconds of steady following that make it a run-through (0: never; 15 cost practice 4 points on the memo) ...
  runThroughRatio: 0.6, // ... then a jump needs a place fitting this much better than where we are ...
  runThroughVotes: 3, // ... in this many checks in a row
  runThroughAgree: 2, // ... unless lookups keep agreeing on a far place this many seconds
  runThroughHold: 8, // seconds after losing the pianist mid-run-through that the place their tempo points to is expected
  doubtCost: 0.2, // the middling cost doubtful bars are pulled toward (see trust; not used by the app for now)
  longQuery: 10, // seconds of playing looked at to tell copies of the same music apart ...
  longRatio: 0.85, // ... one copy must fit that longer stretch this much better than the others
  neighborRatio: 0.75, // before the pianist is heard on their page, the page beside it must fit this much better
  ambiguity: 1.12, // results within this ratio of the best count as equally good (e.g. a repeat) ...
  pageAmbiguity: 1.3, // ... and within this ratio, a copy on the page showing (or the next) still counts as the same music
  alikeMargin: 0.04, // ... or within this much of it: tiny differences between identical passages are noise
  jumpRatio: 0.7, // a jump needs a place this much better than where we think the pianist is ...
  jumpMargin: 0.03, // ... and better by at least this much (identical passages differ by about 0.015 at most)
  flipHint: 15, // seconds a page flip by the pianist counts as a hint of where they're about to play
  coverCost: 0.08, // re-teaching: a section's opening and ending must match this well to count as covered
  jumpDistance: 2, // seconds: closer than this is not a jump
  racePace: 1.2, // page turns wait while the tracking moves this much faster than the pianist's pace of the last seconds
  lostAfter: 1.5, // seconds of poor matching before looking up the whole piece again
  // Stuck: the tracker hasn't moved on (less than this share of the time played) for this many seconds of playing,
  // while it still fits "well" (a held chord in the written music fits a lot of playing): it no longer counts as
  // tracking well for the jump check, so a clearly better place elsewhere can win (1.0 test: bar 344 held for 16 s
  // while the pianist went back to bar 329)
  stallSeconds: 4,
  stallShare: 0.2,
  // Several guesses kept alive (engine/belief.js): when set, where the pianist is comes from a belief over every place,
  // updated twice a second from the search, instead of single lookups (lookUp/checkForJump). null: the old way.
  belief: {}, // settings over BELIEF_SETTINGS
  beliefStart: 0.5, // confidence (share of the belief near the likeliest place) to start following there ...
  beliefJump: 0.5, // ... and to move there while following somewhere else ...
  beliefVotes: 1, // ... in this many updates in a row
  beliefHold: 0, // following, with the belief under this and the tracker not fitting well: stop showing a place (tried:
  // 0.3 and 0.5 lowered the right bar 65.5% → 63.2–63.8% without fewer wrong ones; off)
  beliefAssist: true, // the old lookups still decide; the belief only adds moves where it is clearly surer ...
  beliefRatio: 4, // ... the belief near its likeliest place this many times the belief near where we are ...
  beliefFit: 0.9, // ... and the last seconds fitting there at least this much better than where we are (copies never do)
  beliefWhenWell: false, // ... even while the tracker still fits well where it is
};

// frames: features recorded while teaching. turns: [{ frame, page }] where frame indexes into frames.
export function makeLesson(frames, turns, info = {}, settings = FOLLOW_SETTINGS) {
  const first = frames.findIndex((f) => f.sounding);
  if (first < 0) throw new Error("No music was heard while teaching.");
  let last = frames.length - 1;
  while (!frames[last].sounding) last--;

  const maxGap = Math.round(settings.maxGap * FRAME_RATE);
  const keep = [];
  const map = new Int32Array(frames.length); // teaching frame -> lesson frame
  let gap = 0;
  for (let i = 0; i < frames.length; i++) {
    if (i < first) { map[i] = 0; continue; }
    if (i > last) { map[i] = keep.length - 1; continue; }
    gap = frames[i].sounding ? 0 : gap + 1;
    if (gap <= maxGap) keep.push(i);
    map[i] = Math.max(0, keep.length - 1);
  }

  const length = keep.length;
  const chroma = new Float32Array(length * 12);
  const onset = new Float32Array(length * 12);
  const sound = new Uint8Array(length);
  // the notes heard (or written) at each moment too, when known for every frame (following by notes, engine/notes.js)
  const withNotes = keep.length > 0 && keep.every((src) => frames[src].nchroma);
  const nchroma = withNotes ? new Float32Array(length * 12) : null;
  const nonset = withNotes ? new Float32Array(length * 12) : null;
  keep.forEach((src, j) => {
    chroma.set(frames[src].chroma, j * 12);
    onset.set(frames[src].onset, j * 12);
    sound[j] = frames[src].sounding ? 1 : 0;
    if (withNotes) { nchroma.set(frames[src].nchroma, j * 12); nonset.set(frames[src].nonset, j * 12); }
  });
  const lessonTurns = turns
    .map((t) => ({ frame: map[Math.min(Math.max(t.frame, 0), frames.length - 1)], page: t.page }))
    .sort((a, b) => a.frame - b.frame);
  const source = Int32Array.from(keep); // lesson frame -> teaching frame
  return { version: 1, frameRate: FRAME_RATE, length, chroma, onset, sound, source, turns: lessonTurns, ...(withNotes ? { nchroma, nonset } : {}), ...info };
}

// A piece can be taught in sections: each Teach adds one (a stretch of playing with its own page turns).
// A lesson is { version: 2, sections: [...] }. Lessons from Tests 3 and 4 are a single section.
export function sectionsOf(lesson) {
  if (!lesson) return [];
  return lesson.version >= 2 ? lesson.sections : [lesson];
}

// Add a newly taught section. Older sections whose music the new one fully covers are dropped,
// so re-teaching a passage replaces it.
export function addSection(lesson, section, settings = FOLLOW_SETTINGS) {
  const kept = sectionsOf(lesson).filter((old) => old.fromScore || !covers(section, old, settings));
  return { version: 2, sections: [...kept, section] };
}

// Does section `big` contain all of section `small`? Looks up small's opening and ending in big.
export function covers(big, small, settings = FOLLOW_SETTINGS) {
  const q = Math.round(settings.queryLength * FRAME_RATE);
  const frameAt = (j) => ({
    chroma: small.chroma.subarray(j * 12, j * 12 + 12),
    onset: small.onset.subarray(j * 12, j * 12 + 12),
    sounding: small.sound[j] === 1,
  });
  const range = (a, b) => Array.from({ length: Math.max(0, b - a) }, (_, i) => frameAt(a + i));
  const searcher = new Searcher(flatten(big), settings);
  const find = (frames) => {
    const best = searcher.search(frames).candidates[0];
    return best && best.cost <= settings.coverCost ? best.frame : -1;
  };
  if (small.length <= 2 * q) return find(range(0, small.length)) >= 0;
  const head = find(range(0, q)), tail = find(range(small.length - q, small.length));
  if (head < 0 || tail < 0 || head >= tail) return false;
  // the stretch between them must be about as long as the old section (allowing for tempo)
  const ratio = (tail - head) / (small.length - q);
  return ratio > 0.4 && ratio < 2.5;
}

// All sections laid end to end, with what the follower needs to keep them apart
export function flatten(lesson) {
  const sections = sectionsOf(lesson);
  const length = sections.reduce((n, sec) => n + sec.length, 0);
  const flat = {
    length,
    chroma: new Float32Array(length * 12),
    onset: new Float32Array(length * 12),
    sound: new Uint8Array(length),
    pageAt: new Int16Array(length), // the page showing at each moment while teaching
    fromScore: new Uint8Array(length), // 1 where the section was learned from sheet music
    barTurns: new Uint8Array(length), // 1 where page turns come from the sheet music's bars (sheet music, or learned from playing)
    measure: new Int16Array(length).fill(-1), // the score measure being played (sheet-music sections only)
    trust: new Float32Array(length).fill(1), // how much the notes there can be trusted (doubtful readings less)
    played: new Int16Array(length).fill(-1), // ... and its place in the played order (repeats count twice)
    startOf: new Int32Array(length), // where each moment's section starts ...
    endOf: new Int32Array(length), // ... and ends (exclusive)
    starts: [],
    ends: [],
    turns: [],
    firstPage: sections.length ? sections[0].startPage || 1 : 1,
  };
  let at = 0;
  for (const sec of sections) {
    flat.chroma.set(sec.chroma, at * 12);
    flat.onset.set(sec.onset, at * 12);
    flat.sound.set(sec.sound, at);
    flat.startOf.fill(at, at, at + sec.length);
    if (sec.fromScore) flat.fromScore.fill(1, at, at + sec.length);
    if (sec.fromScore || sec.learned) flat.barTurns.fill(1, at, at + sec.length);
    if (sec.measure) flat.measure.set(sec.measure, at);
    if (sec.trust) flat.trust.set(sec.trust, at);
    if (sec.played) flat.played.set(sec.played, at);
    if (sec.layout) flat.layout = sec.layout; // where each score measure is on the page
    if (sec.order) flat.order = sec.order; // played-order index -> score measure
    if (sec.sameAs) flat.sameAs = sec.sameAs; // score measure -> the first measure with the same notes
    // the written notes (following by notes), in this lesson's frames
    if (sec.fromScore && sec.written && !flat.written) flat.written = { frame: sec.written.frame.map((f) => f + at), midi: sec.written.midi, t: sec.written.t };
    flat.endOf.fill(at + sec.length, at, at + sec.length);
    flat.starts.push(at);
    flat.ends.push(at + sec.length);
    let page = sec.startPage || 1, k = 0;
    for (let j = 0; j < sec.length; j++) {
      while (k < sec.turns.length && sec.turns[k].frame <= j) page = sec.turns[k++].page;
      flat.pageAt[at + j] = page;
    }
    for (const t of sec.turns) flat.turns.push({ frame: at + Math.min(t.frame, sec.length - 1), page: t.page });
    at += sec.length;
  }
  flat.turns.sort((a, b) => a.frame - b.frame);
  return flat;
}

export class Follower {
  // page: the page the pianist is looking at when following starts.
  // onTurn(page, why): show this page; why is "turn" (the music reached a page turn) or "jump"
  // (the pianist went somewhere else in the piece).
  constructor(lesson, { onTurn, page, resume, opinions = null, settings = FOLLOW_SETTINGS } = {}) {
    const s = (seconds) => Math.max(1, Math.round(seconds * FRAME_RATE));
    lesson = flatten(lesson);
    this.lesson = lesson;
    // A turn learned from sheet music never comes before the last bar of the old page has begun (the pianist must
    // still see that bar): the earliest moment for each turn, a fifth of a second into that bar
    for (const t of lesson.turns) {
      t.earliest = 0;
      if (!lesson.barTurns[t.frame]) continue;
      let j = t.frame;
      while (j > lesson.startOf[t.frame] && lesson.played[j - 1] === lesson.played[t.frame]) j--;
      t.earliest = Math.min(t.frame, j + Math.round(0.2 * FRAME_RATE));
    }
    this.cfg = settings;
    this.onTurn = onTurn;
    this.M = lesson.length;
    this.D = new Float64Array(this.M).fill(Infinity);
    this.next = new Float64Array(this.M).fill(Infinity);
    this.reach = 0;
    this.position = 0;
    this.status = "waiting"; // waiting -> searching <-> following
    this.recentCost = 0;
    this.turnIndex = 0;
    this.streak = 0;
    this.silentRun = 0;
    this.lostRun = 0;
    this.sinceLookup = 0;
    this.vote = null;
    this.expectJump = true; // right after a pause or a page flip, a jump needs less proof
    this.holdTurns = false; // after a pause, wait until we know whether the pianist went on or restarted
    this.recent = [];
    this.recentFresh = true; // the recent frames begin where the playing (re)started (see barStartCost)
    this.history = []; // the last `longQuery` seconds of playing, to tell copies of the same music apart
    this.resumeAt = resume >= 0 ? resume : -1; // where the pianist stopped last time (a lesson frame), if known
    this.pageAt = lesson.pageAt;
    this.page = page || lesson.firstPage;
    this.searcher = new Searcher(lesson, settings, opinions); // (opinions: the pianist's own takes, see hindsight.js)
    this.belief = settings.belief ? new Belief(this.searcher, lesson, settings.belief) : null;
    if (this.belief) this.belief.setPage(this.page);
    this.sinceBelief = 0;
    this.frames = {
      maxGap: s(settings.maxGap), pause: s(settings.pause), query: s(settings.queryLength), minQuery: s(settings.minQuery),
      searchEvery: s(settings.searchEvery), checkEvery: s(settings.checkEvery), checkAfterPause: settings.checkAfterPause > 0 ? s(settings.checkAfterPause) : 0, jump: s(settings.jumpDistance),
      lost: s(settings.lostAfter), ahead: s(settings.anticipation), back: s(settings.searchBack), flip: s(settings.flipHint),
      holdRelease: s(settings.holdRelease), scoreLead: s(settings.scoreLead || 0), farAgree: s(settings.farAgree),
      anchor: s(settings.anchorTime || 30), long: s(settings.longQuery || 10),
    };
    this.flip = null;
    // the page on screen when following starts is where the pianist means to begin: it holds like a page they turned
    // to (the clock only runs while they play)
    if (page) this.anchor = { page, until: this.frames.anchor };
  }

  // The page the pianist turned to (in the last half minute, or played on from there): places on it or next to it are
  // fine; anywhere else must fit clearly better than the best place there (similar passages elsewhere are common)
  anchorOk(frame) {
    const a = this.anchor;
    return !a || (this.clock || 0) >= a.until || Math.abs(this.pageAt[frame] - a.page) <= 1;
  }
  anchorBest(row, reach = 1) {
    const a = this.anchor, se = this.searcher;
    let best = null;
    for (let c = 0; c < row.length; c++) {
      const f = se.endFrame[c];
      if (Math.abs(this.pageAt[f] - a.page) > reach) continue;
      if (!best || row[c] < best.cost) best = { frame: f, cost: row[c] };
    }
    return best;
  }
  // a move to `pick` that leaves the pianist's page: allowed only when strong and well ahead of the best there
  leavesAnchor(pick, row, background) {
    // Before anything has been heard on the page the pianist started from (or turned to), the page next to it is
    // only taken when it fits clearly better than the best place on that page itself (the Schumann test, 0.6.2:
    // starting on page 3, the first lookup took a look-alike bar on page 4, 0.47 against 0.50, for 7 s)
    const a = this.anchor;
    if (a && !a.seen && (this.clock || 0) < a.until && Math.abs(this.pageAt[pick.frame] - a.page) === 1) {
      const own = this.anchorBest(row, 0);
      return own && pick.cost > this.cfg.neighborRatio * own.cost ? own : null;
    }
    if (this.anchorOk(pick.frame)) return null;
    const best = this.anchorBest(row);
    const strong = pick.cost <= this.limits(pick.frame).strongRatio * background;
    if (strong && (!best || pick.cost <= this.cfg.anchorRatio * best.cost)) {
      // Before the music has been heard on the page the pianist started from, the first seconds can match a
      // look-alike passage elsewhere better (owner, 0.6.0.2: from bar 1 it showed page 3 for a moment, then came
      // back): leaving that page then takes two lookups, at least 0.4 s apart, agreeing on the other place
      const a = this.anchor;
      if (a && !a.seen) {
        const v = this.anchorVote, F = this.frames;
        const agrees = v && this.clock - v.clock >= Math.round(0.4 * FRAME_RATE) && Math.abs(pick.frame - (v.frame + (this.clock - v.clock))) <= F.jump;
        if (!agrees) {
          if (!v || Math.abs(pick.frame - (v.frame + (this.clock - v.clock))) > F.jump) this.anchorVote = { frame: pick.frame, clock: this.clock };
          return best || { frame: -1, cost: Infinity };
        }
      }
      this.anchorVote = null;
      return null;
    }
    return best || { frame: -1, cost: Infinity };
  }

  // How far ahead of a page turn's moment the page is turned, in lesson frames. The lead is meant in the pianist's
  // seconds, so it is scaled by their pace (lesson frames per live frame): playing slower than the lesson, the
  // same lead covers less of the lesson.
  aheadOf(t) {
    return (this.frames.ahead + (this.lesson.barTurns[t.frame] ? this.frames.scoreLead : 0)) * this.pace();
  }

  // Lesson frames per live frame over the last few seconds of tracking (1 until there's enough to tell)
  pace() {
    const tr = this.trail, n = tr ? tr.length : 0;
    if (n < 1.5 * FRAME_RATE) return 1;
    return Math.min(2, Math.max(0.5, (tr[n - 1] - tr[0]) / (n - 1)));
  }

  // The match limits for lesson frame j (sheet-music sections have their own)
  limits(j) {
    const c = this.cfg;
    if (j >= 0 && this.lesson.fromScore[j]) return { tail: true, ...c, ...c.score };
    return { goodRatio: c.goodRatio, strongRatio: c.strongRatio, turnRatio: c.turnRatio, lostRatio: c.lostRatio, jumpMargin: c.jumpMargin, alikeMargin: c.alikeMargin, trackRatio: c.trackRatio, tail: true };
  }

  cost(f, j) {
    const L = this.lesson, cfg = this.cfg;
    const ls = L.sound[j] === 1;
    if (!f.sounding && !ls) return 0;
    if (f.sounding !== ls) return cfg.silenceCost;
    const o = j * 12;
    let dc = 0, don = 0, lo = 0, fo = 0;
    for (let q = 0; q < 12; q++) {
      dc += f.chroma[q] * L.chroma[o + q];
      don += f.onset[q] * L.onset[o + q];
      lo += L.onset[o + q];
      fo += f.onset[q];
    }
    const onsetDist = lo > 0 && fo > 0 ? 1 - don : lo > 0 || fo > 0 ? 0.6 : 0;
    const w = L.fromScore && L.fromScore[j] ? cfg.scoreOnsetWeight : cfg.onsetWeight;
    const c = (1 - w) * (1 - dc) + w * onsetDist;
    // a doubtful bar of the reading counts less: its cost is pulled toward a middling one
    return L.trust && L.trust[j] < 1 ? L.trust[j] * c + (1 - L.trust[j]) * cfg.doubtCost : c;
  }

  push(frame) {
    const F = this.frames;
    // someone talking: as if it never happened (no pause, no lookup, no step)
    if (frame.speech) {
      // (notes heard while someone talks aren't trusted either, see hearNotes)
      if (frame.time !== undefined) {
        const sp = (this.speechSpans ||= []), last = sp[sp.length - 1];
        if (last && frame.time - last[1] < 0.1) last[1] = frame.time; else sp.push([frame.time - 0.02, frame.time]);
        while (sp.length && sp[0][1] < frame.time - 10) sp.shift();
      }
      return this.state();
    }
    if (frame.sounding) {
      if (this.silentRun > F.pause) this.afterPause();
      this.silentRun = 0;
    } else {
      this.silentRun++;
      // Before the music starts, and during real pauses, hold still
      if (this.status === "waiting" || this.silentRun > F.maxGap) return this.state();
    }
    this.clock = (this.clock || 0) + 1;
    if (this.cfg.searchCache) frame.__s = this.clock; // (numbered for the search's cache, see search.js)
    if (frame.time !== undefined) this.lastTime = frame.time;
    this.recent.push(frame);
    if (this.recent.length > F.query) { this.recent.shift(); this.recentFresh = false; }
    this.history.push(frame);
    if (this.history.length > F.long) this.history.shift();
    if (this.flip && --this.flip.left <= 0) this.flip = null;
    if (this.status === "waiting") this.status = "searching";

    if (this.status === "following") this.track(frame);
    this.steady = this.status === "following" && this.trackingWell() ? (this.steady || 0) + 1 : this.status === "following" ? this.steady || 0 : 0;
    this.sinceLookup++;
    // The belief is updated with the same search as the lookups (one search, not two): after a check while following,
    // after a lookup (every `every` seconds of playing) while searching
    const B = this.belief;
    if (B && frame.sounding) { B.tick(); this.sinceBelief++; }
    const due = (share) => B && this.sinceBelief >= share * B.cfg.every * FRAME_RATE && this.enoughToLookUp();
    if (B && !this.cfg.beliefAssist) { if (due(1)) this.beliefStep(); }
    else if (this.status === "searching" && this.sinceLookup >= F.searchEvery) { this.lookUp(); if (due(1)) this.beliefStep(); }
    else if (this.status === "following" && this.sinceLookup >= (this.expectJump && F.checkAfterPause > 0 ? F.checkAfterPause : F.checkEvery)) { this.checkForJump(); if (due(0.5)) this.beliefStep(); }
    this.turnOnTempo();
    return this.state();
  }

  // Lost in the middle of a run-through, with a page turn coming: the pianist plays on at their tempo, so the turn comes
  // when that tempo reaches it (rather than late, once they're found again)
  turnOnTempo() {
    const L0 = this.lostAt, F = this.frames;
    if (this.status !== "searching" || !L0 || !L0.runThrough || this.flip || this.clock - L0.clock >= this.cfg.runThroughHold * FRAME_RATE) return;
    const t = this.lesson.turns[this.turnIndex];
    if (!t || t.frame < L0.position || this.lesson.startOf[t.frame] !== this.lesson.startOf[L0.position]) return;
    const expect = L0.position + (this.clock - L0.clock) * L0.pace;
    if (expect >= t.frame - this.aheadOf(t) && t.frame - L0.position <= this.cfg.runThroughHold * FRAME_RATE) {
      this.turnIndex++;
      this.show(t.page, "turn");
    }
  }

  afterPause() {
    if (this.belief) this.belief.restart(false);
    this.lastRestart = this.clock || 0;
    this.steady = 0; // a stop ends a run-through
    this.recent = []; // what was played before the pause may be from somewhere else
    this.recentFresh = true;
    this.history = [];
    this.trail = []; // ... and the pace may be different
    this.stallTrail = [];
    this.expectJump = true;
    this.vote = null;
    if (this.status === "following") this.holdTurns = true;
  }

  // One step of dynamic time warping around the current position
  track(frame) {
    const { D, next, M, cfg, frames: F } = this;
    const startOf = this.lesson.startOf;
    const hi = Math.min(M - 1, this.reach + 3);
    const lo = Math.max(0, this.position - F.back);
    next.fill(Infinity, 0, lo);
    let best = Infinity, bestJ = this.position;
    for (let j = lo; j <= hi; j++) {
      // the path may not cross from one taught section into another
      const first = startOf[j];
      let b = D[j] + cfg.stayCost;
      if (j - 1 >= first && D[j - 1] < b) b = D[j - 1];
      if (j - 2 >= first && D[j - 2] + cfg.skip2Cost < b) b = D[j - 2] + cfg.skip2Cost;
      if (j - 3 >= first && D[j - 3] + cfg.skip3Cost < b) b = D[j - 3] + cfg.skip3Cost;
      if (b === Infinity) { next[j] = Infinity; continue; }
      const v = b + this.cost(frame, j);
      next[j] = v;
      if (v < best) { best = v; bestJ = j; }
    }
    for (let j = hi + 1; j <= Math.min(M - 1, this.reach + 6); j++) next[j] = Infinity;
    this.reach = hi;
    this.D = next;
    this.next = D;
    this.position = bestJ;
    (this.trail ||= []).push(bestJ); // recent positions, to notice the tracking racing ahead
    if (this.trail.length > 3 * FRAME_RATE) this.trail.shift();
    (this.stallTrail ||= []).push(bestJ); // (a longer memory of the same, for stalled())
    if (this.stallTrail.length > Math.round(((this.cfg.stallSeconds || 0) + 0.5) * FRAME_RATE)) this.stallTrail.shift();
    this.recentCost = this.recentCost * 0.92 + 0.08 * this.cost(frame, bestJ);
    // How well this sound fits a random moment of the piece (a yardstick for recentCost)
    let typical = 0;
    for (let k = 0; k < 8; k++) {
      this.seed = ((this.seed || 7) * 1103515245 + 12345) >>> 0;
      typical += this.cost(frame, this.seed % M);
    }
    this.typicalCost = this.typicalCost === undefined ? typical / 8 : this.typicalCost * 0.97 + 0.03 * (typical / 8);
    // A run of good tracking right after a pause shows the pianist went on from where they were
    this.goodRun = this.trackingWell() ? (this.goodRun || 0) + 1 : 0;
    if (this.holdTurns && this.goodRun >= this.frames.holdRelease) this.holdTurns = false;

    if (this.recentCost > cfg.unsureCost && !this.notesVouch()) {
      if (++this.lostRun > F.lost) {
        this.lostAt = { position: this.position, clock: this.clock, pace: this.pace(), runThrough: this.inRunThrough };
        this.status = "searching";
        this.sinceLookup = F.searchEvery;
      }
    } else this.lostRun = 0;
    this.checkTurns();

    // End of a taught section: any turn left in it is due now; then look for the pianist again
    // (in the next section, if one was taught)
    const end = this.lesson.endOf[bestJ];
    if (this.status === "following" && bestJ >= end - 1 - Math.round(0.2 * FRAME_RATE)) {
      const turns = this.lesson.turns;
      while (this.turnIndex < turns.length && turns[this.turnIndex].frame < end) this.show(turns[this.turnIndex++].page, "turn");
      this.status = "searching";
      this.recent = [];
      this.recentFresh = true;
      this.sinceLookup = 0;
    }
  }

  checkTurns() {
    const turns = this.lesson.turns;
    if (this.holdTurns || this.unsure || this.status !== "following" || this.racing()) { this.streak = 0; return; }
    while (this.turnIndex < turns.length) {
      const t = turns[this.turnIndex];
      if (this.position >= Math.max(t.frame - this.aheadOf(t), t.earliest || 0, this.lateTurn === this.turnIndex ? t.frame : 0)) {
        if (++this.streak >= 2 && this.confirmed()) {
          this.turnIndex++;
          this.streak = 0;
          this.show(t.page, "turn");
          continue;
        }
      } else this.streak = 0;
      break;
    }
  }

  // Has the tracking just raced ahead much faster than the pianist has been playing? (It can slide through a held
  // note or a passage it isn't sure of.) Then a page turn waits until the pace looks right again, or the tracking
  // comes back: common sense says a pianist doesn't suddenly play half again as fast.
  racing() {
    const tr = this.trail, n = tr ? tr.length : 0, sec = FRAME_RATE;
    if (n < 3 * sec) return false;
    const base = tr[n - 1 - sec];
    const pace = Math.min(2.5, Math.max(0.5, (base - tr[0]) / (n - 1 - sec)));
    return tr[n - 1] > base + sec * pace * this.cfg.racePace + 5;
  }

  // Before turning: do the last couple of seconds really sound like the music leading up to this point?
  // (Random playing can drift the tracking along; it never matches this well.) Checked at most every 0.15 s.
  confirmed() {
    if (this.trackingWell()) return true;
    if (this.verdict && this.verdict.until > this.clock) return this.verdict.ok;
    let ok = true;
    if (this.enoughToLookUp()) {
      const { row, background } = this.searchRecent();
      ok = this.searcher.costNear(row, this.position, this.frames.jump) <= this.limits(this.position).turnRatio * background;
    }
    this.verdict = { ok, until: this.clock + this.frames.searchEvery };
    return ok;
  }

  // Has the tracker stood (nearly) still through the last few seconds of playing? (see stallSeconds)
  stalled() {
    const n = Math.round((this.cfg.stallSeconds || 0) * FRAME_RATE), tr = this.stallTrail;
    if (!n || !tr || tr.length <= n || this.recent.length < Math.min(n, this.frames.query)) return false; // (recent: the last 2.5 s)
    let sounding = 0;
    for (const f of this.recent) if (f.sounding) sounding++;
    if (sounding < 0.8 * this.recent.length) return false;
    return tr[tr.length - 1] - tr[tr.length - 1 - n] < this.cfg.stallShare * n;
  }

  // Is the tracker's own frame-by-frame match clearly better than a random moment of the piece?
  trackingWell() {
    return this.typicalCost > 0 && this.recentCost <= this.limits(this.position).trackRatio * this.typicalCost;
  }

  show(page, why) {
    if (page === this.page) return;
    this.page = page;
    // playing on over a page turn keeps the pianist's page choice in force, on the new page
    const now = this.clock || 0;
    if (why === "turn" && this.anchor && now < this.anchor.until) this.anchor = { page, until: now + this.frames.anchor, seen: true };
    // found elsewhere after playing on the anchor's page: the pianist has moved on (the anchor only guards the page
    // they meant to start from, or turned to, until the music has been heard there)
    if (why === "jump" && this.anchor && this.anchor.seen && Math.abs(page - this.anchor.page) > 1) this.anchor = null;
    if (this.belief) this.belief.setPage(page);
    if (this.noteBelief) this.noteBelief.setPage(page);
    if (this.onTurn) this.onTurn(page, why);
  }

  // Choose among lookup results. Places that sound equally good (a repeated section) are told apart by
  // the page the pianist is looking at, or the page next to it.
  choose(candidates, background) {
    if (!candidates.length) return null;
    if (this.cfg.repeatTwins) candidates = this.withTwins(candidates);
    const best = candidates[0];
    if (best.cost > this.cfg.goodCost || best.cost > this.limits(best.frame).goodRatio * background) return null;
    const limit = Math.max(best.cost * this.cfg.ambiguity, best.cost + this.limits(best.frame).alikeMargin);
    // Common sense: a copy of this music on the page showing (or the next) wins even when it fits a little less
    // well than one further away; small differences between copies are mostly noise
    const wide = Math.max(best.cost * this.cfg.pageAmbiguity, best.cost + 2 * this.limits(best.frame).alikeMargin);
    const onPage = candidates.filter((c) => c.cost <= wide && c.cost <= this.limits(c.frame).goodRatio * background && c.cost <= this.cfg.goodCost);
    const alike = candidates.filter((c) => c.cost <= limit || (onPage.includes(c) && Math.abs(this.pageAt[c.frame] - this.page) <= 1));
    if (alike.length === 1) return best;
    // Music that sounds the same in several places only moves us to one on the page the pianist is looking at,
    // or else the page next to it (going back over a page turn is common), earlier first. Further away they may be
    // playing a copy that was never taught; if they really jumped there, they'll flip the page.
    // Among those, the place just ahead of where we think the pianist is (or was, just before we lost them) comes
    // first, since they usually go on; after a pause, the nearest place behind; then the earliest
    // After a pause the pianist more often goes back (to repeat something): then the nearest place behind comes first
    // Copies of the same music: what was played just before (up to `longQuery` seconds) usually tells them apart
    const told = this.longerLook(alike);
    if (told) return told;
    const from = this.status === "following" ? this.position : this.lostAt ? this.lostAt.position : this.resumeAt;
    const ahead = (c) => {
      if (from < 0) return Infinity;
      const d = c.frame - from;
      if (this.expectJump) return d <= this.frames.jump ? -d : 1e6 + d;
      return d >= -this.frames.jump ? d : Infinity;
    };
    // Once a lookup has picked one of the copies, later lookups stay with it while it still fits (otherwise the
    // pick could flicker between copies and never settle)
    const vote = this.farVote || this.pending;
    const cont = (c) => (vote && Math.abs(c.frame - (vote.frame + this.clock - vote.clock)) <= this.frames.jump ? 0 : 1);
    for (const distance of [0, 1]) {
      const near = alike.filter((c) => Math.abs(this.pageAt[c.frame] - this.page) === distance);
      if (near.length) return near.sort((a, b) => cont(a) - cont(b) || ahead(a) - ahead(b) || a.frame - b.frame)[0];
    }
    // None on or next to the page showing: the pianist jumped without turning the page. The earliest copy is the
    // best guess (moving there still takes lookups agreeing for a while; a page flip corrects it at once)
    return alike.sort((a, b) => cont(a) - cont(b) || a.frame - b.frame)[0];
  }

  // A repeat plays the same written bars again, so its passes are the same notes: what tells their sound apart is only
  // what rings in from before (or the quiet before the first bar), which can favor the second pass at the very start
  // (with the learned piano sound, the "pause" performance's first look took the repeat and the first turn was missed).
  // Each candidate's repeat twins (same section, same measure, another place in the played order, at the same share of
  // the bar) join the candidates at its cost, so the usual rules decide: the page showing, just ahead of where the
  // pianist was, else the earliest.
  withTwins(candidates) {
    const L = this.lesson;
    if (!L.measure || !L.played) return candidates;
    if (!this.twinSpans) {
      const spans = new Map(), byMeasure = new Map();
      for (let i = 0; i < L.length; i++) {
        if (L.played[i] < 0 || L.measure[i] < 0) continue;
        const k = L.startOf[i] + ":" + L.played[i], sp = spans.get(k);
        if (sp) sp[1] = i;
        else {
          spans.set(k, [i, i]);
          const mk = L.startOf[i] + ":" + L.measure[i];
          if (!byMeasure.has(mk)) byMeasure.set(mk, []);
          byMeasure.get(mk).push(L.played[i]);
        }
      }
      this.twinSpans = { spans, byMeasure };
    }
    const { spans, byMeasure } = this.twinSpans, out = candidates.slice();
    for (const c of candidates) {
      const f = c.frame, s0 = L.startOf[f];
      if (L.played[f] < 0 || L.measure[f] < 0) continue;
      const plays = byMeasure.get(s0 + ":" + L.measure[f]);
      if (!plays || plays.length < 2) continue;
      const [a, b] = spans.get(s0 + ":" + L.played[f]), share = (f - a) / Math.max(1, b - a + 1);
      for (const p of plays) {
        if (p === L.played[f]) continue;
        const [a2, b2] = spans.get(s0 + ":" + p), t = Math.min(b2, a2 + Math.round(share * (b2 - a2 + 1)));
        if (out.some((o) => Math.abs(o.frame - t) <= this.frames.jump)) continue;
        out.push({ ...c, frame: t, twin: true });
      }
    }
    return out.sort((x, y) => x.cost - y.cost);
  }

  // Among places that fit the last seconds about equally (copies of the same music), the one that fits the longer
  // stretch played before clearly better (by `longRatio`), else null. Only with enough continuous playing heard.
  longerLook(alike) {
    const F = this.frames, h = this.history;
    if (alike.length < 2 || h.length < F.query + F.minQuery) return null;
    let sounding = 0;
    for (const f of h) if (f.sounding) sounding++;
    if (sounding < 0.6 * h.length) return null;
    // Only when every candidate has the whole stretch before it in its own section (leaving out the section's first
    // second, where the playing only starts): a place near a section's start has less music before it, and what is
    // there sounds unlike the same bars played on from before, so a copy deeper into another section would win
    // unfairly (a section taught from beat 36 lost its bar 42 to the same bar's copy in a section from beat 0, on
    // another page); the page showing decides then
    const L = this.lesson, perFrame = Math.max(1, this.pace() || 1);
    const room = Math.min(...alike.map((c) => (c.frame - L.startOf[c.frame] - FRAME_RATE) / perFrame));
    if (room < h.length) return null;
    const { row } = this.searcher.search(h);
    if (!row) return null;
    const se = this.searcher;
    const scored = alike.map((c) => {
      const k = se.coarseIndex(c.frame);
      let best = Infinity;
      for (let d = -2; d <= 2; d++) if (row[k + d] !== undefined && se.first[k + d] === se.first[k]) best = Math.min(best, row[k + d]);
      return { c, cost: best };
    }).sort((a, b) => a.cost - b.cost);
    return Number.isFinite(scored[0].cost) && scored[0].cost <= this.cfg.longRatio * scored[1].cost ? scored[0].c : null;
  }

  // The best place for the last moment of playing within a few seconds after where the pianist was lost, if it fits
  // well; else null
  nearLost() {
    const F = this.frames;
    const tail = this.recent.slice(-F.minQuery);
    let sounding = 0;
    for (const f of tail) if (f.sounding) sounding++;
    if (sounding < 0.75 * F.minQuery) return null;
    const { row, background } = this.searcher.search(tail);
    if (!row) return null;
    const at = this.lostAt.position, se = this.searcher;
    const c0 = se.coarseIndex(Math.max(this.lesson.startOf[at], at - FRAME_RATE));
    const c1 = se.coarseIndex(Math.min(this.lesson.endOf[at] - 1, at + 5 * FRAME_RATE));
    let best = -1;
    for (let c = c0; c <= c1; c++) if (best < 0 || row[c] < row[best]) best = c;
    if (best < 0) return null;
    const frame = se.endFrame[best];
    return row[best] <= this.limits(frame).goodRatio * background && row[best] <= this.cfg.goodCost ? frame : null;
  }

  // The best place on the page showing, when it fits at least so-so (sections with a weakRatio only: sheet music);
  // else null. { frame, cost }
  weakOnPage(row, background) {
    if (!row) return null;
    const se = this.searcher;
    let best = -1;
    for (let j = 0; j < row.length; j++) {
      const f = se.endFrame[j];
      if (this.pageAt[f] !== this.page || !this.limits(f).weakRatio) continue;
      if (best < 0 || row[j] < row[best]) best = j;
    }
    if (best < 0) return null;
    const frame = se.endFrame[best];
    return row[best] <= this.limits(frame).weakRatio * background ? { frame, cost: row[best] } : null;
  }

  enoughToLookUp() {
    let sounding = 0;
    for (const f of this.recent) if (f.sounding) sounding++;
    return sounding >= this.frames.minQuery;
  }

  // We don't know where the pianist is: look up the recent playing in the whole piece
  lookUp() {
    if (!this.enoughToLookUp()) return;
    this.sinceLookup = 0;
    let { candidates, background, row } = this.searchRecent();
    this.lastSearch = { row, background };
    let pick = this.choose(candidates, background);
    let strong = pick && candidates[0].cost <= this.limits(candidates[0].frame).strongRatio * background;
    if (!strong && this.recent.length > this.frames.minQuery && (!pick || this.limits(pick.frame).tail)) {
      // The older part of what we heard may be something else (noodling just before): try the last moment alone
      const tail = this.searcher.search(this.recent.slice(-this.frames.minQuery));
      const tailPick = this.choose(tail.candidates, tail.background);
      if (tailPick && this.limits(tailPick.frame).tail && tail.candidates[0].cost <= this.cfg.strongRatio * tail.background) {
        ({ candidates, background } = tail);
        this.lastSearch = { row: tail.row, background: tail.background };
        pick = tailPick;
        strong = true;
      }
    }
    // Just lost the pianist? The last moment alone, compared with the few bars right after where they were, often
    // settles it sooner (what came before may be a long held chord or a hesitation the lesson doesn't have)
    if (!strong && this.lostAt && this.clock - this.lostAt.clock < 10 * FRAME_RATE) {
      const near = this.nearLost();
      if (near) {
        const nv = this.nearVote;
        const agrees = nv && Math.abs(near - (nv.frame + this.clock - nv.clock)) <= this.frames.jump;
        this.nearVote = { frame: near, clock: this.clock };
        if (agrees) { this.moveTo(near); return; }
      } else this.nearVote = null;
    }
    // Sheet music read from a scan can fit real playing only so-so everywhere (misread rhythms, a different edition):
    // then nothing passes as good, and following would never start. The page the pianist is looking at is a strong
    // hint, though: the best place on it is taken once several lookups in a row agree on it, moving on with the
    // playing (random playing or talking doesn't move through the music like that).
    if (!pick) {
      const weak = this.lastSearch ? this.weakOnPage(this.lastSearch.row, this.lastSearch.background) : null;
      const wv = this.weakVote;
      const agrees = weak && wv && Math.abs(weak.frame - (wv.frame + (this.clock - wv.clock))) <= this.frames.jump;
      this.weakVote = weak ? { frame: weak.frame, clock: this.clock, count: agrees ? wv.count + 1 : 1 } : null;
      this.pending = null;
      if (this.weakVote && this.weakVote.count >= this.cfg.weakVotes) { this.weakVote = null; this.moveTo(weak.frame); }
      return;
    }
    this.weakVote = null;
    {
      const lookup = this.lastSearch;
      const stay = lookup ? this.leavesAnchor(pick, lookup.row, lookup.background) : null;
      if (stay) {
        // the place on the pianist's page, if it fits well enough; otherwise wait
        if (stay.frame >= 0 && stay.cost <= this.limits(stay.frame).goodRatio * background && stay.cost <= this.cfg.goodCost) {
          pick = { frame: stay.frame, cost: stay.cost };
          strong = stay.cost <= this.limits(stay.frame).strongRatio * background;
        } else { this.pending = null; return; }
      }
    }
    // Just lost the pianist? They most likely picked up where they were (playing something else doesn't move
    // them through the piece): prefer the good place closest to there, unless somewhere else fits clearly better
    if (this.lostAt && this.clock - this.lostAt.clock < 20 * FRAME_RATE) {
      const at = this.lostAt.position, reach = 3 * FRAME_RATE;
      const near = candidates
        .filter((c) => Math.abs(c.frame - at) <= reach && c.cost <= this.limits(c.frame).goodRatio * background && c.cost <= this.cfg.goodCost)
        .sort((x, y) => Math.abs(x.frame - at) - Math.abs(y.frame - at))[0];
      if (near && near !== pick && !(pick.cost < this.cfg.jumpRatio * near.cost && near.cost - pick.cost >= this.limits(pick.frame).jumpMargin)) {
        pick = near;
        strong = near.cost <= this.limits(near.frame).strongRatio * background;
      }
    }
    // Lost in the middle of a run-through (a fumble, a smudged passage): the pianist plays on at their tempo, so they
    // should be about where that tempo has taken them by now. For `runThroughHold` seconds a place far from there
    // needs a strong fit agreed on by several lookups; near there, the usual rules
    const L0 = this.lostAt;
    if (L0 && L0.runThrough && !this.flip && this.clock - L0.clock < this.cfg.runThroughHold * FRAME_RATE) {
      const expect = L0.position + (this.clock - L0.clock) * L0.pace, reach = 4 * FRAME_RATE;
      if (Math.abs(pick.frame - expect) > reach) {
        const near = candidates
          .filter((c) => Math.abs(c.frame - expect) <= reach && c.cost <= this.limits(c.frame).goodRatio * background)
          .sort((x, y) => x.cost - y.cost)[0];
        if (near) { pick = near; strong = near.cost <= this.limits(near.frame).strongRatio * background; }
        else {
          const rv = this.rtVote, agrees = rv && Math.abs(pick.frame - (rv.frame + (this.clock - rv.clock))) <= this.frames.jump;
          this.rtVote = { frame: pick.frame, clock: this.clock, since: agrees ? rv.since : this.clock };
          if (!(strong && this.clock - this.rtVote.since >= this.cfg.runThroughAgree * FRAME_RATE)) { this.pending = null; return; }
        }
      }
    }
    // Common sense: a so-so match may move us within the page on screen, but going to another page takes a strong
    // match (or a page flip by the pianist), since a look-alike passage on another page is more likely than a jump
    // (After a pause a restart is expected, and going back over a page turn is common: the next page either way is fine.)
    const pageGap = Math.abs(this.pageAt[pick.frame] - this.page);
    const otherPage = pageGap > 0 && !(this.flip && this.pageAt[pick.frame] === this.flip.page) && !(this.expectJump && pageGap === 1);
    if (otherPage && !strong) {
      // ... unless lookups keep agreeing on that place for a while: then the pianist really is there (they jumped
      // without turning to the page)
      const fv = this.farVote, F = this.frames;
      const agreesFar = fv && Math.abs(pick.frame - (fv.frame + (this.clock - fv.clock))) <= F.jump;
      this.farVote = { frame: pick.frame, clock: this.clock, since: agreesFar ? fv.since : this.clock };
      this.pending = null;
      if (agreesFar && this.clock - this.farVote.since >= F.farAgree && pick.cost <= this.limits(pick.frame).goodRatio * background) this.moveTo(pick.frame);
      return;
    }
    this.farVote = null;
    const agrees = this.pending && Math.abs(this.pending.frame - pick.frame) <= this.frames.jump;
    if (strong || agrees) this.moveTo(pick.frame);
    else this.pending = { ...pick, clock: this.clock };
  }

  // The search of the recent playing, shared by everything that needs it at this moment
  searchRecent() {
    const c = this.searchCache;
    if (c && c.clock === this.clock && c.n === this.recent.length) return c.result;
    const result = this.searcher.search(this.recent, { fromStart: this.recentFresh });
    this.searchCache = { clock: this.clock, n: this.recent.length, result };
    return result;
  }

  // Update the belief with a search of the recent playing, and act on it (see belief in FOLLOW_SETTINGS)
  beliefStep() {
    this.sinceBelief = 0;
    const cfg = this.cfg, F = this.frames;
    const { row, background } = this.searchRecent();
    if (!row) return;
    this.lastSearch = { row, background };
    const est = this.belief.update(row, background);
    this.beliefEst = est;
    if (!est) return;
    // (only where the last seconds fit well enough to be the piece at all: noodling fits nowhere)
    const good = (j) => { const c = this.searcher.costNear(row, j, F.jump); return c <= this.limits(j).goodRatio * background && c <= cfg.goodCost; };
    if (this.status === "searching") {
      if (est.conf >= cfg.beliefStart && good(est.frame)) this.moveTo(est.frame);
      return;
    }
    if (this.status !== "following") return;
    // (the same bar in another section, e.g. one learned from the pianist's playing, is not somewhere else)
    const pl = this.lesson.played, sameBar = pl && pl[est.frame] >= 0 && pl[this.position] >= 0 && Math.abs(pl[est.frame] - pl[this.position]) <= 1;
    const far = !sameBar && (Math.abs(est.frame - this.position) > F.jump || this.lesson.startOf[est.frame] !== this.lesson.startOf[this.position]);
    const here = cfg.beliefAssist ? this.belief.massNear(this.searcher.coarseIndex(this.position)) : 0;
    const cEst = this.searcher.costNear(row, est.frame, F.jump), cHere = this.searcher.costNear(row, this.position, F.jump);
    const fits = !cfg.beliefAssist || (cEst <= cfg.beliefFit * cHere && cHere - cEst >= this.limits(est.frame).jumpMargin);
    const free = cfg.beliefWhenWell || !this.trackingWell() || this.stalled();
    // (the page the pianist turned to or started from holds as it does for lookups: see leavesAnchor)
    const stays = () => cfg.beliefAssist && !!this.leavesAnchor({ frame: est.frame, cost: cEst }, row, background);
    const gap = Math.abs(this.pageAt[est.frame] - this.page);
    const otherPage = gap > 0 && !(this.flip && this.pageAt[est.frame] === this.flip.page) && !(this.expectJump && gap === 1);
    // (... nor to another page while a place on the page showing fits about as well: the same rule as choose())
    const copyOnPage = () => {
      if (!cfg.beliefAssist || !otherPage) return false;
      let best = Infinity;
      for (let c = 0; c < row.length; c++) if (this.pageAt[this.searcher.endFrame[c]] === this.page && row[c] < best) best = row[c];
      return best <= Math.max(cEst * cfg.pageAmbiguity, cEst + 2 * this.limits(est.frame).alikeMargin);
    };
    if (far && free && est.conf >= cfg.beliefJump && here * cfg.beliefRatio < est.conf && fits && good(est.frame) && !stays() && !copyOnPage()) {
      const v = this.bVote, agrees = v && Math.abs(est.frame - v.frame) <= 2 * F.jump + (this.clock - v.clock) * 3;
      this.bVote = { frame: est.frame, clock: this.clock, count: agrees ? v.count + 1 : 1 };
      if (this.bVote.count >= cfg.beliefVotes) { this.bVote = null; this.moveTo(est.frame); }
      return;
    }
    this.bVote = null;
    if (!far) { this.holdTurns = false; this.expectJump = false; }
    if (cfg.beliefHold && est.conf < cfg.beliefHold && !this.trackingWell()) {
      this.lostAt = { position: this.position, clock: this.clock, pace: this.pace(), runThrough: this.inRunThrough };
      this.status = "searching";
    }
  }

  // We think we know where the pianist is: check that nowhere else fits much better
  checkForJump() {
    this.sinceLookup = 0;
    if (!this.enoughToLookUp()) return;
    const F = this.frames, cfg = this.cfg;
    const { candidates, row, background } = this.searchRecent();
    const pick = this.choose(candidates, background);
    const here = this.searcher.costNear(row, this.position, F.jump);
    // Two checks in a row where what we hear doesn't fit where we are (or anywhere): we've lost the pianist
    // (if the tracker's own frame-by-frame match is good, we haven't lost anyone, whatever this slower check says)
    this.misfit = here <= this.limits(this.position).lostRatio * background || this.trackingWell() ? 0 : (this.misfit || 0) + 1;
    if (this.misfit >= 2) {
      this.misfit = 0;
      this.lostAt = { position: this.position, clock: this.clock, pace: this.pace(), runThrough: this.inRunThrough };
      this.status = "searching";
      this.sinceLookup = F.searchEvery;
      return;
    }
    if (!pick) { this.vote = null; return; }
    // Back to the pianist's page: we're following a copy of this music elsewhere while the same music on the page
    // they turned to (or started from) fits about as well
    const a = this.anchor;
    const away = a ? Math.abs(this.pageAt[this.position] - a.page) : 0;
    if (a && (this.clock || 0) < a.until && (away > 1 || (away === 1 && !a.seen))) {
      const best = this.anchorBest(row, away > 1 ? 1 : 0);
      if (best && best.cost <= this.limits(best.frame).goodRatio * background && best.cost <= cfg.pageAmbiguity * Math.min(here, candidates[0].cost)) {
        this.moveTo(best.frame);
        return;
      }
    }
    // Common sense: while what we hear still fits where we are, the pianist is there, however well some copy of
    // the music elsewhere fits (refrains); only a page flip by the pianist overrides that
    const well = this.trackingWell() && !this.stalled();
    if (well && this.anchor && this.pageAt[this.position] === this.anchor.page) this.anchor.seen = true;
    if (well && !this.takesSayElsewhere(pick, here, background) && !(this.flip && this.pageAt[this.position] !== this.flip.page)) {
      this.vote = null;
      this.holdTurns = false;
      this.expectJump = false;
      return;
    }
    if (this.leavesAnchor(pick, row, background)) { this.vote = null; return; }
    if (Math.abs(pick.frame - this.position) <= F.jump) {
      // the best fit is where we already are: the pianist went on from there
      this.vote = null;
      this.holdTurns = false;
      this.expectJump = false;
      return;
    }
    // The pianist flipped to a page we didn't think they were on, and the music fits there: go there
    if (this.flip && this.pageAt[pick.frame] === this.flip.page && this.pageAt[this.position] !== this.flip.page) {
      this.moveTo(pick.frame);
      return;
    }
    if (pick.cost >= cfg.jumpRatio * here || here - pick.cost < this.limits(pick.frame).jumpMargin) {
      this.vote = null;
      if (here <= candidates[0].cost + cfg.alikeMargin) {
        // where we are fits as well as anywhere (a repeated passage): carry on
        this.holdTurns = false;
        this.expectJump = false;
      }
      return;
    }
    const same = this.vote && Math.abs(this.vote.frame - pick.frame) < 2 * F.jump;
    this.vote = { frame: pick.frame, count: same ? this.vote.count + 1 : 1 };
    const strong = pick.cost <= this.limits(pick.frame).strongRatio * background;
    // A run-through (a while of steady following, no stop, no flip): the pianist plays on at their tempo and doesn't
    // jump, so leaving takes much more: a far better fit, agreed on by more checks in a row
    if (this.inRunThrough && !this.flip) {
      if (pick.cost <= cfg.runThroughRatio * here && this.vote.count >= cfg.runThroughVotes) this.moveTo(pick.frame);
      return;
    }
    if (this.vote.count >= (this.expectJump && strong ? 1 : 2)) this.moveTo(pick.frame);
  }

  // The pianist's own takes clearly put them somewhere else than where the tracker is (see takesOverrule)
  takesSayElsewhere(pick, here, background) {
    const cfg = this.cfg, r = this.searchCache && this.searchCache.result, takes = r && r.takes;
    if (!takes || !cfg.takesOverrule || !pick) return false;
    const se = this.searcher, L = this.lesson, cp = se.coarseIndex(pick.frame), ch = se.coarseIndex(this.position);
    if (Math.abs(pick.frame - this.position) <= this.frames.jump) return false;
    if (L.played && Math.abs(L.played[pick.frame] - L.played[this.position]) <= 1) return false; // the same or the next bar
    let takeHere = Infinity;
    for (let j = Math.max(0, ch - 3); j <= Math.min(takes.length - 1, ch + 3); j++) takeHere = Math.min(takeHere, takes[j]);
    return takes[cp] < Infinity && pick.cost <= cfg.takesOverrule * here && takes[cp] <= cfg.takesOverruleTake * Math.min(takeHere, here) &&
      pick.cost <= this.limits(pick.frame).goodRatio * background;
  }

  // Playing straight through for a while (see runThrough): set back by any stop, jump, flip, "I'm here" or lost moment
  get inRunThrough() { return this.cfg.runThrough > 0 && (this.steady || 0) >= this.cfg.runThrough * FRAME_RATE; }

  // Notes heard (following by notes, 1.2): notes [{ t, midi }] with t in seconds on the frames' clock (frame.time),
  // heard up to time upTo (they arrive late: a transcriber needs some sound after a note). Any notes may be passed; the
  // last few seconds before upTo are used. Notes heard while someone talked are left out.
  // Settings for the note recognizer in use (Transkun's notes are surer than Basic Pitch's): over cfg.notes, and its
  // belief over cfg.notes.belief. Call before the first notes arrive.
  useNoteSettings(over = {}) {
    const N = this.cfg.notes || {};
    this.cfg = { ...this.cfg, notes: { ...N, ...over, belief: { ...(N.belief || {}), ...(over.belief || {}) }, match: { ...(N.match || {}), ...(over.match || {}) } } };
    this.noteBelief = null;
  }

  hearNotes(notes, upTo) {
    const N = this.cfg.notes, L = this.lesson;
    if (!N || !L.written || !L.written.t.length) return;
    if (!this.noteBelief) {
      const matcher = new NoteMatcher(L.written, { ...MATCH_SETTINGS, ...N.match });
      this.noteBelief = new NoteBelief(this.searcher, L, matcher, { ...NOTE_BELIEF, ...N.belief });
      this.noteBelief.setPage(this.page);
      this.noteClock = this.clock || 0;
    }
    const sp = this.speechSpans;
    const kept = sp && sp.length ? notes.filter((n) => !sp.some(([a, b]) => n.t >= a - 0.1 && n.t <= b + 0.1)) : notes;
    const played = (this.clock || 0) - this.noteClock;
    this.noteClock = this.clock || 0;
    if (!this.noteBelief.hear(kept, upTo, played)) return;
    this.noteStep(upTo);
  }

  // Act on the note belief (see notes in FOLLOW_SETTINGS)
  noteStep(upTo) {
    const B = this.noteBelief, N = this.cfg.notes, F = this.frames, se = this.searcher;
    const lag = this.lastTime !== undefined ? Math.max(0, Math.round((this.lastTime - upTo) * FRAME_RATE)) : Math.round(N.lag * FRAME_RATE);
    const est = B.best(), frame = B.estimateFrame(lag), cEst = B.cost[est.coarse];
    if (N.vouch > 0) { const hc = se.coarseIndex(Math.max(this.lesson.startOf[this.position], this.position - lag)); this.noteHere = { clock: this.clock || 0, mass: B.massNear(hc), cost: B.cost[hc] }; }
    this.noteEst = { frame, mass: est.mass, cost: cEst };
    if (cEst > N.fitCost) { this.nVote = null; return; } // the notes fit nowhere well (noodling, or misheard)
    // (at the end of the music, what follows is a held chord or a restart: only a pause first says restart)
    if (this.status !== "waiting" && this.lesson.endOf[this.position] - this.position < 1.5 * FRAME_RATE && !B.restarted && Math.abs(frame - this.position) > F.jump) { this.nVote = null; return; }
    if (this.status === "searching") {
      if (est.mass >= N.startMass && (this.anchorOk(frame) || est.mass >= N.anchorMass)) this.moveTo(frame);
      return;
    }
    if (this.status !== "following") return;
    // (the same bar in another section, e.g. one learned from the pianist's playing, is not somewhere else)
    const pl = this.lesson.played, sameBar = pl && pl[frame] >= 0 && pl[this.position] >= 0 && Math.abs(pl[frame] - pl[this.position]) <= 1;
    // (nor is a written copy of the bar the follower is in, a repeat or the same notes elsewhere: notes can't tell copies
    // apart, the tracker and the page rules do)
    const Ls = this.lesson, ms = Ls.measure, canon = (m) => (Ls.sameAs && Ls.sameAs[m] >= 0 ? Ls.sameAs[m] : m);
    const copy = ms && ms[frame] >= 0 && ms[this.position] >= 0 && (Math.abs(ms[frame] - ms[this.position]) <= 1 || canon(ms[frame]) === canon(ms[this.position]));
    const far = !sameBar && !copy && (Math.abs(frame - this.position) > F.jump || this.lesson.startOf[frame] !== this.lesson.startOf[this.position]);
    if (!far) { this.nVote = null; return; }
    const here = B.massNear(se.coarseIndex(Math.max(this.lesson.startOf[this.position], this.position - lag)));
    let need = N.decideMass;
    if (!this.anchorOk(frame)) need = Math.max(need, N.anchorMass); // the page the pianist turned to holds
    if (this.inRunThrough) need = Math.max(need, N.runMass);
    // (... nor to another page while a place on the page showing fits about as well: copies)
    const gap = Math.abs(this.pageAt[frame] - this.page);
    const otherPage = gap > 0 && !(this.flip && this.pageAt[frame] === this.flip.page);
    let copyOnPage = false;
    if (otherPage) {
      for (let c = 0; c < B.cost.length; c++) if (this.pageAt[se.endFrame[c]] === this.page && B.cost[c] <= cEst + N.alike) { copyOnPage = true; break; }
    }
    let soundOk = true;
    if (N.chromaFit > 0 && this.enoughToLookUp()) {
      const { row } = this.searchRecent();
      if (row) soundOk = se.costNear(row, frame, F.jump) <= N.chromaFit * se.costNear(row, this.position, F.jump);
    }
    if (est.mass >= need && here * N.over < est.mass && !copyOnPage && soundOk) {
      const v = this.nVote, agrees = v && Math.abs(frame - v.frame) <= 2 * F.jump + (this.clock - v.clock) * 3;
      this.nVote = { frame, clock: this.clock, count: agrees ? v.count + 1 : 1 };
      if (this.nVote.count >= N.votes) { this.nVote = null; this.moveTo(frame); this.noteMoved = this.clock; }
      return;
    }
    this.nVote = null;
  }

  // How often notes are wanted (the listening pace, see engine/notepace.js): "burst" for a few seconds after a restart
  // (a pause, a jump, a page flip) and while searching or unsure, "normal" while following steadily
  needsNotes() {
    const now = this.clock || 0, burst = Math.round((this.cfg.notes?.burstFor ?? 4) * FRAME_RATE);
    if (this.status !== "following" || this.unsure || !this.trackingWell()) return "burst";
    if (this.lastRestart !== undefined && now - this.lastRestart < burst) return "burst";
    if (this.noteFlip !== undefined && now - this.noteFlip < burst) return "burst";
    return "normal";
  }

  // Start tracking from lesson frame j (after a lookup), and show the page that goes with it
  moveTo(j) {
    this.lastRestart = this.clock || 0;
    this.steady = 0;
    this.moves = (this.moves || 0) + 1; // lets the measure highlight follow a jump at once
    this.D.fill(Infinity);
    this.next.fill(Infinity);
    this.D[j] = 0;
    this.reach = j;
    this.position = j;
    this.trail = [];
    this.stallTrail = [];
    this.recentCost = 0.2;
    this.lostRun = 0;
    this.streak = 0;
    this.vote = null;
    this.expectJump = false;
    this.holdTurns = false;
    this.status = "following";
    this.flip = null;
    this.pending = null;
    this.farVote = null;
    this.nearVote = null;
    this.verdict = null;
    this.misfit = 0;
    this.lostAt = null;
    const turns = this.lesson.turns;
    this.turnIndex = turns.findIndex((t) => t.frame > j);
    if (this.turnIndex < 0) this.turnIndex = turns.length;
    // landed in a turn's lead window (its page hasn't begun): that turn waits until the new page itself is reached, so a
    // jump to the wrong place doesn't turn the page a beat early on its own say-so
    const tl = turns[this.turnIndex];
    this.lateTurn = tl && tl.frame - this.aheadOf(tl) <= j ? this.turnIndex : -1;
    this.show(this.pageAt[j], "jump");
  }

  // The pianist showed where they are ("I'm here": they held a bar): played bar p, a played-order index. Following
  // starts from that bar's beginning (the copy they learned from their own playing, if one covers it), and that place
  // holds like a page they turned to: for the next half minute of playing, a lookup only moves away with a strong
  // match well ahead of the best place there. Returns false when the bar isn't in the lesson.
  tellPlace(p) {
    const L = this.lesson;
    let j = -1;
    for (let k = 0; k < L.length; k++) {
      if (L.played[k] !== p) continue;
      if (j < 0 || (!L.fromScore[k] && L.fromScore[j])) j = k;
      if (!L.fromScore[k]) break;
    }
    if (j < 0) return false;
    this.moveTo(j);
    this.recent = []; // what was heard before belongs elsewhere
    this.recentFresh = true;
    this.anchor = { page: this.pageAt[j], until: (this.clock || 0) + this.frames.anchor, seen: true };
    this.told = { frame: j, clock: this.clock || 0 };
    return true;
  }

  // The pianist turned a page by hand
  pianistTurned(page) {
    this.page = page;
    if (this.belief) { this.belief.setPage(page); this.belief.restart(true); }
    if (this.noteBelief) { this.noteBelief.setPage(page); this.noteBelief.restart(); }
    this.noteFlip = this.clock || 0; // listen for notes faster until following steadily again (see needsNotes)
    this.steady = 0;
    // the pianist has shown us where they are: stay on that page (or next to it) unless the music clearly says otherwise
    this.anchor = { page, until: this.clock + this.frames.anchor };
    const turns = this.lesson.turns;
    // skip any automatic turn that is due now or very soon: the pianist took care of it
    while (this.turnIndex < turns.length && turns[this.turnIndex].frame <= this.position + 3 * this.aheadOf(turns[this.turnIndex])) this.turnIndex++;
    // a flip away from where we think they are probably means they're about to play from there
    if (this.pageAt[this.position] !== page) {
      this.expectJump = true;
      this.flip = { page, left: this.frames.flip };
    }
  }

  get unsure() {
    return this.status === "following" && this.recentCost > this.cfg.unsureCost && !this.notesVouch();
  }

  // Whether the notes heard vouch for where the follower is (see vouch in FOLLOW_SETTINGS.notes)
  notesVouch() {
    const N = this.cfg.notes, h = this.noteHere;
    if (!N || !(N.vouch > 0) || !h) return false;
    if (h.clock < (this.lastRestart || 0) + N.vouchAfter * FRAME_RATE) return false;
    return (this.clock || 0) - h.clock <= N.vouchFresh * FRAME_RATE && h.mass >= N.vouch && h.cost <= N.fitCost;
  }

  state() {
    return {
      status: this.status,
      unsure: this.unsure,
      page: this.page,
      position: this.position / FRAME_RATE,
      // how far through the taught section the pianist is in
      progress: (this.position - this.lesson.startOf[this.position]) / Math.max(1, this.lesson.endOf[this.position] - this.lesson.startOf[this.position] - 1),
      recentCost: this.recentCost,
    };
  }
}
