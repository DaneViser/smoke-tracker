// Cravings and the cigarettes that follow them: add, link, edit, remove, list by day.
// Each function that changes `state` saves; drawing is the caller's job.
//
// One craving = one entry. Its outcome: smoke === null → green (resisted), smoke.color "red" / "yellow".
// Linking rule (PLAN.md §4): "I smoked" attaches to the NEWEST craving that has no cigarette yet, was
// tapped at or before the cigarette, and at most `linkMinutes` before it. If there is none, the cigarette
// gets its own craving with auto: true ("you craved it, you just didn't tap first").

import { intIn, save, state, str, uid } from "./state.js";
import { dayKey } from "./dates.js";

// The day key a moment counts for, using the "new day starts at" setting.
export const dayOf = ms => dayKey(ms, state.settings.dayStartsAt);
export const todayKey = (now = Date.now()) => dayOf(now);
const MIN = 60 * 1000;
const sortCravings = () => state.cravings.sort((a, b) => a.at - b.at);
export const findCraving = id => state.cravings.find(c => c.id === id) || null;

// "I want one": a new craving, green until a cigarette is linked to it.
export function addCraving(now = Date.now()) {
  const c = { id: uid(), at: now, smoke: null, auto: false };
  state.cravings.push(c);
  sortCravings();
  save();
  return c;
}

export function removeCraving(id) {
  const i = state.cravings.findIndex(c => c.id === id);
  if (i < 0) return false;
  state.cravings.splice(i, 1);
  save();
  return true;
}

// Put a removed craving back (Undo after Delete).
export function restoreCraving(c) {
  if (findCraving(c.id)) return false;
  state.cravings.push(c);
  sortCravings();
  save();
  return true;
}

// The craving a cigarette at `smokeAt` would be linked to, or null.
export function openCravingFor(smokeAt) {
  const win = state.settings.linkMinutes * MIN;
  for (let i = state.cravings.length - 1; i >= 0; i--) {
    const c = state.cravings[i];
    if (c.smoke || c.at > smokeAt) continue;
    if (smokeAt - c.at > win) return null; // sorted by time: everything further back is older still
    return c;
  }
  return null;
}

// Still "deciding": no cigarette and tapped less than `linkMinutes` ago. Drawn outlined; counts as green.
export const isOpen = (c, now = Date.now()) => !c.smoke && now - c.at < state.settings.linkMinutes * MIN && c.at <= now;

// "I smoked". Returns { craving, linked } — linked = true if it went onto an existing craving.
// enjoy: how good it was, 1–10, or null (not rated).
export function addSmoke({ at = Date.now(), color, reason = "", link = true, enjoy = null } = {}) {
  const smoke = { at, color: color === "red" ? "red" : "yellow", reason: str(reason, 200).trim() };
  if (intIn(enjoy, 1, 10) !== null) smoke.enjoy = +enjoy;
  const open = link ? openCravingFor(at) : null;
  if (open) { open.smoke = smoke; open.edited = Date.now(); save(); return { craving: open, linked: true }; }
  const c = { id: uid(), at, smoke, auto: true };
  state.cravings.push(c);
  sortCravings();
  save();
  return { craving: c, linked: false };
}

// Undo of addSmoke(): a linked cigarette is taken off its craving (green again); an auto one disappears.
export function undoSmoke({ craving, linked }) {
  if (!linked) return removeCraving(craving.id);
  const c = findCraving(craving.id);
  if (!c) return false;
  c.smoke = null; c.edited = Date.now(); save();
  return true;
}

// Edit an entry: { at, smoke } (smoke null = "resisted after all"; smoke.enjoy null = not rated). Unknown extra fields are kept.
// A cigarette can't come before its craving, so the craving moves back to it if needed.
export function updateCraving(id, { at, smoke }) {
  const c = findCraving(id);
  if (!c) return null;
  if (at != null) c.at = at;
  c.edited = Date.now();
  if (smoke === null) c.smoke = null;
  else if (smoke) {
    c.smoke = Object.assign({}, c.smoke, smoke, { color: smoke.color === "red" ? "red" : "yellow", reason: str(smoke.reason, 200).trim() });
    if (intIn(c.smoke.enjoy, 1, 10) === null) delete c.smoke.enjoy; // enjoy: null = rating cleared
    if (c.smoke.at < c.at) c.at = c.smoke.at;
  }
  sortCravings();
  save();
  return c;
}

// Cravings that count for a day key, oldest first.
export const cravingsOn = key => state.cravings.filter(c => dayOf(c.at) === key);

// Every day key that has entries or a check-in, newest first.
export function daysWithData() {
  const keys = new Set(Object.keys(state.checkins));
  for (const c of state.cravings) keys.add(dayOf(c.at));
  return [...keys].sort().reverse();
}

// Totals for a list of cravings: cravings = red + yellow + green.
export function tally(list) {
  const out = { cravings: list.length, smoked: 0, red: 0, yellow: 0, green: 0 };
  for (const c of list) {
    if (!c.smoke) out.green++;
    else { out.smoked++; out[c.smoke.color === "red" ? "red" : "yellow"]++; }
  }
  return out;
}

// The reasons to offer as one-tap chips: the most used among the last 50 cigarettes with a reason,
// grouped ignoring case and spaces; ties → the more recent one. Shown as last written.
export function recentReasons(limit = 6) {
  const smokes = state.cravings.filter(c => c.smoke && c.smoke.reason && c.smoke.reason.trim())
    .map(c => c.smoke).sort((a, b) => b.at - a.at).slice(0, 50);
  const groups = new Map();
  smokes.forEach((s, i) => {
    const text = s.reason.trim().replace(/\s+/g, " "), k = text.toLowerCase();
    const g = groups.get(k);
    if (g) g.n++; else groups.set(k, { text, n: 1, first: i });
  });
  return [...groups.values()].sort((a, b) => b.n - a.n || a.first - b.first).slice(0, limit).map(g => g.text);
}
