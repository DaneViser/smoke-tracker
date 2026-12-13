// Week tab: week navigator, summary tiles vs last week, per-day stacked bars (+ table view), time of day,
// top reasons, check-in averages. The maths is in stats.js, the drawing helpers in charts.js.

import { $ } from "./dom.js";
import { RATINGS, esc, state, t, tn } from "./state.js";
import { icon } from "./icons.js";
import { dateOfKey, locale, shiftKey } from "./dates.js";
import { todayKey } from "./events.js";
import { delta, mondayOf, weekStats } from "./stats.js";
import { attachTips, stackedColumns } from "./charts.js";
import { KINDS } from "./dots.js";
import { renderLinks } from "./links.js";
import { renderTrends } from "./trends.js";

let viewMon = ""; // Monday of the week on screen ("" = this week)
let showTable = false;

const num = (n, d = 1) => new Intl.NumberFormat(locale(), { maximumFractionDigits: d }).format(n);
const pct = r => new Intl.NumberFormat(locale(), { style: "percent", maximumFractionDigits: 0 }).format(r);
export function fmtDuration(ms) {
  const mins = Math.round(ms / 60000), h = Math.floor(mins / 60), m = mins % 60;
  return h >= 48 ? t("durDH", { d: Math.floor(h / 24), h: h % 24 }) : t("durHM", { h, m });
}
const dayShort = key => new Intl.DateTimeFormat(locale(), { weekday: "short" }).format(dateOfKey(key)).replace(".", "");
const dayDate = key => new Intl.DateTimeFormat(locale(), { weekday: "short", day: "numeric", month: "short" }).format(dateOfKey(key));
function rangeText(mon) {
  const f = new Intl.DateTimeFormat(locale(), { day: "numeric", month: "short" });
  return f.format(dateOfKey(mon)) + " – " + f.format(dateOfKey(shiftKey(mon, 6)));
}

// "1 red, 2 yellow, 1 resisted" (zeros left out)
export function splitParts(p) {
  const a = [p.red && tn("redN", p.red, { n: p.red }), p.yellow && tn("yellowN", p.yellow, { n: p.yellow }), p.green && tn("resistedN", p.green, { n: p.green })].filter(Boolean);
  return a.length ? a.join(", ") : t("tipNothing");
}

// The width available for a chart (the tab may be hidden: then a phone-size guess).
const chartWidth = () => { const w = $("wkDays").clientWidth; return w > 100 ? w : 311; };

// A summary tile. better: +1 = higher is better, −1 = lower is better, 0 = neither. d: change vs last week.
function tile(label, value, d, better, fmtD, kind) {
  let ch = "";
  if (d != null) {
    if (Math.abs(d) < 1e-9) ch = '<small class="ch">' + esc(t("sameAsLast")) + "</small>";
    else {
      const tone = better ? ((d > 0) === (better > 0) ? "good" : "bad") : "";
      ch = '<small class="ch ' + tone + '">' + icon(d > 0 ? "arrow-up" : "arrow-down", "i") + " " + esc(t("vsLast", { d: fmtD(Math.abs(d)) })) + "</small>";
    }
  }
  const mark = kind ? '<span class="d mini ' + kind + '">' + icon(KINDS[kind].ic) + "</span>" : "";
  return '<div class="tile"><span class="tl">' + mark + esc(label) + "</span><b>" + esc(value) + "</b>" + ch + "</div>";
}

// One positive sentence when there is something to be glad about (the app never scolds).
function encouragement(w, p) {
  if (!p.cravings) return "";
  const dg = w.green - p.green, ds = p.smoked - w.smoked;
  if (dg > 0) return t("moreResisted", { x: tn("resistedN", w.green, { n: w.green }), d: dg });
  if (ds > 0 && w.mon < mondayOf(todayKey())) return tn("fewerSmokes", ds, { d: ds });
  return "";
}

export function renderWeek() {
  const today = todayKey(), thisMon = mondayOf(today), mon = viewMon || thisMon;
  const w = weekStats(mon, today), p = weekStats(shiftKey(mon, -7), today);
  const anyData = state.cravings.length > 0 || Object.keys(state.checkins).length > 0;
  $("weekEmpty").hidden = anyData;
  $("wkWrap").hidden = !anyData;
  $("wkTitle").textContent = rangeText(mon);
  const daysSoFar = w.perDay.filter(d => !d.future).length;
  $("wkSub").textContent = mon === thisMon ? t("thisWeek") + " · " + t("soFar", { n: daysSoFar }) : mon === shiftKey(thisMon, -7) ? t("lastWeek") : "";
  $("wkNext").disabled = mon >= thisMon;
  $("wkToday").hidden = mon === thisMon;
  $("wkNothing").hidden = w.hasData;
  $("wkBody").hidden = !w.hasData;
  renderTrends(); // like links: not tied to the week on screen
  renderLinks(); // not tied to the week on screen: it looks back over 4 / 8 weeks or everything
  if (!w.hasData) return;

  const n0 = n => num(n, 0);
  $("wkTiles").innerHTML = [
    tile(t("tCravings"), n0(w.cravings), delta(w.cravings, p.cravings), 0, n0),
    tile(t("tSmoked"), n0(w.smoked), delta(w.smoked, p.smoked), -1, n0),
    tile(t("tRed"), n0(w.red), delta(w.red, p.red), -1, n0, "red"),
    tile(t("tYellow"), n0(w.yellow), delta(w.yellow, p.yellow), -1, n0, "yellow"),
    tile(t("tResisted"), n0(w.green), delta(w.green, p.green), 1, n0, "green"),
    tile(t("tResistRate"), w.resistRate == null ? "–" : pct(w.resistRate), delta(w.resistRate, p.cravings ? p.resistRate : null) == null ? null : Math.round(100 * w.resistRate) - Math.round(100 * p.resistRate), 1, d => t("pts", { n: n0(d) })),
    tile(t("tPerDay"), w.perDayAvg == null ? "–" : num(w.perDayAvg), p.cravings ? delta(w.perDayAvg, p.perDayAvg) : null, -1, d => num(d)),
    tile(t("tGap"), w.longestGap == null ? "–" : fmtDuration(w.longestGap), null, 1)
  ].join("");
  const enc = encouragement(w, p);
  $("wkEncourage").hidden = !enc;
  $("wkEncourage").innerHTML = enc ? icon("sparkles", "i") + " " + esc(enc) : "";

  // per day: red at the bottom (smoked reads straight off the baseline), then yellow, then resisted
  $("wkLegend").innerHTML = ["red", "yellow", "green"].map(k => '<span><span class="d ' + k + '">' + icon(KINDS[k].ic) + "</span>" + esc(KINDS[k].legend()) + "</span>").join("");
  $("wkDays").querySelector(".plot").innerHTML = stackedColumns(w.perDay.map(d => ({
    label: dayShort(d.key), parts: d, faded: d.future,
    tip: dayDate(d.key) + ": " + splitParts(d)
  })), { width: chartWidth(), height: 170, showTotals: true, maxBar: 26 });
  $("wkTableBtn").textContent = t(showTable ? "hideTable" : "showTable");
  $("wkTable").hidden = !showTable;
  $("wkTable").innerHTML = showTable ? '<table class="tbl"><thead><tr><th>' + esc(t("colDay")) + "</th><th>" + esc(t("tRed")) + "</th><th>" + esc(t("tYellow")) + "</th><th>" + esc(t("tResisted")) + "</th><th>" + esc(t("colTotal")) + "</th></tr></thead><tbody>" +
    w.perDay.map(d => "<tr><td>" + esc(dayDate(d.key)) + "</td><td>" + d.red + "</td><td>" + d.yellow + "</td><td>" + d.green + "</td><td>" + (d.red + d.yellow + d.green) + "</td></tr>").join("") + "</tbody></table>" : "";

  // time of day
  $("wkHours").querySelector(".plot").innerHTML = stackedColumns(w.hours.map((h, i) => ({
    label: String(i), parts: h, tip: String(i).padStart(2, "0") + ":00–" + String((i + 1) % 24).padStart(2, "0") + ":00: " + splitParts(h)
  })), { width: chartWidth(), height: 140, labelEvery: 6, maxBar: 10 });

  // top reasons: one row each, bar split red / yellow
  const maxN = Math.max(1, ...w.reasons.map(r => r.n));
  $("wkReasons").querySelector(".plot").innerHTML = w.reasons.length ? w.reasons.map(r =>
    '<div class="r-row" data-tip="' + esc(r.text + ": " + splitParts(r)) + '">' +
      '<div class="r-top"><span class="r-name">' + esc(r.text) + "</span><b>" + r.n + "</b></div>" +
      '<div class="r-bar" style="width:' + Math.max(4, (r.n / maxN) * 100) + '%">' +
        (r.red ? '<span class="f-red" style="flex:' + r.red + '"></span>' : "") + (r.yellow ? '<span class="f-yellow" style="flex:' + r.yellow + '"></span>' : "") +
      "</div></div>").join("") : '<p class="note">' + esc(t("noReasons")) + "</p>";

  // how good the cigarettes were (only rated ones), with last week's as a thin line
  const e = w.enjoy, smokedN = w.smoked;
  $("wkEnjoyNote").textContent = e.n ? tn("enjoyRated", smokedN, { n: e.n, m: smokedN }) + (p.enjoy.n ? " " + t("enjoyLine") : "") : t(smokedN ? "enjoyNone" : "enjoyNoSmokes");
  $("wkEnjoy").hidden = !e.n;
  $("wkEnjoy").querySelector(".plot").innerHTML = e.n ? [["all", e, p.enjoy], ["red", e.red, p.enjoy.red], ["yellow", e.yellow, p.enjoy.yellow]].map(([k, cur, prev]) => {
    const a = cur.avg, b = prev.avg, name = k === "all" ? t("enjoyAll") : KINDS[k].legend();
    const tipTxt = name + ": " + (a == null ? "–" : num(a)) + " (" + tn("smokedN", cur.n, { n: cur.n }) + ")" + (b == null ? "" : " · " + t("lastWeek").toLowerCase() + " " + num(b));
    return '<div class="g-row" data-tip="' + esc(tipTxt) + '"><span class="g-name">' + (k === "all" ? "" : '<span class="d ' + k + '">' + icon(KINDS[k].ic) + "</span> ") + esc(name) + '</span><div class="g-track">' +
      (a == null ? "" : '<span class="g-bar" style="width:' + a * 10 + '%"></span>') +
      (b == null ? "" : '<span class="g-tick" style="left:' + b * 10 + '%"></span>') +
      "</div><b>" + (a == null ? "–" : num(a)) + "</b></div>";
  }).join("") : "";

  // check-in averages, with last week's as a thin line
  $("wkRatingsNote").textContent = w.checkinDays ? t("ratingsNote", { n: w.checkinDays }) : t("noRatings");
  $("wkRatings").querySelector(".plot").innerHTML = w.checkinDays ? RATINGS.map(r => {
    const a = w.ratings[r].avg, b = p.ratings[r].avg;
    const tipTxt = t("r_" + r) + ": " + (a == null ? "–" : num(a)) + (b == null ? "" : " (" + t("lastWeek").toLowerCase() + " " + num(b) + ")");
    return '<div class="g-row" data-tip="' + esc(tipTxt) + '"><span class="g-name">' + esc(t("r_" + r)) + '</span><div class="g-track">' +
      (a == null ? "" : '<span class="g-bar" style="width:' + a * 10 + '%"></span>') +
      (b == null ? "" : '<span class="g-tick" style="left:' + b * 10 + '%"></span>') +
      "</div><b>" + (a == null ? "–" : num(a)) + "</b></div>";
  }).join("") : "";
  $("wkRatingsBox").hidden = !w.checkinDays;
}

// Runs once at startup (called from main.js).
export function init() {
  const go = mon => { const thisMon = mondayOf(todayKey()); viewMon = !mon || mon >= thisMon ? "" : mon; renderWeek(); };
  $("wkPrev").addEventListener("click", () => go(shiftKey(viewMon || mondayOf(todayKey()), -7)));
  $("wkNext").addEventListener("click", () => go(shiftKey(viewMon || mondayOf(todayKey()), 7)));
  $("wkToday").addEventListener("click", () => go(""));
  $("wkTableBtn").addEventListener("click", () => { showTable = !showTable; renderWeek(); });
  ["wkDays", "wkHours", "wkReasons", "wkEnjoy", "wkRatings"].forEach(id => attachTips($(id)));
  // charts are drawn at the real width once the tab is visible, and again when the screen turns
  document.querySelector('#tabbar [data-tab="week"]').addEventListener("click", renderWeek);
  let rt; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(renderWeek, 150); });
}
