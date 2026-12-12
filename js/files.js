// Backup buttons in Settings (save a backup, restore, CSV), the restore sheet (Replace / Merge), the backup
// reminder card on Today, and "delete all data". The pure part (parse, merge, CSV, reminder rule) is backup.js.

import { $ } from "./dom.js";
import { KEY, lastSaveOk, lang, replaceState, save, state, t } from "./state.js";
import { dateOfKey, fmtDayShort, ymd } from "./dates.js";
import { DAY, checkinsCsv, cravingsCsv, mergeStates, needsBackupReminder, parseBackup, summarize } from "./backup.js";
import { closeSheet, openSheet, render, toast } from "./render.js";

let pending = null; // data from the chosen backup file, waiting for Replace / Merge

const today = () => ymd(new Date());

// Phones: the share sheet (save to Files / Drive / send to yourself). Computers: a download.
// Resolves true when the file was handed over (not when the share sheet was cancelled).
async function giveFile(name, text, type) {
  const touch = window.matchMedia && matchMedia("(pointer: coarse)").matches;
  if (touch && typeof File === "function" && navigator.canShare) {
    try {
      const file = new File([text], name, { type });
      if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return true; }
    } catch (e) { if (e && e.name === "AbortError") return false; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return true;
}

export async function exportBackup() {
  const ok = await giveFile("smoke-tracker-" + today() + ".json", JSON.stringify(state, null, 1), "application/json");
  if (!ok) return;
  state.lastBackup = Date.now(); delete state.backupSnooze;
  save(); render(); renderBackupInfo();
  toast(t("backupSaved"), "device-floppy");
}

export function renderBackupInfo() {
  $("backupLast").textContent = state.lastBackup ? t("lastBackup", { d: fmtDayShort(new Date(state.lastBackup)) }) : t("lastBackupNever");
}

export function renderNag() {
  $("nag").hidden = !needsBackupReminder(state);
}

const fmtSummary = s => {
  const range = s.first ? fmtDayShort(dateOfKey(s.first)) + " – " + fmtDayShort(dateOfKey(s.last)) : "";
  return t("backupHas", { c: s.cravings, k: s.checkins }) + (range ? " · " + range : "");
};

function openRestore(data) {
  pending = data;
  $("restoreFile").textContent = fmtSummary(summarize(data));
  $("restoreNow").textContent = fmtSummary(summarize(state));
  openSheet("restoreSheet");
}

function finishRestore(merge) {
  if (!pending) return;
  // keep what was here before, so a wrong Replace can still be undone by hand
  try { localStorage.setItem(KEY + ".before-restore", JSON.stringify(state)); } catch (e) {}
  const keep = { lastBackup: state.lastBackup, backupSnooze: state.backupSnooze, onboarded: true };
  replaceState(merge ? mergeStates(state, pending) : Object.assign({}, pending, keep));
  pending = null;
  save();
  closeSheet("restoreSheet"); closeSheet("settings");
  render();
  if (lastSaveOk) toast(t(merge ? "merged" : "restored"), "check");
}

// "Delete all data": only after typing the confirmation word.
const wipeWord = () => t("wipeWord");
function wipe() {
  if ($("wipeInput").value.trim().toLowerCase() !== wipeWord().toLowerCase()) { $("wipeInput").focus(); return; }
  try {
    for (const k of Object.keys(localStorage)) if (k === KEY || k.startsWith(KEY + ".")) localStorage.removeItem(k);
  } catch (e) {}
  replaceState({ onboarded: true });
  save();
  $("wipeBox").hidden = true; $("wipeInput").value = "";
  closeSheet("settings");
  render();
  toast(t("wiped"), "trash");
}

// Runs once at startup (called from main.js).
export function init() {
  $("exportBtn").addEventListener("click", exportBackup);
  $("nagBackup").addEventListener("click", exportBackup);
  $("nagLater").addEventListener("click", () => { state.backupSnooze = Date.now() + 3 * DAY; save(); renderNag(); });
  $("csvCravings").addEventListener("click", () => giveFile("smoke-tracker-entries-" + today() + ".csv", cravingsCsv(state), "text/csv"));
  $("csvCheckins").addEventListener("click", () => giveFile("smoke-tracker-checkins-" + today() + ".csv", checkinsCsv(state), "text/csv"));
  $("importBtn").addEventListener("click", () => $("importFile").click());
  $("importFile").addEventListener("change", e => {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      e.target.value = "";
      const data = parseBackup(String(r.result));
      if (!data) { toast(t("badBackup"), "alert-triangle"); return; }
      openRestore(data);
    };
    r.readAsText(f);
  });
  $("restoreMerge").addEventListener("click", () => finishRestore(true));
  $("restoreReplace").addEventListener("click", () => finishRestore(false));
  $("restoreCancel").addEventListener("click", () => { pending = null; closeSheet("restoreSheet"); });
  $("restoreClose").addEventListener("click", () => { pending = null; closeSheet("restoreSheet"); });
  $("wipeBtn").addEventListener("click", () => {
    $("wipeBox").hidden = !$("wipeBox").hidden;
    $("wipeHint").textContent = t("wipeHint", { w: wipeWord() });
    $("wipeInput").placeholder = wipeWord();
    $("wipeInput").lang = lang;
  });
  $("wipeConfirm").addEventListener("click", wipe);
  $("wipeInput").addEventListener("keydown", e => { if (e.key === "Enter") wipe(); });
}
