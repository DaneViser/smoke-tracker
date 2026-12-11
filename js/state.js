// Language (which one, and t() / tn() to get a text), esc(), and the theme (auto / light / dark).
// Saved app data (cravings, check-ins) comes in M1 — see PLAN.md §4.
//
// Every localStorage call is wrapped in try/catch: private mode and full storage can throw.

import { I18N, pluralIndex } from "./i18n.js";

export const LANG_KEY = "smoketracker.lang";
export const THEME_KEY = "smoketracker.theme";

export const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ---------- language ----------
export let lang = "en";
export function setLangValue(l) { lang = l === "sr" ? "sr" : "en"; }
// Saved choice first; otherwise the phone's language (Serbian and its neighbours → sr).
export function detectLang() {
  let l = "";
  try { l = localStorage.getItem(LANG_KEY) || ""; } catch (e) {}
  if (l !== "en" && l !== "sr") {
    const nav = (typeof navigator !== "undefined" && ((navigator.languages && navigator.languages[0]) || navigator.language)) || "en";
    l = /^(sr|hr|bs|sh|cnr|me)\b/i.test(nav) ? "sr" : "en";
  }
  setLangValue(l);
}
export function saveLang(l) {
  setLangValue(l);
  try { localStorage.setItem(LANG_KEY, lang); } catch (e) {}
}
// t("key") → text in the current language (falls back to English, then to the key itself).
// t("key", { v: 3 }) fills {v} placeholders.
export function t(k, v) {
  let s = I18N[lang][k]; if (s == null) s = I18N.en[k]; if (s == null) return k;
  return v ? String(s).replace(/\{(\w+)\}/g, (_, n) => v[n] != null ? v[n] : "") : s;
}
// tn("key", n) → the right plural form of a [one, few, many] text for the number n.
export function tn(k, n, v) {
  const forms = t(k);
  const s = Array.isArray(forms) ? forms[pluralIndex(lang, n)] : String(forms);
  return v ? s.replace(/\{(\w+)\}/g, (_, x) => v[x] != null ? v[x] : "") : s;
}

// ---------- theme ----------
// "auto" follows the phone (prefers-color-scheme); "light" / "dark" force it via <html data-theme>.
export function getTheme() {
  let th = "";
  try { th = localStorage.getItem(THEME_KEY) || ""; } catch (e) {}
  return th === "light" || th === "dark" ? th : "auto";
}
export function applyTheme(th) {
  if (th === "light" || th === "dark") document.documentElement.setAttribute("data-theme", th);
  else document.documentElement.removeAttribute("data-theme");
}
export function saveTheme(th) {
  try {
    if (th === "light" || th === "dark") localStorage.setItem(THEME_KEY, th);
    else localStorage.removeItem(THEME_KEY);
  } catch (e) {}
  applyTheme(th); // applied even if storage refused, so the switch still works for this visit
}

// Startup: language and theme. Called once from main.js.
export function loadState() {
  detectLang();
  applyTheme(getTheme());
}
