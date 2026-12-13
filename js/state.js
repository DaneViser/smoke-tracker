// Saved data: the `state` object, normalizeState() (repairs damaged or old data), loading and saving it.
// Also: language (t() / tn() to get a text), esc(), uid(), and the theme (auto / light / dark).
//
// `state` is ONE object that never gets replaced (other files import it). To swap in different data
// (restore a backup, delete all, tests) call replaceState(newData), which cleans it with normalizeState().
// Every localStorage call is wrapped in try/catch: private mode and full storage can throw.

import { I18N, pluralIndex } from "./i18n.js";

export const KEY = "smoketracker.v1";
export const LANG_KEY = "smoketracker.lang";
export const THEME_KEY = "smoketracker.theme";

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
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

// ---------- data (shape: PLAN.md §4) ----------
export const DATA_VERSION = 1;
export const RATINGS = ["energy", "stress", "helped", "productivity", "guilt", "food", "stomach", "happiness"];
export const DEFAULT_SETTINGS = { dayStartsAt: 4, linkMinutes: 60, dailyGoal: null };
export const state = { v: DATA_VERSION, cravings: [], checkins: {}, settings: Object.assign({}, DEFAULT_SETTINGS) };

export const isObj = v => v !== null && typeof v === "object" && !Array.isArray(v);
export const str = (v, max) => (typeof v === "string" ? v : v == null ? "" : String(v)).slice(0, max || 200);
const time = v => (Number.isFinite(+v) && +v > 0 && v !== "" && v !== null && typeof v !== "boolean" ? Math.round(+v) : null);
export const intIn = (v, lo, hi) => (v !== "" && v !== null && typeof v !== "boolean" && Number.isInteger(+v) && +v >= lo && +v <= hi ? +v : null);

// Turn anything (old versions, hand-edited or half-broken backups) into a safe, well-formed state.
// Unknown extra fields are kept, so data from a newer version isn't lost when an older app opens it.
export function normalizeState(raw) {
  const s = isObj(raw) ? Object.assign({}, raw) : {};
  s.v = DATA_VERSION;

  // cravings: [{ id, at, smoke: null | { at, color, reason, enjoy? }, auto, edited? }], sorted by time, unique ids
  const seen = new Set();
  s.cravings = (Array.isArray(s.cravings) ? s.cravings : []).filter(c => isObj(c) && time(c.at) !== null).map(c => {
    let id = str(c.id, 40);
    if (!id || seen.has(id)) id = uid() + seen.size; seen.add(id);
    let smoke = null;
    if (isObj(c.smoke) && time(c.smoke.at) !== null) {
      // A cigarette whose colour got lost stays a cigarette (yellow) — dropping it would turn it into a false "resisted".
      smoke = Object.assign({}, c.smoke, { at: time(c.smoke.at), color: c.smoke.color === "red" ? "red" : "yellow", reason: str(c.smoke.reason, 200) });
      const g = intIn(c.smoke.enjoy, 1, 10); // how good it was, 1–10 (optional)
      if (g === null) delete smoke.enjoy; else smoke.enjoy = g;
    }
    const out = Object.assign({}, c, { id, at: time(c.at), smoke, auto: !!c.auto });
    if (time(c.edited) === null) delete out.edited; else out.edited = time(c.edited); // last edit (for merging backups)
    return out;
  }).sort((a, b) => a.at - b.at);

  // check-ins: { "YYYY-MM-DD": { energy…happiness: 1–10 (missing = skipped), note, at } }
  const checkins = {};
  if (isObj(s.checkins)) for (const d of Object.keys(s.checkins)) {
    const c = s.checkins[d];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !isObj(c)) continue;
    const out = Object.assign({}, c);
    for (const r of RATINGS) { const n = intIn(c[r], 1, 10); if (n === null) delete out[r]; else out[r] = n; }
    out.note = str(c.note, 1000);
    if (time(c.at) === null) delete out.at; else out.at = time(c.at);
    checkins[d] = out;
  }
  s.checkins = checkins;

  const st = isObj(s.settings) ? s.settings : {};
  s.settings = Object.assign({}, st, {
    dayStartsAt: intIn(st.dayStartsAt, 0, 12) ?? DEFAULT_SETTINGS.dayStartsAt,
    linkMinutes: intIn(st.linkMinutes, 5, 240) ?? DEFAULT_SETTINGS.linkMinutes,
    dailyGoal: intIn(st.dailyGoal, 1, 100)
  });
  for (const k of ["lastBackup", "backupSnooze"]) if (s[k] != null && time(s[k]) === null) delete s[k];
  return s;
}

export function replaceState(raw) {
  for (const k of Object.keys(state)) delete state[k];
  Object.assign(state, normalizeState(raw));
}

// Startup: language, theme and saved data. Called once from main.js.
// If the data can't be read (corrupted JSON), a copy is kept under another key instead of being
// overwritten by the next save, so it can still be recovered by hand.
export let loadProblem = false;
export function loadState() {
  detectLang();
  applyTheme(getTheme());
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
    replaceState(raw ? JSON.parse(raw) : {});
    loadProblem = false;
  } catch (e) {
    try { if (raw) localStorage.setItem(KEY + ".corrupt-" + Date.now(), raw); } catch (e2) {}
    replaceState({});
    loadProblem = !!raw;
  }
}

// Saving. onSaveFailed(fn) runs when the browser refuses to store (storage full / blocked).
// lastSaveOk tells a caller whether its change really reached storage (so it doesn't say "saved" when it wasn't).
export const failHooks = [];
export const onSaveFailed = fn => { failHooks.push(fn); };
export let lastSaveOk = true;
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); lastSaveOk = true; }
  catch (e) { lastSaveOk = false; failHooks.forEach(f => f(e)); }
  return lastSaveOk;
}
