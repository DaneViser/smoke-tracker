// Drawing craving dots (Today, History, day detail): each outcome has its own colour AND icon, so colour is
// never the only clue, plus a legend for the kinds shown.

import { esc, t } from "./state.js";
import { icon } from "./icons.js";
import { fmtTime } from "./dates.js";
import { isOpen } from "./events.js";

export const KINDS = {
  red: { ic: "exclamation-mark", text: () => t("red") + " — " + t("redSub"), legend: () => t("redSub") },
  yellow: { ic: "minus", text: () => t("yellow") + " — " + t("yellowSub"), legend: () => t("yellowSub") },
  green: { ic: "check", text: () => t("resisted"), legend: () => t("legendGreen") },
  open: { ic: "clock", text: () => t("resisted") + ", " + t("stillOpen"), legend: () => t("stillOpen") }
};
export const kindOf = (c, now = Date.now()) => (c.smoke ? c.smoke.color : isOpen(c, now) ? "open" : "green");

// Tappable dots with the time underneath (data-id = craving id).
export function dotsHtml(list, now = Date.now()) {
  return list.map(c => {
    const kind = kindOf(c, now), k = KINDS[kind], time = fmtTime(c.at);
    const label = time + ": " + k.text() + (c.smoke && c.smoke.reason ? " — " + c.smoke.reason : "");
    return '<button type="button" class="dot ' + kind + '" data-id="' + esc(c.id) + '" aria-label="' + esc(label) + '" title="' + esc(label) + '">' +
      '<span class="d">' + icon(k.ic) + '</span><span class="tm">' + esc(time) + "</span></button>";
  }).join("");
}
// Small dots for a day row in History (not separately tappable).
export const miniDotsHtml = (list, now = Date.now()) => list.map(c => '<span class="d mini ' + kindOf(c, now) + '">' + icon(KINDS[kindOf(c, now)].ic) + "</span>").join("");

// Legend for the kinds that appear in `list`, in a fixed order.
export function legendHtml(list, now = Date.now()) {
  const kinds = new Set(list.map(c => kindOf(c, now)));
  return ["red", "yellow", "green", "open"].filter(k => kinds.has(k))
    .map(k => '<span><span class="d ' + k + '">' + icon(KINDS[k].ic) + "</span>" + esc(KINDS[k].legend()) + "</span>").join("");
}
