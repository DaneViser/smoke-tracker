// Drawing the page: applyStatic() (texts and icons that only change with the language), render()
// (everything that depends on data), tabs, bottom sheets, toast and vibration.

import { $ } from "./dom.js";
import { applyIcons, icon } from "./icons.js";
import { esc, lang, t } from "./state.js";
import { renderToday } from "./today.js";
import { renderCheckinCard } from "./checkin.js";
import { renderHistory } from "./history.js";
import { renderNag } from "./files.js";
import { renderWeek } from "./week.js";

// Texts in the page: data-i18n (innerHTML), data-i18n-ph (placeholder), data-i18n-aria (aria-label + title).
export function applyStatic() {
  document.documentElement.lang = lang === "sr" ? "sr-Latn" : "en";
  document.title = lang === "sr" ? "Dnevnik pušenja" : "Smoke Tracker";
  document.querySelectorAll("[data-i18n]").forEach(el => { el.innerHTML = t(el.dataset.i18n); });
  applyIcons(); // icons in the page and inside translated texts (<i data-icon>)
  document.querySelectorAll("[data-i18n-ph]").forEach(el => { el.placeholder = t(el.dataset.i18nPh); });
  document.querySelectorAll("[data-i18n-aria]").forEach(el => { el.setAttribute("aria-label", t(el.dataset.i18nAria)); el.title = t(el.dataset.i18nAria); });
}

export function render() {
  renderToday();
  renderCheckinCard();
  renderHistory();
  renderNag();
  renderWeek();
}

// ---------- tabs ----------
export const TABS = { today: "tabToday", week: "tabWeek", history: "tabHistory" };
export let currentTab = "today";
export function showTab(name) {
  if (!TABS[name]) name = "today";
  currentTab = name;
  for (const [k, id] of Object.entries(TABS)) $(id).hidden = k !== name;
  document.querySelectorAll("#tabbar [data-tab]").forEach(b => {
    const on = b.dataset.tab === name;
    b.classList.toggle("on", on);
    if (on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  });
  window.scrollTo(0, 0);
}

// ---------- bottom sheets ----------
export function openSheet(id) { $(id).classList.add("show"); document.body.classList.add("modal-open"); }
export function closeSheet(id) {
  $(id).classList.remove("show");
  if (!document.querySelector(".modal.show")) document.body.classList.remove("modal-open");
}

// ---------- feedback ----------
export function buzz(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} }
// toast(text, icon) shows a short message. With onUndo it stays 5 s and has an Undo button
// (the next toast replaces it, so an old Undo can never undo the wrong thing).
export let toastTimer;
export function toast(msg, ic = "check", onUndo) {
  const el = $("toast");
  el.innerHTML = icon(ic, "i") + " <span>" + esc(msg) + "</span>" + (onUndo ? ' <button type="button" class="toast-undo">' + esc(t("undo")) + "</button>" : "");
  if (onUndo) el.querySelector(".toast-undo").addEventListener("click", () => { hideToast(); onUndo(); }, { once: true });
  el.classList.toggle("has-undo", !!onUndo);
  el.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, onUndo ? 5000 : 1800);
}
export function hideToast() { clearTimeout(toastTimer); $("toast").classList.remove("show", "has-undo"); }

// Runs once at startup (called from main.js): connects the tab bar, sheet backdrops and Escape.
export function init() {
  document.querySelectorAll("#tabbar [data-tab]").forEach(b => b.addEventListener("click", () => showTab(b.dataset.tab)));
  document.querySelectorAll(".modal").forEach(m => m.addEventListener("click", e => { if (e.target === m) closeSheet(m.id); }));
  document.addEventListener("keydown", e => {
    if (e.key !== "Escape") return;
    const open = [...document.querySelectorAll(".modal.show")].pop();
    if (open) closeSheet(open.id);
  });
}
