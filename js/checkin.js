// Daily check-in: the sheet (8 sliders, each "not set" until touched, note) for any day, and the card on
// Today (prompt, or the day's values). Saving and the ratings' directions: ratings.js.

import { $ } from "./dom.js";
import { RATINGS, esc, lastSaveOk, state, t } from "./state.js";
import { dateOfKey, fmtDayLong, shiftKey } from "./dates.js";
import { getCheckin, ratingTone, saveCheckin } from "./ratings.js";
import { cravingsOn, todayKey } from "./events.js";
import { closeSheet, openSheet, render, toast } from "./render.js";

let curKey = "", vals = {};

// "Today" / "Yesterday" / null
export const dayName = key => (key === todayKey() ? t("today") : key === shiftKey(todayKey(), -1) ? t("yesterday") : null);
export const dayTitle = key => { const n = dayName(key), d = fmtDayLong(dateOfKey(key)); return n ? n + ", " + d : d; };

function renderRow(r) {
  const row = document.querySelector('.ci-row[data-r="' + r + '"]'); if (!row) return;
  const v = vals[r], b = row.querySelector(".ci-val"), range = row.querySelector(".ci-range");
  row.classList.toggle("unset", v == null);
  if (v != null && +range.value !== v) range.value = String(v);
  b.textContent = v == null ? t("notSet") : String(v);
  b.className = "ci-val " + (v == null ? "unset" : ratingTone(r, v));
  b.setAttribute("aria-label", v == null ? t("notSet") : t("clearRating", { v }));
  b.disabled = v == null;
}

export function openCheckin(key = todayKey()) {
  curKey = key;
  const c = getCheckin(key) || {};
  vals = {};
  for (const r of RATINGS) if (c[r] != null) vals[r] = c[r];
  $("ciDate").textContent = dayTitle(key);
  $("ciNote").value = c.note || "";
  $("ciRows").innerHTML = RATINGS.map(r =>
    '<div class="ci-row" data-r="' + r + '">' +
      '<div class="ci-top"><span class="ci-label" id="ciL_' + r + '">' + esc(t("r_" + r)) + '</span><button type="button" class="ci-val" data-clear="' + r + '"></button></div>' +
      '<input type="range" class="ci-range" min="1" max="10" step="1" value="5" data-r="' + r + '" aria-labelledby="ciL_' + r + '">' +
      '<div class="ci-ends"><span>' + esc(t("lo_" + r)) + "</span><span>" + esc(t("hi_" + r)) + "</span></div>" +
    "</div>").join("");
  RATINGS.forEach(renderRow);
  openSheet("checkinSheet");
}

function saveIt() {
  const c = saveCheckin(curKey, vals, $("ciNote").value);
  closeSheet("checkinSheet");
  render();
  if (lastSaveOk) toast(t(c ? "checkinSaved" : "checkinRemoved"));
}

// The 8 values as a compact grid ("–" = skipped).
export const ciGridHtml = c => RATINGS.map(r => {
  const v = c[r];
  return '<div class="ci-cell"><b class="' + (v == null ? "unset" : ratingTone(r, v)) + '">' + (v == null ? "–" : v) + "</b><span>" + esc(t("s_" + r)) + "</span></div>";
}).join("");

// The card on Today: from 18:00, after midnight, or once something was logged today; and a link to rate
// yesterday if it had entries but no check-in.
export function renderCheckinCard() {
  const key = todayKey(), c = getCheckin(key), h = new Date().getHours();
  const yk = shiftKey(key, -1), missingYesterday = !getCheckin(yk) && cravingsOn(yk).length > 0;
  const show = !!c || cravingsOn(key).length > 0 || h >= 18 || h < state.settings.dayStartsAt || missingYesterday;
  $("ciCard").hidden = !show;
  $("ciYesterday").hidden = !missingYesterday;
  if (!show) return;
  $("ciCardTitle").textContent = t(c ? "checkinDone" : "checkinTitle");
  $("ciCardText").hidden = !!c;
  $("ciCardText").textContent = t("checkinHint");
  $("ciGrid").hidden = !c;
  $("ciGrid").innerHTML = c ? ciGridHtml(c) : "";
  $("ciOpenText").textContent = t(c ? "edit" : "rateToday");
  $("ciOpen").classList.toggle("primary", !c);
  $("ciYesterday").hidden = !missingYesterday;
  $("ciYesterday").textContent = t("rateYesterday");
}

// Runs once at startup (called from main.js).
export function init() {
  const pick = e => {
    const el = e.target.closest(".ci-range"); if (!el) return;
    vals[el.dataset.r] = +el.value; renderRow(el.dataset.r);
  };
  $("ciRows").addEventListener("input", pick);
  $("ciRows").addEventListener("change", pick);
  $("ciRows").addEventListener("pointerup", pick); // a tap right on the starting spot fires no "input"
  $("ciRows").addEventListener("click", e => {
    const b = e.target.closest("[data-clear]"); if (!b) return;
    delete vals[b.dataset.clear]; renderRow(b.dataset.clear);
  });
  $("ciSave").addEventListener("click", saveIt);
  $("ciClose").addEventListener("click", () => closeSheet("checkinSheet"));
  $("ciOpen").addEventListener("click", () => openCheckin());
  $("ciYesterday").addEventListener("click", () => openCheckin(shiftKey(todayKey(), -1)));
}
