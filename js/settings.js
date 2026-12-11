// Settings sheet: language, theme, privacy note, app version.

import { $ } from "./dom.js";
import { getTheme, lang, saveLang, saveTheme, t } from "./state.js";
import { APP_VERSION } from "./version.js";
import { applyStatic, closeSheet, openSheet, render } from "./render.js";

export function renderSettings() {
  [...$("langSeg").children].forEach(b => b.classList.toggle("on", b.dataset.lang === lang));
  const th = getTheme();
  [...$("themeSeg").children].forEach(b => b.classList.toggle("on", b.dataset.theme === th));
  $("versionLine").textContent = t("version", { v: APP_VERSION });
}

export function openSettings() { renderSettings(); openSheet("settings"); }

// Runs once at startup (called from main.js).
export function init() {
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
