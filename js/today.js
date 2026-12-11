// Today screen: date in the header, the big craving counter, the "I want one" button (with Undo).

import { $ } from "./dom.js";
import { lastSaveOk, t, tn } from "./state.js";
import { fmtDayLong, fmtTime } from "./dates.js";
import { addCraving, cravingsOn, removeCraving, todayKey } from "./events.js";
import { buzz, toast } from "./render.js";

export function renderToday() {
  const list = cravingsOn(todayKey()), n = list.length;
  $("todayDate").textContent = fmtDayLong(new Date());
  $("cravingCount").textContent = String(n);
  $("cravingLabel").textContent = tn("cravingsToday", n);
  $("lastCraving").textContent = n ? t("lastCraving", { time: fmtTime(list[n - 1].at) }) : "";
  $("wantHint").hidden = n > 0;
}

// Redraw when the app comes back to the screen or a minute passes, so the counter resets at the new day.
let shownDay = "";
function refreshIfNewDay() { if (todayKey() !== shownDay) { shownDay = todayKey(); renderToday(); } }

// Runs once at startup (called from main.js).
export function init() {
  shownDay = todayKey();
  $("wantBtn").addEventListener("click", () => {
    const c = addCraving();
    buzz(20);
    renderToday();
    if (!lastSaveOk) return; // the "couldn't save" warning is already showing
    toast(t("cravingCounted"), "check", () => { removeCraving(c.id); renderToday(); toast(t("undone")); });
  });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshIfNewDay(); });
  setInterval(refreshIfNewDay, 60 * 1000);
}
