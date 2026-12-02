// Correcting the reading from the pianist's playing, strictly. The note check (notecheck.js) says, after a session,
// which written notes weren't heard and what was played instead. One session proves nothing (a slip, a fluke of the
// note recognizer): a written note is only corrected when the same thing happened every single time that bar was
// played with the follower sure of the place, in at least `minPasses` separate passes on at least `minDays`
// different days: always missing (the reader added a note that isn't there: it's taken out), or always the same other
// note in its place (the reader got the pitch wrong: it's replaced). Played as written even once: never corrected.
export const CORRECT_SETTINGS = {
  minPasses: 3,
  minDays: 2,
};

const keyOf = (e) => `${e.measure}|${Math.round(e.beat * 48)}|${e.midi}`;

// Adds a checked session (checkNotes' result) to the evidence: { [note key]: { passes: [[passId, day, status, instead]] } }
// session: an id for the session; day: its date as "YYYY-MM-DD"
export function addEvidence(evidence, checked, { session, day }) {
  const out = { ...evidence };
  for (const e of checked.notes) {
    if (e.status !== "ok" && e.status !== "missed" && e.status !== "wrong") continue; // "unsure": timing, not playing
    const k = keyOf(e);
    const pass = `${session}@${Math.round(e.t * 2) / 2}`; // each time through the bar is a pass
    const rec = out[k] ? { passes: out[k].passes.slice() } : { passes: [] };
    if (!rec.passes.some((p) => p[0] === pass)) rec.passes.push([pass, day, e.status, e.status === "wrong" ? e.instead : null]);
    if (rec.passes.length > 40) rec.passes.splice(0, rec.passes.length - 40);
    out[k] = rec;
  }
  return out;
}

// The corrections the evidence proves: [{ measure, beat (quarters), midi, to (a midi number, or null: take it out) }]
export function corrections(evidence, cfg = CORRECT_SETTINGS) {
  const out = [];
  for (const [k, rec] of Object.entries(evidence)) {
    const ps = rec.passes;
    if (ps.length < cfg.minPasses || ps.some((p) => p[2] === "ok")) continue;
    if (new Set(ps.map((p) => p[1])).size < cfg.minDays) continue;
    const [measure, beat48, midi] = k.split("|").map(Number);
    if (ps.every((p) => p[2] === "missed")) out.push({ measure, beat: beat48 / 48, midi, to: null });
    else if (ps.every((p) => p[2] === "wrong" && p[3] === ps[0][3])) out.push({ measure, beat: beat48 / 48, midi, to: ps[0][3] });
  }
  return out;
}

// The score with the corrections made (a copy; notes matched by measure, beat and pitch)
export function applyCorrections(score, fixes) {
  if (!fixes || !fixes.length) return score;
  const by = new Map(fixes.map((f) => [`${f.measure}|${Math.round(f.beat * 48)}|${f.midi}`, f]));
  return {
    ...score,
    measures: score.measures.map((m, i) => {
      let changed = false;
      const notes = [];
      for (const n of m.notes) {
        const f = by.get(`${i}|${Math.round(n.start * 48)}|${n.midi}`);
        if (!f) { notes.push(n); continue; }
        changed = true;
        if (f.to !== null) notes.push({ ...n, midi: f.to });
      }
      return changed ? { ...m, notes } : m;
    }),
  };
}
