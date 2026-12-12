// "How your day relates to smoking" (Week tab): for each check-in rating, cigarettes on high (7–10) vs low
// (1–4) days in plain words, then a strength label from the Spearman rank correlation, and a scatter plot on
// tap. Needs at least 7 days with a check-in. Plus: does "cigarettes helped" line up with stress / happiness?
// Maths: stats.js.

import { $ } from "./dom.js";
import { RATINGS, esc, t, tn } from "./state.js";
import { icon } from "./icons.js";
import { dateOfKey, fmtDayShort, locale } from "./dates.js";
import { todayKey } from "./events.js";
import { MIN_DAYS, helpedLink, linkDays, ratingLink } from "./stats.js";
import { attachTips, scatter } from "./charts.js";

let windowDays = 28, open = ""; // open = the rating whose scatter plot is shown
const num = n => new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 }).format(n);
const strengthText = s => t("str_" + s);

function rangeLine(range, g) {
  return g ? t("rangePart", { range, v: num(g.avg), d: tn("daysN", g.n, { n: g.n }) }) : t("rangeNone", { range });
}

function helpedLine(h) {
  if (h.n < MIN_DAYS) return t("helpedFew", { n: h.n });
  if (h.rho == null) return t("helpedFlat");
  if (h.strength === "none") return t(h.other === "stress" ? "helpedStressNone" : "helpedHappyNone") + " (" + tn("daysN", h.n, { n: h.n }) + ")";
  const key = (h.other === "stress" ? "helpedStress" : "helpedHappy") + (h.rho > 0 ? "Up" : "Down");
  return t(key, { s: strengthText(h.strength).toLowerCase() }) + " (" + tn("daysN", h.n, { n: h.n }) + ")";
}

export function renderLinks() {
  [...$("lkWindow").children].forEach(b => b.classList.toggle("on", +b.dataset.win === windowDays));
  const days = linkDays(todayKey(), windowDays);
  const enough = days.length >= MIN_DAYS;
  $("lkNeed").hidden = enough;
  $("lkNeed").textContent = t("needMore", { min: MIN_DAYS, n: days.length });
  $("lkBody").hidden = !enough;
  if (!enough) return;
  const w = $("lkBody").clientWidth > 100 ? $("lkBody").clientWidth : 300;
  $("lkRows").innerHTML = RATINGS.map(r => {
    const L = ratingLink(days, r), shown = open === r && L.n >= MIN_DAYS;
    // too few days, or the same rating (or the same number of cigarettes) every day → no correlation to show
    const head = L.rho == null ? '<span class="lk-str">' + esc(L.n < MIN_DAYS ? t("notEnough", { n: L.n, min: MIN_DAYS }) : t("str_flat")) + "</span>"
      : '<span class="lk-str s-' + L.strength + '">' + esc(strengthText(L.strength)) + "</span>";
    const dir = L.rho == null || L.strength === "none" ? "" : t(L.rho > 0 ? "dirMore" : "dirLess") + " · ";
    return '<div class="lk-row" data-r="' + r + '">' +
      '<button type="button" class="lk-head" data-open="' + r + '" aria-expanded="' + shown + '"' + (L.n < MIN_DAYS ? " disabled" : "") + ">" +
        '<span class="lk-name">' + esc(t("r_" + r)) + "</span>" + head + (L.n >= MIN_DAYS ? icon("chevron-right", "i lk-chev") : "") + "</button>" +
      '<p class="lk-sent">' + esc(rangeLine("7–10", L.hi)) + "<br>" + esc(rangeLine("1–4", L.lo)) + "</p>" +
      (L.rho == null ? "" : '<p class="lk-dir">' + esc(dir + t("rhoLine", { rho: num(L.rho), d: tn("daysN", L.n, { n: L.n }) })) + "</p>") +
      (shown ? '<div class="chart lk-plot"><div class="plot">' + scatter(L.pts.map(p => ({ x: p.x, y: p.y, tip: fmtDayShort(dateOfKey(p.key)) + ": " + t("r_" + r) + " " + p.x + " · " + tn("smokedN", p.y, { n: p.y }) })), { width: w, height: 190, xLabel: t("r_" + r) }) + "</div></div>" : "") +
    "</div>";
  }).join("");
  $("lkRows").querySelectorAll(".lk-plot").forEach(attachTips);
  $("lkHelped").innerHTML = ["stress", "happiness"].map(o => "<li>" + esc(helpedLine(helpedLink(days, o))) + "</li>").join("");
}

// Runs once at startup (called from main.js).
export function init() {
  $("lkWindow").addEventListener("click", e => {
    const b = e.target.closest("[data-win]"); if (!b) return;
    windowDays = +b.dataset.win; renderLinks();
  });
  $("lkRows").addEventListener("click", e => {
    const b = e.target.closest("[data-open]"); if (!b) return;
    open = open === b.dataset.open ? "" : b.dataset.open; renderLinks();
  });
}
