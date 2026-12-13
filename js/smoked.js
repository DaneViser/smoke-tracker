// The "I smoked" sheet: reason (with chips of the most used recent reasons), time, which craving it links
// to, how good it was (optional, enjoy.js), and two buttons that also save: Red (serious) and Yellow (small thing). Linking rule: events.js.

import { $ } from "./dom.js";
import { lastSaveOk, state, t } from "./state.js";
import { fmtTime, inputTime, parseTime, timeOnDay } from "./dates.js";
import { addSmoke, openCravingFor, recentReasons, todayKey, undoSmoke } from "./events.js";
import { buzz, closeSheet, openSheet, render, toast } from "./render.js";
import { enjoyRow } from "./enjoy.js";

const SOON = 60 * 1000; // a time up to a minute ahead is just a clock difference, not the future
let timeTouched = false; // untouched = the exact moment of saving
let enjoy = null;        // the "how good was it" row (made in init)

// The time the cigarette is logged for: now, or the typed time on today's day.
function chosenTime() {
  const p = timeTouched && parseTime($("smokeTime").value);
  return p ? timeOnDay(todayKey(), p[0], p[1], state.settings.dayStartsAt) : Date.now();
}

function renderLink() {
  const at = chosenTime(), open = at <= Date.now() + SOON ? openCravingFor(at) : null;
  $("smokeLinkLine").hidden = !open;
  $("smokeNoLink").hidden = !!open;
  if (open) $("smokeLinkText").textContent = t("linkTo", { time: fmtTime(open.at) });
  else $("smokeNoLink").textContent = t("linkNone");
}

function renderChips() {
  const box = $("reasonChips");
  box.textContent = "";
  for (const r of recentReasons(6)) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "chip"; b.textContent = r; // user text: textContent only
    box.appendChild(b);
  }
  box.hidden = !box.children.length;
}

export function openSmoke() {
  timeTouched = false;
  $("smokeReason").value = "";
  $("smokeTime").value = inputTime(Date.now());
  $("smokeLink").checked = true;
  enjoy.set(null);
  renderChips();
  renderLink();
  openSheet("smokeSheet");
}

function saveSmoke(color) {
  const at = chosenTime();
  if (at > Date.now() + SOON) { toast(t("timeFuture"), "alert-triangle"); return; }
  const r = addSmoke({ at, color, reason: $("smokeReason").value, link: $("smokeLink").checked, enjoy: enjoy.get() });
  closeSheet("smokeSheet");
  buzz(30);
  render();
  if (!lastSaveOk) return; // the "couldn't save" warning is already showing
  const msg = r.linked ? t("smokeLinked", { time: fmtTime(r.craving.at) }) : t("smokeCounted");
  toast(msg, "check", () => { undoSmoke(r); render(); toast(t("undone")); });
}

// Runs once at startup (called from main.js).
export function init() {
  enjoy = enjoyRow("smokeEnjoy");
  $("smokedBtn").addEventListener("click", openSmoke);
  $("smokeClose").addEventListener("click", () => closeSheet("smokeSheet"));
  $("reasonChips").addEventListener("click", e => {
    const b = e.target.closest(".chip"); if (!b) return;
    $("smokeReason").value = b.textContent;
  });
  $("smokeReason").addEventListener("keydown", e => { if (e.key === "Enter") e.target.blur(); });
  $("smokeTime").addEventListener("input", () => { timeTouched = true; renderLink(); });
  $("smokeRed").addEventListener("click", () => saveSmoke("red"));
  $("smokeYellow").addEventListener("click", () => saveSmoke("yellow"));
}
