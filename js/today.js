// Today screen: date in the header, the big craving counter with the red / yellow / green split,
// the "I want one" button (with Undo), and today's dots (tap one to edit it, see entry.js).
// The "I smoked" button opens smoked.js.

import { $ } from "./dom.js";
import { esc, lastSaveOk, t, tn } from "./state.js";
import { icon } from "./icons.js";
import { dateOfKey, fmtDayLong, fmtTime } from "./dates.js";
import { addCraving, cravingsOn, isOpen, removeCraving, tally, todayKey } from "./events.js";
import { buzz, toast } from "./render.js";
import { openEntry } from "./entry.js";

// The four ways a dot can look. Each has its own icon, so colour is never the only clue.
const KINDS = {
  red: { ic: "exclamation-mark", text: () => t("red") + " — " + t("redSub") },
  yellow: { ic: "minus", text: () => t("yellow") + " — " + t("yellowSub") },
  green: { ic: "check", text: () => t("resisted") },
  open: { ic: "clock", text: () => t("resisted") + ", " + t("stillOpen") }
};
const kindOf = (c, now) => (c.smoke ? c.smoke.color : isOpen(c, now) ? "open" : "green");

// "2 smoked (1 red, 1 yellow) · 3 resisted"
function splitText(s) {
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

  $("dotsCard").hidden = n === 0;
  const kinds = list.map(c => kindOf(c, now));
  $("dots").innerHTML = list.map((c, i) => {
    const k = KINDS[kinds[i]], time = fmtTime(c.at);
    const label = time + ": " + k.text() + (c.smoke && c.smoke.reason ? " — " + c.smoke.reason : "");
    return '<button type="button" class="dot ' + kinds[i] + '" data-id="' + esc(c.id) + '" aria-label="' + esc(label) + '" title="' + esc(label) + '">' +
      '<span class="d">' + icon(k.ic) + "</span><span class=\"tm\">" + esc(time) + "</span></button>";
  }).join("");
  // legend: only the kinds shown today, in a fixed order
  $("dotsLegend").innerHTML = ["red", "yellow", "green", "open"].filter(k => kinds.includes(k))
    .map(k => '<span><span class="d ' + k + '">' + icon(KINDS[k].ic) + "</span>" + esc(k === "open" ? t("stillOpen") : k === "green" ? t("legendGreen") : t(k + "Sub")) + "</span>").join("");
}

// Redraw when the app comes back to the screen and every minute: the counter resets at the new day,
// and an open craving turns solid green once its link window has passed.
// Runs once at startup (called from main.js).
export function init() {
  $("wantBtn").addEventListener("click", () => {
    const c = addCraving();
    buzz(20);
    renderToday();
    if (!lastSaveOk) return; // the "couldn't save" warning is already showing
    toast(t("cravingCounted"), "check", () => { removeCraving(c.id); renderToday(); toast(t("undone")); });
  });
  $("dots").addEventListener("click", e => {
    const b = e.target.closest(".dot"); if (b) openEntry(b.dataset.id);
  });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) renderToday(); });
  setInterval(renderToday, 60 * 1000);
}
