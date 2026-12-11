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
