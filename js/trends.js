// 8-week trends on the Week tab: cigarettes per day and the resisted share, one line chart each (one series
// per chart, so no legend; tap a point for its week). Maths: stats.js trend().

import { $ } from "./dom.js";
import { t } from "./state.js";
import { dateOfKey, locale } from "./dates.js";
import { todayKey } from "./events.js";
import { trend } from "./stats.js";
import { attachTips, lineChart } from "./charts.js";

export function renderTrends() {
  const tr = trend(todayKey(), 8);
  const logged = tr.filter(w => w.cravings > 0).length;
  $("trendCard").hidden = logged < 2; // a line needs at least two weeks
  if (logged < 2) return;
  const w = $("trendPer").clientWidth > 100 ? $("trendPer").clientWidth : 311;
  const short = new Intl.DateTimeFormat(locale(), { day: "numeric", month: "numeric" });
  const long = new Intl.DateTimeFormat(locale(), { day: "numeric", month: "short" });
  const num = n => new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 }).format(n);
  const pct = r => new Intl.NumberFormat(locale(), { style: "percent", maximumFractionDigits: 0 }).format(r);
  const label = (x, i) => (i % 2 === 1 || i === tr.length - 1 ? "" : short.format(dateOfKey(x.mon)).replace(/\.$/, ""));
  const weekOf = x => t("weekOf", { d: long.format(dateOfKey(x.mon)) });
  $("trendPer").querySelector(".plot").innerHTML = lineChart(tr.map((x, i) => ({
    label: label(x, i), v: x.perDay, tip: weekOf(x) + ": " + (x.perDay == null ? t("tipNothing") : t("perDayTip", { v: num(x.perDay) }))
  })), { width: w, height: 150, fmt: v => num(v) });
  $("trendResist").querySelector(".plot").innerHTML = lineChart(tr.map((x, i) => ({
    label: label(x, i), v: x.resist, tip: weekOf(x) + ": " + (x.resist == null ? t("tipNothing") : t("resistTip", { v: pct(x.resist) }))
  })), { width: w, height: 150, top: 1, step: 0.5, fmt: pct });
}

// Runs once at startup (called from main.js).
export function init() {
  attachTips($("trendPer"));
  attachTips($("trendResist"));
}
