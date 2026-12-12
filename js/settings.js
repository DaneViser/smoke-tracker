// Settings sheet: language, theme, when a new day starts, privacy note, app version.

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
  $("versionLine").textContent = t("version", { v: APP_VERSION });
  renderBackupInfo();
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
