// Statistics, pure maths (no page access; unit-tested in tools/check.js): weeks (Monday–Sunday), weekly
// totals, per day, per hour, top reasons, check-in averages, comparison with the week before; Spearman rank
// correlation and the high/low comparison for "links" (M7); 8-week trends (M8).

import { RATINGS, state } from "./state.js";
import { dateOfKey, shiftKey } from "./dates.js";
import { dayOf, tally } from "./events.js";

// ---------- weeks ----------
// The Monday (day key) of the week that day key belongs to.
export function mondayOf(key) { const dow = dateOfKey(key).getDay(); return shiftKey(key, -((dow + 6) % 7)); }
export const weekDays = mon => [0, 1, 2, 3, 4, 5, 6].map(i => shiftKey(mon, i));

const mean = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const emptyCount = () => ({ red: 0, yellow: 0, green: 0 });
const kind = c => (c.smoke ? c.smoke.color : "green");

// Everything for one week. upTo: days after it are "not yet" (the average per day only counts days so far).
export function weekStats(mon, upTo) {
  const days = weekDays(mon), inWeek = new Set(days);
  const list = state.cravings.filter(c => inWeek.has(dayOf(c.at)));
  const tot = tally(list);
  const perDay = days.map(key => Object.assign({ key, future: key > upTo }, emptyCount()));
  const hours = Array.from({ length: 24 }, emptyCount);
  for (const c of list) {
    perDay[days.indexOf(dayOf(c.at))][kind(c)]++;
    hours[new Date(c.at).getHours()][kind(c)]++;
  }
  const daysSoFar = days.filter(k => k <= upTo).length;
  // longest time between two cigarettes this week
  const smokes = list.filter(c => c.smoke).map(c => c.smoke.at).sort((a, b) => a - b);
  let longestGap = null;
  for (let i = 1; i < smokes.length; i++) longestGap = Math.max(longestGap || 0, smokes[i] - smokes[i - 1]);
  // check-in averages
  const ratings = {};
  for (const r of RATINGS) {
    const vals = days.map(k => state.checkins[k] && state.checkins[k][r]).filter(v => v != null);
    ratings[r] = { avg: mean(vals), n: vals.length };
  }
  // how good the cigarettes were (rated ones only): all, red, yellow
  const rated = list.filter(c => c.smoke && c.smoke.enjoy);
  const enjoyOf = l => ({ avg: mean(l.map(c => c.smoke.enjoy)), n: l.length });
  const enjoy = Object.assign(enjoyOf(rated), { red: enjoyOf(rated.filter(c => c.smoke.color === "red")), yellow: enjoyOf(rated.filter(c => c.smoke.color === "yellow")) });
  return Object.assign(tot, {
    mon, days, perDay, hours, ratings, longestGap, enjoy,
    resistRate: tot.cravings ? tot.green / tot.cravings : null,
    perDayAvg: daysSoFar ? tot.smoked / daysSoFar : null,
    reasons: topReasons(list),
    checkinDays: days.filter(k => state.checkins[k]).length,
    hasData: list.length > 0 || days.some(k => state.checkins[k])
  });
}

// Most common reasons (grouped ignoring case and spaces) with their red / yellow split.
export function topReasons(list, limit = 6) {
  const g = new Map();
  for (const c of list) {
    if (!c.smoke || !c.smoke.reason || !c.smoke.reason.trim()) continue;
    const text = c.smoke.reason.trim().replace(/\s+/g, " "), k = text.toLowerCase();
    const e = g.get(k) || { text, n: 0, red: 0, yellow: 0, last: 0 };
    e.n++; e[c.smoke.color === "red" ? "red" : "yellow"]++;
    if (c.smoke.at >= e.last) { e.last = c.smoke.at; e.text = text; }
    g.set(k, e);
  }
  return [...g.values()].sort((a, b) => b.n - a.n || b.last - a.last).slice(0, limit);
}

// Change from last week: number (this − last), or null when it can't be compared.
export const delta = (cur, prev) => (cur == null || prev == null ? null : cur - prev);

// ---------- links between ratings and smoking (M7) ----------
// Ranks with ties sharing their average rank (1-based).
export function ranks(a) {
  const idx = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]), r = new Array(a.length);
  for (let i = 0; i < idx.length;) {
    let j = i; while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
    const avg = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) r[idx[k][1]] = avg;
    i = j + 1;
  }
  return r;
}
function pearson(x, y) {
  const mx = mean(x), my = mean(y);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < x.length; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
}
// Spearman rank correlation (−1…1), or null when there are < 3 pairs or one side never changes.
export const spearman = (x, y) => (x.length < 3 ? null : pearson(ranks(x), ranks(y)));
// none / weak / moderate / strong (by |rho|)
export const strength = rho => (rho == null ? null : Math.abs(rho) < 0.2 ? "none" : Math.abs(rho) < 0.4 ? "weak" : Math.abs(rho) < 0.6 ? "moderate" : "strong");

export const MIN_DAYS = 7;

// Days (within the window) that have a check-in, with that day's numbers. window: number of days back 
// upTo (inclusive), or 0 = all.
export function linkDays(upTo, windowDays) {
  const from = windowDays ? shiftKey(upTo, -(windowDays - 1)) : "";
  const byDay = new Map();
  for (const c of state.cravings) {
    const k = dayOf(c.at); if (k < from || k > upTo) continue;
    const e = byDay.get(k) || { cravings: 0, smoked: 0, green: 0 };
    e.cravings++; if (c.smoke) e.smoked++; else e.green++;
    byDay.set(k, e);
  }
  return Object.keys(state.checkins).filter(k => k >= from && k <= upTo).sort().map(k => {
    const e = byDay.get(k) || { cravings: 0, smoked: 0, green: 0 };
    return Object.assign({ key: k, checkin: state.checkins[k], resist: e.cravings ? e.green / e.cravings : null }, e);
  });
}

// For one rating: rho with cigarettes per day, the high (7–10) vs low (1–4) day averages, and the points.
export function ratingLink(days, r) {
  const pts = days.filter(d => d.checkin[r] != null).map(d => ({ x: d.checkin[r], y: d.smoked, key: d.key }));
  const hi = pts.filter(p => p.x >= 7), lo = pts.filter(p => p.x <= 4);
  const rho = pts.length >= MIN_DAYS ? spearman(pts.map(p => p.x), pts.map(p => p.y)) : null;
  return {
    r, n: pts.length, pts, rho, strength: strength(rho),
    hi: hi.length ? { avg: mean(hi.map(p => p.y)), n: hi.length } : null,
    lo: lo.length ? { avg: mean(lo.map(p => p.y)), n: lo.length } : null
  };
}

// "How much cigarettes helped" against stress and happiness on the same days.
export function helpedLink(days, other) {
  const pts = days.filter(d => d.checkin.helped != null && d.checkin[other] != null).map(d => [d.checkin.helped, d.checkin[other]]);
  const rho = pts.length >= MIN_DAYS ? spearman(pts.map(p => p[0]), pts.map(p => p[1])) : null;
  return { other, n: pts.length, rho, strength: strength(rho) };
}

// ---------- trends (M8) ----------
// The last `weeks` weeks ending with the week of upTo: cigarettes per day and resist rate.
export function trend(upTo, weeks = 8) {
  const out = [];
  let mon = shiftKey(mondayOf(upTo), -7 * (weeks - 1));
  for (let i = 0; i < weeks; i++, mon = shiftKey(mon, 7)) {
    const w = weekStats(mon, upTo);
    out.push({ mon, perDay: w.cravings ? w.perDayAvg : null, resist: w.resistRate, cravings: w.cravings });
  }
  return out;
}
