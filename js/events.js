// Cravings (and, from M2, the cigarettes that follow them): add, remove, list by day.
// Each function changes `state` and saves; drawing is the caller's job.

import { save, state, uid } from "./state.js";
import { dayKey } from "./dates.js";

// The day key a moment counts for, using the "new day starts at" setting.
export const dayOf = ms => dayKey(ms, state.settings.dayStartsAt);
export const todayKey = (now = Date.now()) => dayOf(now);

// "I want one": a new craving, green until a cigarette is linked to it (M2).
export function addCraving(now = Date.now()) {
  const c = { id: uid(), at: now, smoke: null, auto: false };
  state.cravings.push(c);
  state.cravings.sort((a, b) => a.at - b.at);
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

// Cravings that count for a day key, oldest first.
export const cravingsOn = key => state.cravings.filter(c => dayOf(c.at) === key);
