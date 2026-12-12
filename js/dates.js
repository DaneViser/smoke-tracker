// Day keys ("YYYY-MM-DD", the day an entry counts for) and date/time formatting in the current language.

import { lang } from "./state.js";

const pad = n => String(n).padStart(2, "0");
export const ymd = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());

// The day a moment counts for. Before `startHour` (e.g. 4 = 04:00) it still counts for the day before,
// so a late night stays one day. Uses the phone's clock time, so summer/winter time changes are safe.
export function dayKey(ms, startHour) {
  const d = new Date(ms);
  if (d.getHours() < (startHour || 0)) d.setDate(d.getDate() - 1);
  return ymd(d);
}

export const locale = () => lang === "sr" ? "sr-Latn-RS" : "en-GB";
// "Friday, 11 December" / "petak, 11. decembar"
export const fmtDayLong = d => new Intl.DateTimeFormat(locale(), { weekday: "long", day: "numeric", month: "long" }).format(d);
// "14:32" (24-hour clock in both languages)
export const fmtTime = ms => new Intl.DateTimeFormat(locale(), { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(ms));
// Noon of a day key, for showing that day's date (noon is safe from summer/winter time changes).
export const dateOfKey = key => { const [y, m, d] = key.split("-").map(Number); return new Date(y, m - 1, d, 12); };

// "14:32" for an <input type="time"> (always 24-hour HH:MM, whatever the language).
export const inputTime = ms => { const d = new Date(ms); return pad(d.getHours()) + ":" + pad(d.getMinutes()); };
// "HH:MM" → [h, m], or null if it isn't a valid time.
export function parseTime(s) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || "").trim());
  if (!m || +m[1] > 23 || +m[2] > 59) return null;
  return [+m[1], +m[2]];
}
// The moment with clock time h:m that belongs to day `key`: before `startHour` that is the next calendar
// date (a 01:30 on "Friday" is Saturday 01:30 when the day starts at 04:00).
export function timeOnDay(key, h, m, startHour) {
  const d = dateOfKey(key);
  if (h < (startHour || 0)) d.setDate(d.getDate() + 1);
  d.setHours(h, m, 0, 0);
  return d.getTime();
}
// The moment with clock time h:m closest to `ref` (the day before, the same day or the day after).
export function nearestTime(ref, h, m) {
  const out = [-1, 0, 1].map(k => { const d = new Date(ref); d.setDate(d.getDate() + k); d.setHours(h, m, 0, 0); return d.getTime(); });
  return out.reduce((a, b) => (Math.abs(b - ref) < Math.abs(a - ref) ? b : a));
}
// The day key n days before/after `key`.
export const shiftKey = (key, n) => { const d = dateOfKey(key); d.setDate(d.getDate() + n); return ymd(d); };
// "Fri 11 Dec" / "pet 11. dec"
export const fmtDayShort = d => new Intl.DateTimeFormat(locale(), { weekday: "short", day: "numeric", month: "short" }).format(d);
