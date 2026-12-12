// Settings sheet: language, theme, when a new day starts, link window, daily limit, backup buttons (files.js),
// how it works (welcome.js), privacy note, delete all (files.js), app version.

import { $ } from "./dom.js";
import { getTheme, lang, save, saveLang, saveTheme, state, t } from "./state.js";
import { APP_VERSION } from "./version.js";
import { applyStatic, closeSheet, openSheet, render } from "./render.js";
import { renderBackupInfo } from "./files.js";

export function renderSettings() {
  [...$("langSeg").children].forEach(b => b.classList.toggle("on", b.dataset.lang === lang));
  const th = getTheme();
  [...$("themeSeg").children].forEach(b => b.classList.toggle("on", b.dataset.theme === th));
  $("dayStart").value = String(state.settings.dayStartsAt);
  fillSelects();
  $("versionLine").textContent = t("version", { v: APP_VERSION });
  renderBackupInfo();
}

// "Link window" and "daily limit" lists (texts change with the language, so they are rebuilt here).
function fillSelects() {
  const mins = [15, 30, 45, 60, 90, 120, 180];
  if (!mins.includes(state.settings.linkMinutes)) mins.push(state.settings.linkMinutes);
  $("linkWin").innerHTML = mins.sort((a, b) => a - b).map(m => '<option value="' + m + '">' + t("minutesN", { n: m }) + "</option>").join("");
  $("linkWin").value = String(state.settings.linkMinutes);
  const goals = [];
  for (let g = 1; g <= 40; g++) goals.push(g);
  if (state.settings.dailyGoal && !goals.includes(state.settings.dailyGoal)) goals.push(state.settings.dailyGoal);
  $("goalSel").innerHTML = '<option value="">' + t("goalOff") + "</option>" + goals.map(g => '<option value="' + g + '">' + g + "</option>").join("");
  $("goalSel").value = state.settings.dailyGoal ? String(state.settings.dailyGoal) : "";
}

export function openSettings() { renderSettings(); openSheet("settings"); }

// Runs once at startup (called from main.js).
export function init() {
  // 00:00 … 06:00 (stored as the hour; anything up to 12 is accepted from older/edited data)
  const hours = [0, 1, 2, 3, 4, 5, 6];
  if (!hours.includes(state.settings.dayStartsAt)) hours.push(state.settings.dayStartsAt);
  $("dayStart").innerHTML = hours.sort((a, b) => a - b).map(h => '<option value="' + h + '">' + String(h).padStart(2, "0") + ":00</option>").join("");
  $("dayStart").addEventListener("change", e => {
    state.settings.dayStartsAt = +e.target.value; save(); render();
  });
  $("linkWin").addEventListener("change", e => { state.settings.linkMinutes = +e.target.value; save(); render(); });
  $("goalSel").addEventListener("change", e => { state.settings.dailyGoal = e.target.value ? +e.target.value : null; save(); render(); });
  $("settingsBtn").addEventListener("click", openSettings);
  $("settingsClose").addEventListener("click", () => closeSheet("settings"));
  $("langSeg").addEventListener("click", e => {
    const b = e.target.closest("[data-lang]"); if (!b) return;
    saveLang(b.dataset.lang); applyStatic(); render(); renderSettings();
  });
  $("themeSeg").addEventListener("click", e => {
    const b = e.target.closest("[data-theme]"); if (!b) return;
    saveTheme(b.dataset.theme); renderSettings();
  });
}
