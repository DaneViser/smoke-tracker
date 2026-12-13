// "How good was it?" 1–10 for one cigarette (optional): a slider row in the "I smoked" sheet and the edit sheet.
// Same look and feel as the check-in sliders (checkin.css): "not set" until touched, tap the number to clear.
// Neutral colour on purpose: a cigarette that felt good isn't "good" or "bad" here, it's just information.

import { $ } from "./dom.js";
import { t } from "./state.js";

// The row with this id (markup in index.html). Returns get() → 1–10 or null, set(v | null).
export function enjoyRow(id) {
  const row = $(id), range = row.querySelector(".ci-range"), b = row.querySelector(".ci-val");
  let v = null;
  const show = () => {
    row.classList.toggle("unset", v == null);
    if (v != null && +range.value !== v) range.value = String(v);
    b.textContent = v == null ? t("notSet") : String(v);
    b.className = "ci-val" + (v == null ? " unset" : "");
    b.setAttribute("aria-label", v == null ? t("notSet") : t("clearRating", { v }));
    b.disabled = v == null;
  };
  const pick = () => { v = +range.value; show(); };
  range.addEventListener("input", pick);
  range.addEventListener("change", pick);
  range.addEventListener("pointerup", pick); // a tap right on the starting spot fires no "input"
  b.addEventListener("click", () => { v = null; range.value = "5"; show(); });
  return { get: () => v, set: x => { v = x >= 1 && x <= 10 ? +x : null; if (v == null) range.value = "5"; show(); } };
}
