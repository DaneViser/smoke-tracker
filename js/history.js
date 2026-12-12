// History tab: every day with entries or a check-in, newest first (30 at a time), and the day sheet:
// that day's dots (tap → edit, entry.js), its check-in, and "add a missed entry" with a time.
// "Open another day" picks any past date, also one with nothing logged yet.

import { $ } from "./dom.js";
import { lastSaveOk, state, t, tn } from "./state.js";
import { dateOfKey, fmtDayShort, fmtTime, inputTime, parseTime, timeOnDay } from "./dates.js";
import { addCraving, addSmoke, cravingsOn, daysWithData, removeCraving, tally, todayKey, undoSmoke } from "./events.js";
import { dotsHtml, legendHtml, miniDotsHtml } from "./dots.js";
import { getCheckin, ratedCount } from "./ratings.js";
import { ciGridHtml, dayTitle, openCheckin } from "./checkin.js";
import { splitText } from "./today.js";
import { openEntry } from "./entry.js";
import { closeSheet, openSheet, render, toast } from "./render.js";

const PAGE = 30;
let shown = PAGE, dayKeyOpen = "", addOutcome = "green";

export function renderHistory() {
  const days = daysWithData(), now = Date.now();
  $("historyEmpty").hidden = days.length > 0;
  $("hDate").max = todayKey();
  const box = $("historyList");
  box.textContent = "";
  for (const key of days.slice(0, shown)) {
    const list = cravingsOn(key), s = tally(list), c = getCheckin(key);
    const b = document.createElement("button");
    b.type = "button"; b.className = "h-day card"; b.dataset.key = key;
    const top = document.createElement("div"); top.className = "h-top";
    const name = document.createElement("b"); name.textContent = fmtDayShort(dateOfKey(key));
    const sum = document.createElement("span"); sum.className = "h-sum";
    sum.textContent = list.length ? tn("cravingsN", list.length, { n: list.length }) + " · " + tn("smokedN", s.smoked, { n: s.smoked }) : t("noEntries");
    top.append(name, sum);
    b.appendChild(top);
    if (list.length) { const d = document.createElement("div"); d.className = "h-dots"; d.innerHTML = miniDotsHtml(list, now); b.appendChild(d); }
    if (c) { const p = document.createElement("p"); p.className = "h-ci"; p.textContent = t("ciRated", { n: ratedCount(c) }); b.appendChild(p); }
    box.appendChild(b);
  }
  $("hMore").hidden = days.length <= shown;
  if ($("daySheet").classList.contains("show")) renderDay();
}

function renderAddForm() {
  [...$("addOutcome").children].forEach(b => {
    const on = b.dataset.outcome === addOutcome;
    b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on));
  });
  $("addReasonField").hidden = addOutcome === "green";
}

function renderDay() {
  const key = dayKeyOpen, list = cravingsOn(key), c = getCheckin(key), now = Date.now();
  $("dayTitle").textContent = dayTitle(key);
  $("daySplit").textContent = list.length ? tn("cravingsN", list.length, { n: list.length }) + " · " + splitText(tally(list)) : t("noEntries");
  $("dayDots").innerHTML = dotsHtml(list, now);
  $("dayLegend").innerHTML = legendHtml(list, now);
  $("dayLegend").hidden = !list.length;
  $("dayCiGrid").hidden = !c;
  $("dayCiGrid").innerHTML = c ? ciGridHtml(c) : "";
  $("dayCiNote").hidden = !(c && c.note);
  $("dayCiNote").textContent = c && c.note ? c.note : "";
  $("dayCiText").textContent = t(c ? "edit" : "rateThisDay");
}

export function openDay(key) {
  dayKeyOpen = key;
  addOutcome = "green";
  // default time: now for today, 12:00 for a past day
  $("addTime").value = key === todayKey() ? inputTime(Date.now()) : "12:00";
  $("addReason").value = "";
  renderAddForm();
  renderDay();
  openSheet("daySheet");
}

function addEntry() {
  const p = parseTime($("addTime").value);
  if (!p) { $("addTime").focus(); return; }
  const at = timeOnDay(dayKeyOpen, p[0], p[1], state.settings.dayStartsAt);
  if (at > Date.now() + 60 * 1000) { toast(t("timeFuture"), "alert-triangle"); return; }
  if (addOutcome === "green") {
    const c = addCraving(at);
    render();
    if (lastSaveOk) toast(t("entryAdded", { time: fmtTime(at) }), "check", () => { removeCraving(c.id); render(); toast(t("undone")); });
  } else {
    const r = addSmoke({ at, color: addOutcome, reason: $("addReason").value });
    render();
    const msg = r.linked ? t("smokeLinked", { time: fmtTime(r.craving.at) }) : t("entryAdded", { time: fmtTime(at) });
    if (lastSaveOk) toast(msg, "check", () => { undoSmoke(r); render(); toast(t("undone")); });
  }
  $("addReason").value = "";
}

// Runs once at startup (called from main.js).
export function init() {
  $("historyList").addEventListener("click", e => { const b = e.target.closest(".h-day"); if (b) openDay(b.dataset.key); });
  $("hMore").addEventListener("click", () => { shown += PAGE; renderHistory(); });
  $("hOpen").addEventListener("click", () => {
    const v = $("hDate").value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) { $("hDate").focus(); return; }
    openDay(v > todayKey() ? todayKey() : v);
  });
  $("dayClose").addEventListener("click", () => closeSheet("daySheet"));
  $("dayDots").addEventListener("click", e => { const b = e.target.closest(".dot"); if (b) openEntry(b.dataset.id); });
  $("dayCiBtn").addEventListener("click", () => openCheckin(dayKeyOpen));
  $("addOutcome").addEventListener("click", e => {
    const b = e.target.closest("[data-outcome]"); if (!b) return;
    addOutcome = b.dataset.outcome; renderAddForm();
  });
  $("addReason").addEventListener("keydown", e => { if (e.key === "Enter") e.target.blur(); });
  $("addBtn").addEventListener("click", addEntry);
  $("hDate").value = todayKey();
}
