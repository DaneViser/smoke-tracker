// The daily check-in: the 8 ratings (1–10) and their direction, reading and saving one day's check-in.
// Pure data + save; no page access. The sheet is checkin.js.

import { RATINGS, save, state, str } from "./state.js";

// dir: +1 = higher is better, -1 = higher is worse, 0 = neither (how much I ate, how much cigarettes helped).
export const RATING_DIR = { energy: 1, stress: -1, helped: 0, productivity: 1, guilt: -1, food: 0, stomach: -1, happiness: 1 };

// "good" / "bad" / "" for a value, used to colour the number (never the only clue: the number is shown too).
export function ratingTone(r, v) {
  const d = RATING_DIR[r];
  if (!d || v == null) return "";
  const good = d > 0 ? v : 11 - v;
  return good >= 7 ? "good" : good <= 4 ? "bad" : "";
}

export const getCheckin = key => state.checkins[key] || null;
export const ratedCount = c => (c ? RATINGS.filter(r => c[r] != null).length : 0);

// Save one day's check-in. values: { energy: 6, … } (missing / null = skipped). Nothing rated and no note →
// the day's check-in is removed. Unknown fields already stored for that day are kept.
export function saveCheckin(key, values, note, now = Date.now()) {
  const out = Object.assign({}, state.checkins[key] || {});
  for (const r of RATINGS) {
    const v = values[r];
    if (Number.isInteger(v) && v >= 1 && v <= 10) out[r] = v; else delete out[r];
  }
  out.note = str(note, 1000).trim();
  out.at = now;
  if (!ratedCount(out) && !out.note) delete state.checkins[key];
  else state.checkins[key] = out;
  save();
  return state.checkins[key] || null;
}
