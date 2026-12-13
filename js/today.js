// Today screen: date in the header, the big craving counter with the red / yellow / green split,
// the "I want one" button (with Undo), and today's dots (tap one to edit it, see entry.js).
// The "I smoked" button opens smoked.js.

import { $ } from "./dom.js";
import { lastSaveOk, state, t, tn } from "./state.js";
import { dateOfKey, fmtDayLong, fmtTime } from "./dates.js";
import { addCraving, cravingsOn, removeCraving, tally, todayKey } from "./events.js";
import { dotsHtml, legendHtml } from "./dots.js";
import { buzz, render, toast } from "./render.js";
import { openEntry } from "./entry.js";
import { renderCheckinCard } from "./checkin.js";

// "2 smoked (1 red, 1 yellow) · 3 resisted"
export function splitText(s) {
  const colours = [s.red && tn("redN", s.red, { n: s.red }), s.yellow && tn("yellowN", s.yellow, { n: s.yellow })].filter(Boolean);
  return tn("smokedN", s.smoked, { n: s.smoked }) + (colours.length ? " (" + colours.join(", ") + ")" : "") + " · " + tn("resistedN", s.green, { n: s.green });
}

export function renderToday() {
  const list = cravingsOn(todayKey()), n = list.length, now = Date.now();
  $("todayDate").textContent = fmtDayLong(dateOfKey(todayKey())); // after midnight: still the day it counts for
  $("cravingCount").textContent = String(n);
  $("cravingLabel").textContent = tn("cravingsToday", n);
  $("cravingSplit").textContent = n ? splitText(tally(list)) : "";
  $("lastCraving").textContent = n ? t("lastCraving", { time: fmtTime(list[n - 1].at) }) : "";
  $("wantHint").hidden = n > 0;
  // optional daily limit: shown plainly, never as a warning (PLAN.md: the app doesn't scold)
  const goal = state.settings.dailyGoal, smoked = tally(list).smoked;
  $("goalLine").hidden = !goal;
  if (goal) {
    $("goalText").textContent = t("goalLine", { n: smoked, g: goal });
    $("goalFill").style.width = Math.min(100, (smoked / goal) * 100) + "%";
  }

  $("dotsCard").hidden = n === 0;
  $("dots").innerHTML = dotsHtml(list, now);
  $("dotsLegend").innerHTML = legendHtml(list, now);
}

// Redraw when the app comes back to the screen and every minute: the counter resets at the new day,
// and an open craving turns solid green once its link window has passed.
// Runs once at startup (called from main.js).
export function init() {
  $("wantBtn").addEventListener("click", () => {
    const c = addCraving();
    buzz(20);
    render(); // not just the counter: the check-in card, History and Week change too
    if (!lastSaveOk) return; // the "couldn't save" warning is already showing
    toast(t("cravingCounted"), "check", () => { removeCraving(c.id); render(); toast(t("undone")); });
  });
  $("dots").addEventListener("click", e => {
    const b = e.target.closest(".dot"); if (b) openEntry(b.dataset.id);
  });
  // back to the app (maybe on a new day): redraw everything; while open, the clock-driven parts every minute
  document.addEventListener("visibilitychange", () => { if (!document.hidden) render(); });
  setInterval(() => { renderToday(); renderCheckinCard(); }, 60 * 1000);
}
