// Backups, pure part (no page access, unit-tested in tools/check.js): read a backup file, describe it,
// merge two data sets, CSV for spreadsheets, and when to remind about a backup.
// Buttons, files and the restore sheet: files.js.

import { RATINGS, isObj, normalizeState } from "./state.js";
import { dayKey, inputTime } from "./dates.js";

export const DAY = 864e5;

// Text of a chosen file → clean data, or null if it isn't a Smoke Tracker backup.
export function parseBackup(text) {
  let raw;
  try { raw = JSON.parse(text); } catch (e) { return null; }
  if (!isObj(raw) || (!Array.isArray(raw.cravings) && !isObj(raw.checkins))) return null;
  return normalizeState(raw);
}

// What a data set contains: counts and the first / last day (day keys), for "214 cravings, 61 check-ins, …".
export function summarize(s) {
  const start = s.settings ? s.settings.dayStartsAt : 4;
  const keys = s.cravings.map(c => dayKey(c.at, start)).concat(Object.keys(s.checkins)).sort();
  return { cravings: s.cravings.length, checkins: Object.keys(s.checkins).length, first: keys[0] || null, last: keys[keys.length - 1] || null };
}

// When an entry last changed: its own time, its cigarette's, or `edited` (set when edited in the app).
const changedAt = c => Math.max(c.edited || 0, c.at, c.smoke ? c.smoke.at : 0);

// Merge a backup into the current data: everything from both is kept; the same entry (same id) or the same
// day's check-in in both → the newer one wins. Settings and backup dates stay as they are on this phone.
export function mergeStates(cur, inc) {
  const byId = new Map(cur.cravings.map(c => [c.id, c]));
  for (const c of inc.cravings) {
    const have = byId.get(c.id);
    if (!have || changedAt(c) > changedAt(have)) byId.set(c.id, c);
  }
  const checkins = Object.assign({}, cur.checkins);
  for (const [k, c] of Object.entries(inc.checkins)) {
    const have = checkins[k];
    if (!have || (c.at || 0) > (have.at || 0)) checkins[k] = c;
  }
  return normalizeState(Object.assign({}, cur, { cravings: [...byId.values()], checkins }));
}

// ---------- CSV (opens in Excel / Google Sheets / Numbers) ----------
// A field that starts with = + - @ would run as a formula in a spreadsheet: prefix it with ' so it stays text.
export function csvField(v) {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\x09\r]/.test(s)) s = "'" + s;
  return /[",\n\r;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
const csv = rows => "\ufeff" + rows.map(r => r.map(csvField).join(",")).join("\r\n") + "\r\n"; // BOM: Excel reads č, ž, š

export function cravingsCsv(s) {
  const start = s.settings.dayStartsAt;
  return csv([["day", "craving_time", "outcome", "smoked_time", "reason", "without_craving_tap", "how_good"]].concat(
    s.cravings.map(c => [dayKey(c.at, start), inputTime(c.at), c.smoke ? c.smoke.color : "resisted", c.smoke ? inputTime(c.smoke.at) : "", c.smoke ? c.smoke.reason : "", c.auto ? "yes" : "no", c.smoke && c.smoke.enjoy ? c.smoke.enjoy : ""])));
}

export function checkinsCsv(s) {
  return csv([["day"].concat(RATINGS, ["note"])].concat(
    Object.keys(s.checkins).sort().map(k => [k].concat(RATINGS.map(r => s.checkins[k][r] ?? ""), [s.checkins[k].note || ""]))));
}

// ---------- reminder ----------
// Show when there is data newer than the last backup and the last backup (or, if never, the first entry)
// is at least 7 days old. "Later" sets backupSnooze (3 days).
export function needsBackupReminder(s, now = Date.now()) {
  if (s.backupSnooze && s.backupSnooze > now) return false;
  const times = s.cravings.map(changedAt).concat(Object.values(s.checkins).map(c => c.at || 0)).filter(Boolean);
  if (!times.length) return false;
  const newest = Math.max(...times), first = Math.min(...times), last = s.lastBackup || 0;
  return newest > last && now - (last || first) >= 7 * DAY;
}
