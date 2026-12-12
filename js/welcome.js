// First visit: three short cards (the two buttons; what red / yellow / green mean; data stays on this phone,
// so back it up), with a language switch on the first. Reopen any time from Settings → How it works.

import { $ } from "./dom.js";
import { applyStatic, closeSheet, openSheet, render } from "./render.js";
import { lang, save, saveLang, state, t } from "./state.js";

const STEPS = 3;
let step = 0;

function showStep() {
  for (let i = 0; i < STEPS; i++) $("wStep" + i).hidden = i !== step;
  [...$("wDots").children].forEach((d, i) => d.classList.toggle("on", i === step));
  $("wBack").hidden = step === 0;
  $("wNext").textContent = t(step === STEPS - 1 ? "wDone" : "wNext");
  [...$("wLang").children].forEach(b => b.classList.toggle("on", b.dataset.lang === lang));
}

export function openWelcome() { step = 0; showStep(); openSheet("welcome"); }

function finish() { closeSheet("welcome"); }

// Shown once: on a first visit with nothing logged. Older data without the flag just gets it.
export function maybeWelcome() {
  if (state.onboarded) return;
  const fresh = !state.cravings.length && !Object.keys(state.checkins).length;
  state.onboarded = true; save(); // seen once is enough, however it gets closed
  if (fresh) openWelcome();
}

// Runs once at startup (called from main.js).
export function init() {
  $("wNext").addEventListener("click", () => { if (step < STEPS - 1) { step++; showStep(); } else finish(); });
  $("wBack").addEventListener("click", () => { if (step > 0) { step--; showStep(); } });
  $("wSkip").addEventListener("click", finish);
  $("wLang").addEventListener("click", e => {
    const b = e.target.closest("[data-lang]"); if (!b) return;
    saveLang(b.dataset.lang); applyStatic(); render(); showStep();
  });
  $("howBtn").addEventListener("click", () => { closeSheet("settings"); openWelcome(); });
}
