// Edit one entry (tap a dot): outcome (resisted / yellow / red), craving time, cigarette time, reason, how good,
// or delete it (with Undo). An entry logged with "I smoked" alone (auto) has one time for both.

import { $ } from "./dom.js";
import { lastSaveOk, state, t } from "./state.js";
import { fmtTime, inputTime, nearestTime, parseTime, timeOnDay } from "./dates.js";
import { dayOf, findCraving, removeCraving, restoreCraving, updateCraving } from "./events.js";
import { closeSheet, openSheet, render, toast } from "./render.js";
import { enjoyRow } from "./enjoy.js";

const SOON = 60 * 1000;
let curId = null, outcome = "green", enjoy = null;

const single = c => c.auto && outcome !== "green"; // one time field for craving + cigarette

function layout() {
  const c = findCraving(curId); if (!c) return;
  const smoked = outcome !== "green";
  [...$("entryOutcome").children].forEach(b => {
    const on = b.dataset.outcome === outcome;
    b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on));
  });
  $("entryAtLabel").textContent = t(single(c) ? "timeLabel" : "cravingTime");
  $("entrySmokeAtField").hidden = !smoked || single(c);
  $("entryReasonField").hidden = !smoked;
  $("entryEnjoy").hidden = !smoked;
  $("entryAuto").hidden = !c.auto;
}

export function openEntry(id) {
  const c = findCraving(id); if (!c) return;
  curId = c.id;
  outcome = c.smoke ? c.smoke.color : "green";
  $("entryTitle").textContent = t("entryTitle", { time: fmtTime(c.at) });
  $("entryAt").value = inputTime(c.at);
  $("entrySmokeAt").value = inputTime(c.smoke ? c.smoke.at : c.at);
  $("entryReason").value = c.smoke ? c.smoke.reason : "";
  enjoy.set(c.smoke && c.smoke.enjoy ? c.smoke.enjoy : null);
  layout();
  openSheet("entrySheet");
}

function saveEntry() {
  const c = findCraving(curId);
  if (!c) { closeSheet("entrySheet"); return; }
  // An untouched time field keeps the exact saved moment (with its seconds).
  const av = $("entryAt").value, p = parseTime(av);
  const at = av === inputTime(c.at) || !p ? c.at : timeOnDay(dayOf(c.at), p[0], p[1], state.settings.dayStartsAt);
  let smoke = null;
  if (outcome !== "green") {
    const sv = $("entrySmokeAt").value, q = parseTime(sv);
    let sAt;
    if (single(c) || !q) sAt = at;
    else if (c.smoke && sv === inputTime(c.smoke.at)) sAt = c.smoke.at;
    else if (!c.smoke && sv === inputTime(c.at)) sAt = at;
    else sAt = nearestTime(at, q[0], q[1]); // the cigarette is near its craving, even across midnight
    smoke = { at: sAt, color: outcome, reason: $("entryReason").value, enjoy: enjoy.get() };
  }
  const now = Date.now() + SOON;
  if (at > now || (smoke && smoke.at > now)) { toast(t("timeFuture"), "alert-triangle"); return; }
  updateCraving(c.id, { at, smoke });
  closeSheet("entrySheet");
  render();
  if (lastSaveOk) toast(t("saved"));
}

function deleteEntry() {
  const c = findCraving(curId);
  closeSheet("entrySheet");
  if (!c) return;
  removeCraving(c.id);
  render();
  if (lastSaveOk) toast(t("deleted"), "trash", () => { restoreCraving(c); render(); toast(t("undone")); });
}

// Runs once at startup (called from main.js).
export function init() {
  enjoy = enjoyRow("entryEnjoy");
  $("entryClose").addEventListener("click", () => closeSheet("entrySheet"));
  $("entryOutcome").addEventListener("click", e => {
    const b = e.target.closest("[data-outcome]"); if (!b) return;
    outcome = b.dataset.outcome; layout();
  });
  $("entryReason").addEventListener("keydown", e => { if (e.key === "Enter") e.target.blur(); });
  $("entrySave").addEventListener("click", saveEntry);
  $("entryDelete").addEventListener("click", deleteEntry);
}
