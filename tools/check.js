// Static checks + logic unit tests. No packages, no browser.   Run:  node tools/check.js
// Runs on every push in GitHub Actions (.github/workflows/checks.yml). Exit code 1 = something is wrong.
//
// What it checks:
//  1. every js/ module loads (catches syntax errors, wrong import/export names, missing imports)
//  2. English and Serbian texts have the same keys, the same {placeholders}, Latin script only
//  3. every t("key") / tn("key") in the code and every data-i18n key in index.html exists
//  4. every $("id") in the code exists in index.html, and ids are unique
//  5. icons: every icon used exists and is licensed; no emojis anywhere
//  6. every css/js file is linked/imported and listed in sw.js for offline use (and nothing missing);
//     the manifest is valid and its icons exist
//  7. APP_VERSION was bumped when code changed (compares with the previous commit on CI)
//  8. unit tests (plurals, texts)
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = f => fs.readFileSync(path.join(ROOT, f), "utf8");
let failures = 0, passes = 0;
const fail = (area, msg) => { failures++; console.log("  ✗ [" + area + "] " + msg); };
const ok = () => { passes++; };
const check = (area, cond, msg) => (cond ? ok() : fail(area, msg));
const eq = (area, got, want, msg) => check(area, JSON.stringify(got) === JSON.stringify(want), msg + " — got " + JSON.stringify(got) + ", want " + JSON.stringify(want));

const html = read("index.html");
const noComments = s => s.replace(/\/\/[^\n]*/g, "");
const jsFiles = fs.readdirSync(path.join(ROOT, "js")).filter(f => f.endsWith(".js")).sort();
const cssFiles = fs.readdirSync(path.join(ROOT, "css")).filter(f => f.endsWith(".css")).sort();
const jsSrc = Object.fromEntries(jsFiles.map(f => [f, read("js/" + f)]));

// ---------------------------------------------------------------- 1. modules load
console.log("1. modules load");
const mod = {};
for (const f of jsFiles) {
  if (f === "main.js") continue; // main.js starts the app and needs a real page
  try { mod[f.replace(".js", "")] = await import(pathToFileURL(path.join(ROOT, "js", f)).href); ok(); }
  catch (e) { fail("load", f + ": " + e.message); }
}
if (failures) { console.log("\nModules don't load — fix that first."); process.exit(1); }
// every name a file imports is really exported by the other file
for (const [f, s] of Object.entries(jsSrc)) for (const m of s.matchAll(/import \{([^}]+)\} from "\.\/(\w+)\.js"/g)) {
  if (!mod[m[2]]) { check("load", m[2] === "main", f + " imports from js/" + m[2] + ".js, which doesn't exist"); continue; }
  for (const raw of m[1].split(",")) {
    const name = raw.trim().split(/\s+as\s+/)[0];
    check("load", name in mod[m[2]], f + " imports '" + name + "' but js/" + m[2] + ".js doesn't export it");
  }
}
const { I18N } = mod.i18n, S = mod.state;

// Missing imports only crash when that code runs, so look for them here: a name another module exports,
// used in this file (as code, not inside a string/comment or after a dot), but not imported or declared here.
const owner = {};
for (const [f, s] of Object.entries(jsSrc)) for (const m of s.matchAll(/^export (?:async )?(?:function|const|let|var) ([\w$]+)/gm)) if (m[1] !== "init") owner[m[1]] = f;
const codeOnly = s => s.replace(/\/\/[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/(["'`])(?:\\.|(?!\1)[^\\\n])*\1/g, '""'); // drop comments and string contents
for (const [f, s] of Object.entries(jsSrc)) {
  const code = codeOnly(s), have = new Set();
  for (const m of s.matchAll(/^import \{([^}]+)\}/gm)) m[1].split(",").forEach(x => have.add(x.trim().split(/\s+as\s+/).pop()));
  for (const m of s.matchAll(/^(?:export )?(?:async )?(?:function|const|let|var) ([\w$]+)/gm)) have.add(m[1]);
  for (const [name, from] of Object.entries(owner)) {
    if (from === f || have.has(name)) continue;
    const re = name === "$" ? /(?<![\w$.])\$\(/ // "$" also appears in regexes, so only count $( calls
      : new RegExp("(?<![\\w$.])" + name + "(?![\\w$])(?!\\s*:)");
    if (re.test(code)) fail("load", f + " uses '" + name + "' from " + from + " but doesn't import it");
  }
}
// page and storage access only inside init() / functions, so modules load in Node (this test) — see AGENTS.md
for (const [f, s] of Object.entries(jsSrc)) {
  if (f === "main.js") continue;
  codeOnly(s).split("\n").forEach((line, i) => {
    if (/^(?:document|window|localStorage|navigator)\b/.test(line) || /^\$\(/.test(line)) fail("load", "js/" + f + ":" + (i + 1) + " touches the page at the top level — move it into init()");
  });
}

// ---------------------------------------------------------------- 2. translations match
console.log("2. English / Serbian texts");
const enKeys = Object.keys(I18N.en).sort(), srKeys = Object.keys(I18N.sr).sort();
for (const k of enKeys) if (!(k in I18N.sr)) fail("i18n", "'" + k + "' missing in Serbian (sr)");
for (const k of srKeys) if (!(k in I18N.en)) fail("i18n", "'" + k + "' missing in English (en)");
const holders = s => [...String(s).matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join(",");
const cyrillic = /[Ѐ-ӿ]/;
for (const k of enKeys) {
  const a = I18N.en[k], b = I18N.sr[k];
  if (b === undefined) continue;
  if (Array.isArray(a) || Array.isArray(b)) {
    check("i18n", Array.isArray(a) && Array.isArray(b) && a.length === 3 && b.length === 3, "'" + k + "' plural texts must be 3 forms [one, few, many] in both languages");
    if (Array.isArray(a) && Array.isArray(b)) a.forEach((x, i) => {
      check("i18n", typeof b[i] === "string" && b[i].trim() !== "", "'" + k + "'[" + i + "] is empty in Serbian");
      check("i18n", holders(x) === holders(b[i]), "'" + k + "'[" + i + "] placeholders differ");
      check("i18n", !cyrillic.test(b[i]), "'" + k + "'[" + i + "] uses Cyrillic — Serbian must be Latin script");
    });
  } else {
    check("i18n", typeof b === "string" && b.trim() !== "", "'" + k + "' is empty in Serbian");
    check("i18n", holders(a) === holders(b), "'" + k + "' placeholders differ: en {" + holders(a) + "} vs sr {" + holders(b) + "}");
    check("i18n", !cyrillic.test(b), "'" + k + "' uses Cyrillic — Serbian must be Latin script");
  }
}

// ---------------------------------------------------------------- 3. every used key exists
console.log("3. text keys used in code / page");
for (const [f, s] of Object.entries(jsSrc)) for (const m of noComments(s).matchAll(/\bt(n?)\("(\w+)"/g)) {
  if (m[2].endsWith("_")) { check("keys", enKeys.some(k => k.startsWith(m[2])), f + ": no texts start with \"" + m[2] + "\""); continue; }
  check("keys", m[2] in I18N.en, f + ": t" + m[1] + "(\"" + m[2] + "\") has no text");
  if (m[1] === "n") check("keys", Array.isArray(I18N.en[m[2]]), f + ": tn(\"" + m[2] + "\") needs a [one, few, many] text");
}
for (const m of html.matchAll(/data-i18n(?:-ph|-aria)?="(\w+)"/g)) check("keys", m[1] in I18N.en, "index.html: data-i18n key '" + m[1] + "' has no text");

// ---------------------------------------------------------------- 4. element ids
console.log("4. element ids");
const ids = [...html.matchAll(/\sid="([\w-]+)"/g)].map(m => m[1]);
const dupIds = ids.filter((x, i) => ids.indexOf(x) !== i);
check("ids", dupIds.length === 0, "duplicate ids in index.html: " + dupIds.join(", "));
for (const [f, s] of Object.entries(jsSrc)) for (const m of s.matchAll(/\$\("([\w-]+)"\)/g)) check("ids", ids.includes(m[1]), f + ": $(\"" + m[1] + "\") — no element with that id in index.html");
for (const id of Object.values(mod.render.TABS)) check("ids", ids.includes(id), "tab section #" + id + " missing in index.html");

// ---------------------------------------------------------------- 5. icons, no emojis
console.log("5. icons");
const licenses = read("THIRD_PARTY_LICENSES.md");
for (const id of Object.keys(mod.icons.ICONS)) check("icons", new RegExp("[ :,]" + id + "[,.]").test(licenses), "icon '" + id + "' not listed in THIRD_PARTY_LICENSES.md");
const allText = [html, ...Object.values(jsSrc).map(noComments), ...Object.values(I18N.en), ...Object.values(I18N.sr)].flat().join("\n");
for (const n of new Set([...allText.matchAll(/data-icon=\\?"([\w-]+)|\bicon\("([\w-]+)"|toast\([^,)]+, "([\w-]+)"/g)].flatMap(m => m.slice(1).filter(Boolean))))
  check("icons", n in mod.icons.ICONS, "icon '" + n + "' is used but not in js/icons.js");
// no emojis: they look different on every phone. Use icons instead.
const emoji = /\p{Extended_Pictographic}/u;
for (const [f, s] of [["index.html", html], ...Object.entries(jsSrc).map(([f, s]) => ["js/" + f, s]), ...cssFiles.map(f => ["css/" + f, read("css/" + f)])]) {
  s.split("\n").forEach((line, i) => { const m = line.match(emoji); if (m) fail("icons", f + ":" + (i + 1) + " contains an emoji (" + m[0] + ") — use an icon from js/icons.js"); });
}

// ---------------------------------------------------------------- 6. files wired up
console.log("6. files linked and available offline");
const sw = read("sw.js");
const shell = [...sw.matchAll(/"((?:css|js)\/[\w-]+\.(?:css|js))"/g)].map(m => m[1]);
for (const f of cssFiles) {
  check("files", html.includes('href="css/' + f + '"'), "css/" + f + " is not linked in index.html");
  check("files", shell.includes("css/" + f), "css/" + f + " is missing from SHELL in sw.js (won't work offline)");
}
for (const m of html.matchAll(/href="(css\/[\w-]+\.css)"/g)) check("files", fs.existsSync(path.join(ROOT, m[1])), "index.html links " + m[1] + " but the file doesn't exist");
check("files", /href="css\/responsive\.css">\s*<\/head>/.test(html), "css/responsive.css must be the last stylesheet");
const imported = new Set(["main.js"]);
for (const s of Object.values(jsSrc)) for (const m of s.matchAll(/from "\.\/([\w-]+\.js)"/g)) imported.add(m[1]);
for (const f of jsFiles) {
  check("files", imported.has(f), "js/" + f + " is never imported (dead file?)");
  check("files", shell.includes("js/" + f), "js/" + f + " is missing from SHELL in sw.js (won't work offline)");
}
for (const f of shell) check("files", fs.existsSync(path.join(ROOT, f)), "sw.js SHELL lists " + f + " but it doesn't exist");
check("files", /<script type="module" src="js\/main\.js"><\/script>/.test(html), "index.html must load js/main.js as a module");
let manifest = null;
try { manifest = JSON.parse(read("manifest.webmanifest")); ok(); } catch (e) { fail("files", "manifest.webmanifest is not valid JSON: " + e.message); }
if (manifest) for (const ic of manifest.icons || []) check("files", fs.existsSync(path.join(ROOT, ic.src)), "manifest icon " + ic.src + " doesn't exist");
for (const f of ["icon-192.png", "icon-512.png", "apple-touch-icon.png"]) check("files", fs.existsSync(path.join(ROOT, f)) && sw.includes("./" + f), f + " must exist and be in SHELL");
// the app never talks to other sites (privacy: PLAN.md §3)
for (const [f, s] of [["index.html", html], ["sw.js", sw], ...Object.entries(jsSrc).map(([f, s]) => ["js/" + f, s]), ...cssFiles.map(f => ["css/" + f, read("css/" + f)])])
  check("privacy", !/(?:src|href)=["']https?:|url\(["']?https?:|fetch\(["'`]https?:|import\s*\(?["']https?:/.test(noComments(s)), f + " loads something from another site — the app must make no outside requests");

// ---------------------------------------------------------------- 7. version bumped
console.log("7. version bump");
try {
  const base = process.env.CHECK_BASE; // set on CI to the commit before the push
  const range = base && !/^0+$/.test(base) ? base + " HEAD" : "HEAD";
  const changed = execSync("git diff --name-only " + range, { cwd: ROOT, stdio: ["ignore", "pipe", "ignore"] }).toString().split("\n").filter(Boolean);
  const code = changed.filter(f => /^(js\/|css\/|index\.html$)/.test(f));
  if (code.length && !changed.includes("js/version.js")) {
    const msg = "code changed (" + code.slice(0, 3).join(", ") + (code.length > 3 ? ", …" : "") + ") but APP_VERSION in js/version.js was not bumped";
    if (process.env.CI) fail("version", msg); else console.log("  ! " + msg + " (reminder; fails on CI)");
  } else ok();
} catch (e) { console.log("  (skipped: no commits yet or not a git checkout)"); }

// ---------------------------------------------------------------- 8. unit tests
console.log("8. unit tests");
const PI = mod.i18n.pluralIndex;
eq("plural", [0, 1, 2, 5, 11, 21].map(n => PI("en", n)), [2, 0, 2, 2, 2, 2], "English: only 1 is singular");
eq("plural", [0, 1, 2, 3, 4, 5, 11, 12, 14, 21, 22, 25, 101, 111, 112, 122].map(n => PI("sr", n)),
  [2, 0, 1, 1, 1, 2, 2, 2, 2, 0, 1, 2, 0, 2, 2, 1], "Serbian: 1/21/101 one, 2–4/22 few, 11–14 and 5+ many");

S.setLangValue("en");
eq("i18n", S.t("version", { v: "1.2" }), "Version 1.2", "placeholders filled");
eq("i18n", S.t("noSuchKey"), "noSuchKey", "unknown key returns the key (no crash)");
eq("i18n", [0, 1, 2].map(n => S.tn("cravingsToday", n)), ["cravings today", "craving today", "cravings today"], "English craving counter label");
S.setLangValue("sr");
eq("i18n", [1, 3, 5, 21].map(n => S.tn("cravingsToday", n)), ["želja danas", "želje danas", "želja danas", "želja danas"], "Serbian craving counter label");
S.setLangValue("xx");
eq("i18n", S.lang, "en", "unknown language falls back to English");

// day keys: before "new day starts at" still counts for the day before
const DK = mod.dates.dayKey, at = (y, mo, d, h, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime();
eq("days", DK(at(2026, 12, 11, 1, 30), 4), "2026-12-10", "01:30 with day start 04:00 → the day before");
eq("days", DK(at(2026, 12, 11, 3, 59), 4), "2026-12-10", "03:59 → still the day before");
eq("days", DK(at(2026, 12, 11, 4, 0), 4), "2026-12-11", "04:00 → the new day");
eq("days", DK(at(2026, 12, 11, 23, 59), 4), "2026-12-11", "late evening → same day");
eq("days", DK(at(2026, 12, 11, 1, 30), 0), "2026-12-11", "day start 00:00 → plain calendar day");
eq("days", DK(at(2027, 1, 1, 2, 0), 4), "2026-12-31", "New Year's night counts for 31 December");
eq("days", DK(at(2026, 3, 1, 3, 0), 4), "2026-02-28", "1 March early → 28 February");
for (let i = 0; i < 800; i++) { // every day for 2 years (incl. summer/winter time changes): 12:00 → that day, 02:00 → the day before
  const d = new Date(2026, 0, 1 + i), noon = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12).getTime();
  const night = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 2, 30).getTime();
  const prev = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1);
  if (DK(noon, 4) !== mod.dates.ymd(d) || DK(night, 4) !== mod.dates.ymd(prev)) { fail("days", "day key wrong around " + mod.dates.ymd(d)); break; }
}
eq("days", mod.dates.dateOfKey("2026-12-31").getDate(), 31, "dateOfKey gives that day");

// data repair (normalizeState)
const N = S.normalizeState;
const empty = N("garbage");
eq("repair", [empty.v, empty.cravings, empty.checkins, empty.settings], [1, [], {}, { dayStartsAt: 4, linkMinutes: 60, dailyGoal: null }], "nonsense → empty data with default settings");
const t0 = at(2026, 12, 11, 10);
const fixed = N({
  cravings: [
    { id: "b", at: t0 + 2000 }, { id: "a", at: t0 + 1000, smoke: { at: t0 + 5000, color: "red", reason: "boss" } },
    { id: "a", at: t0 + 3000 }, null, "junk", { id: "x", at: "soon" }, { id: "y" }, { id: "z", at: -5 }, { id: "bool", at: true },
    { id: "c", at: t0 + 4000, smoke: { at: t0 + 4100, color: "purple" }, auto: 1 }, { id: "d", at: String(t0 + 6000), smoke: { color: "red" } },
    { id: "e", at: t0 + 7000, future: { keep: 1 } }
  ],
  checkins: { "2026-12-11": { energy: 7, stress: "8", guilt: 11, food: 0, happiness: 5.5, helped: null, note: 42, mood: "kept" }, "11.12.2026": { energy: 1 }, "2026-12-10": "bad" },
  settings: { dayStartsAt: 25, linkMinutes: "30", dailyGoal: 0, theme: "kept" },
  lastBackup: "never", futureField: { keep: true }
});
eq("repair", fixed.cravings.map(c => c.id).slice(0, 2), ["a", "b"], "cravings sorted by time");
eq("repair", fixed.cravings.length, 6, "cravings without a valid time dropped");
eq("repair", new Set(fixed.cravings.map(c => c.id)).size, 6, "duplicate ids made unique");
eq("repair", fixed.cravings[0].smoke, { at: t0 + 5000, color: "red", reason: "boss" }, "valid cigarette kept");
eq("repair", fixed.cravings.find(c => c.id === "c").smoke.color, "yellow", "unknown colour → yellow (never a false 'resisted')");
check("repair", fixed.cravings.find(c => c.id === "c").auto === true, "auto becomes true/false");
eq("repair", fixed.cravings.find(c => c.id === "d").at, t0 + 6000, "time given as text is repaired");
eq("repair", fixed.cravings.find(c => c.id === "d").smoke, null, "cigarette without a time → none");
eq("repair", fixed.cravings.find(c => c.id === "e").future, { keep: 1 }, "unknown craving fields kept");
eq("repair", Object.keys(fixed.checkins), ["2026-12-11"], "check-ins with bad dates dropped");
eq("repair", fixed.checkins["2026-12-11"], { energy: 7, stress: 8, note: "42", mood: "kept" }, "ratings must be whole numbers 1–10; others removed; note is text");
eq("repair", fixed.settings, { dayStartsAt: 4, linkMinutes: 30, dailyGoal: null, theme: "kept" }, "settings repaired, unknown kept");
check("repair", !("lastBackup" in fixed) && fixed.futureField.keep === true, "bad timestamp removed, unknown top-level field kept");
eq("repair", JSON.stringify(N(JSON.parse(JSON.stringify(fixed)))), JSON.stringify(fixed), "repairing twice changes nothing");

// cravings: add, remove, by day
const E = mod.events;
S.replaceState({});
const c1 = E.addCraving(at(2026, 12, 11, 9)), c2 = E.addCraving(at(2026, 12, 11, 1));
E.addCraving(at(2026, 12, 10, 22));
eq("cravings", S.state.cravings.map(c => c.at), [at(2026, 12, 10, 22), at(2026, 12, 11, 1), at(2026, 12, 11, 9)], "kept in time order");
check("cravings", c1.smoke === null && c1.auto === false && c1.id && c1.id !== c2.id, "new craving is green with its own id");
eq("cravings", E.cravingsOn("2026-12-10").length, 2, "01:00 counts for the day before (day start 04:00)");
eq("cravings", E.cravingsOn("2026-12-11").length, 1, "09:00 counts for its own day");
S.state.settings.dayStartsAt = 0;
eq("cravings", E.cravingsOn("2026-12-11").length, 2, "with day start 00:00 it moves to its calendar day");
check("cravings", E.removeCraving(c2.id) && !E.removeCraving(c2.id) && S.state.cravings.length === 2, "remove once; removing again does nothing");
eq("cravings", E.todayKey(at(2026, 12, 11, 0, 30)), "2026-12-11", "todayKey follows the setting");

// time helpers for the time fields
const D = mod.dates;
eq("times", [D.parseTime("14:32"), D.parseTime("7:05"), D.parseTime("24:00"), D.parseTime("12:60"), D.parseTime(""), D.parseTime("ab")], [[14, 32], [7, 5], null, null, null, null], "parseTime");
eq("times", D.inputTime(at(2026, 12, 11, 7, 5)), "07:05", "inputTime is HH:MM");
eq("times", D.timeOnDay("2026-12-11", 14, 30, 4), at(2026, 12, 11, 14, 30), "afternoon → that date");
eq("times", D.timeOnDay("2026-12-11", 1, 30, 4), at(2026, 12, 12, 1, 30), "01:30 of 'Friday' (day start 04:00) → Saturday 01:30");
eq("times", D.timeOnDay("2026-12-31", 2, 0, 4), at(2027, 1, 1, 2, 0), "over New Year");
eq("times", D.timeOnDay("2026-12-11", 1, 30, 0), at(2026, 12, 11, 1, 30), "day start 00:00 → same date");
eq("times", D.nearestTime(at(2026, 12, 11, 23, 50), 0, 10), at(2026, 12, 12, 0, 10), "nearest 00:10 after 23:50 is the next day");
eq("times", D.nearestTime(at(2026, 12, 11, 3, 50), 4, 10), at(2026, 12, 11, 4, 10), "nearest 04:10 to 03:50 is the same night");
eq("times", D.nearestTime(at(2026, 12, 11, 14, 30), 14, 0), at(2026, 12, 11, 14, 0), "half an hour earlier stays the same day");

// the linking rule (PLAN.md §4): newest open craving within linkMinutes, else an auto craving
S.replaceState({});
const M = 60 * 1000, base = at(2026, 12, 11, 14);
let k1 = E.addCraving(base), r = E.addSmoke({ at: base + 10 * M, color: "red", reason: "  boss  " });
check("link", r.linked && r.craving.id === k1.id && S.state.cravings.length === 1, "craving then smoke → one entry, linked");
eq("link", k1.smoke, { at: base + 10 * M, color: "red", reason: "boss" }, "cigarette stored on the craving, reason trimmed");
r = E.addSmoke({ at: base + 15 * M, color: "yellow" });
check("link", !r.linked && r.craving.auto === true && r.craving.at === base + 15 * M && S.state.cravings.length === 2, "a craving takes only one cigarette: the next one is auto");
S.replaceState({});
k1 = E.addCraving(base);
r = E.addSmoke({ at: base + 61 * M, color: "yellow" });
check("link", !r.linked && k1.smoke === null, "craving older than 60 min stays green; cigarette gets its own craving");
S.replaceState({});
k1 = E.addCraving(base);
r = E.addSmoke({ at: base + 60 * M, color: "yellow" });
check("link", r.linked, "exactly 60 min still links");
S.replaceState({});
k1 = E.addCraving(base); const k2 = E.addCraving(base + 5 * M);
r = E.addSmoke({ at: base + 20 * M, color: "red" });
check("link", r.craving.id === k2.id && k1.smoke === null, "several open → the newest one");
r = E.addSmoke({ at: base + 25 * M, color: "red" });
check("link", r.craving.id === k1.id, "the next cigarette takes the older open craving");
S.replaceState({});
k1 = E.addCraving(base + 30 * M);
r = E.addSmoke({ at: base + 20 * M, color: "yellow" });
check("link", !r.linked && k1.smoke === null, "a craving tapped after the cigarette's time is not linked");
S.replaceState({});
k1 = E.addCraving(base);
r = E.addSmoke({ at: base + 5 * M, color: "yellow", link: false });
check("link", !r.linked && k1.smoke === null && S.state.cravings.length === 2, "'don't link' → its own craving");
S.state.settings.linkMinutes = 10;
check("link", E.openCravingFor(base + 11 * M) === null && E.openCravingFor(base + 9 * M) === k1, "follows the link window setting");
check("link", E.isOpen(k1, base + 9 * M) && !E.isOpen(k1, base + 10 * M), "open (outlined) only inside the window");
S.state.settings.linkMinutes = 60;
// undo
S.replaceState({});
k1 = E.addCraving(base);
r = E.addSmoke({ at: base + M, color: "red" });
check("link", E.undoSmoke(r) && k1.smoke === null && S.state.cravings.length === 1, "undo of a linked cigarette → craving green again");
r = E.addSmoke({ at: base + 2 * M, color: "red", link: false });
check("link", E.undoSmoke(r) && S.state.cravings.length === 1, "undo of an auto cigarette removes its craving");
// tally
S.replaceState({ cravings: [{ id: "1", at: 1, smoke: null }, { id: "2", at: 2, smoke: { at: 2, color: "red" } }, { id: "3", at: 3, smoke: { at: 3, color: "yellow" } }, { id: "4", at: 4, smoke: { at: 4, color: "red" } }] });
eq("tally", E.tally(S.state.cravings), { cravings: 4, smoked: 3, red: 2, yellow: 1, green: 1 }, "cravings = red + yellow + green");
// edit
S.replaceState({});
k1 = E.addCraving(base);
E.updateCraving(k1.id, { smoke: { at: base + 5 * M, color: "yellow", reason: "coffee" } });
eq("edit", [k1.smoke.color, k1.smoke.reason, k1.at], ["yellow", "coffee", base], "a green craving can be marked as smoked");
E.updateCraving(k1.id, { smoke: { at: base - 5 * M, color: "red", reason: "x" } });
eq("edit", [k1.at, k1.smoke.at, k1.smoke.color], [base - 5 * M, base - 5 * M, "red"], "cigarette before its craving → craving moves back");
E.updateCraving(k1.id, { smoke: null });
check("edit", k1.smoke === null, "'resisted after all'");
const k3 = E.addCraving(base + 90 * M);
E.updateCraving(k3.id, { at: base - 90 * M });
eq("edit", S.state.cravings.map(c => c.id), [k3.id, k1.id], "re-sorted after a time change");
const gone = E.findCraving(k3.id);
check("edit", E.removeCraving(k3.id) && E.restoreCraving(gone) && !E.restoreCraving(gone) && S.state.cravings.length === 2, "delete and restore (once)");
// reason chips
S.replaceState({ cravings: [
  ["coffee", 1], ["Coffee ", 2], ["stress", 3], ["boss", 4], ["", 5], ["after  lunch", 6], ["a", 7], ["b", 8], ["c", 9], ["stress", 10]
].map(([reason, i]) => ({ id: "r" + i, at: base + i * M, smoke: { at: base + i * M, color: "yellow", reason } })) });
eq("reasons", E.recentReasons(), ["stress", "Coffee", "c", "b", "a", "after lunch"], "most used first (ignoring case and spaces), then most recent; empty skipped; 6 max");

// check-ins (M3)
const RT = mod.ratings;
eq("checkin", [RT.ratingTone("energy", 8), RT.ratingTone("energy", 3), RT.ratingTone("stress", 8), RT.ratingTone("stress", 2), RT.ratingTone("food", 10), RT.ratingTone("happiness", 5)],
  ["good", "bad", "bad", "good", "", ""], "colour follows the direction (stress: higher = worse; food: neither)");
check("checkin", S.RATINGS.every(r => r in RT.RATING_DIR), "every rating has a direction");
S.replaceState({ checkins: { "2026-12-10": { energy: 3, future: 1 } } });
const ci = RT.saveCheckin("2026-12-10", { energy: 7, stress: 11, guilt: 2.5, happiness: 9 }, "  ok  ", 5);
eq("checkin", [ci.energy, ci.future, ci.happiness, ci.note, ci.at, "stress" in ci, "guilt" in ci], [7, 1, 9, "ok", 5, false, false], "saves valid values only, keeps unknown fields, trims the note");
RT.saveCheckin("2026-12-10", {}, "");
check("checkin", !("2026-12-10" in S.state.checkins), "nothing rated and no note → removed");
RT.saveCheckin("2026-12-09", {}, "just a note");
eq("checkin", RT.ratedCount(RT.getCheckin("2026-12-09")), 0, "a note alone is kept");
eq("dates", [D.shiftKey("2026-12-31", 1), D.shiftKey("2026-03-01", -1), D.shiftKey("2026-10-25", 1)], ["2027-01-01", "2026-02-28", "2026-10-26"], "shiftKey over month/year ends and time changes");

// backups (M5)
const B = mod.backup;
check("backup", B.parseBackup("{nope") === null && B.parseBackup("[1,2]") === null && B.parseBackup('{"weeks":{}}') === null, "not JSON / not ours → refused");
const pb = B.parseBackup(JSON.stringify({ cravings: [{ id: "x", at: base }, { id: "y" }], checkins: {} }));
check("backup", pb && pb.cravings.length === 1 && pb.settings.dayStartsAt === 4, "our backup → cleaned data");
eq("backup", B.summarize(S.normalizeState({ cravings: [{ id: "1", at: at(2026, 12, 11, 2) }, { id: "2", at: at(2026, 12, 3, 12) }], checkins: { "2026-12-12": { energy: 3 } } })),
  { cravings: 2, checkins: 1, first: "2026-12-03", last: "2026-12-12" }, "summary with first/last day (after midnight → day before)");
const cur = S.normalizeState({ cravings: [{ id: "a", at: base }, { id: "b", at: base + M, smoke: { at: base + 2 * M, color: "red" } }], checkins: { "2026-12-10": { energy: 2, at: 10 }, "2026-12-11": { energy: 5, at: 50 } }, settings: { linkMinutes: 30 }, lastBackup: 99 });
const inc = S.normalizeState({ cravings: [{ id: "a", at: base, smoke: { at: base + 5 * M, color: "yellow" } }, { id: "b", at: base + M }, { id: "c", at: base + 9 * M }], checkins: { "2026-12-10": { energy: 9, at: 20 }, "2026-12-11": { energy: 1, at: 40 }, "2026-12-09": { stress: 4, at: 5 } }, settings: { linkMinutes: 90 } });
const mg = B.mergeStates(cur, inc);
eq("merge", mg.cravings.map(c => c.id), ["a", "b", "c"], "union by id, sorted");
eq("merge", [mg.cravings[0].smoke && mg.cravings[0].smoke.color, mg.cravings[1].smoke && mg.cravings[1].smoke.color], ["yellow", "red"], "newer version of the same entry wins (here: the one with the later cigarette)");
eq("merge", [mg.checkins["2026-12-10"].energy, mg.checkins["2026-12-11"].energy, mg.checkins["2026-12-09"].stress], [9, 5, 4], "check-ins: newer 'at' wins, new days added");
eq("merge", [mg.settings.linkMinutes, mg.lastBackup], [30, 99], "this phone's settings and backup date kept");
const ed = S.normalizeState({ cravings: [{ id: "a", at: base, smoke: null, edited: base + 60 * M }] });
eq("merge", B.mergeStates(inc, ed).cravings[0].smoke, null, "an entry edited later ('resisted after all') wins over an older cigarette");
eq("merge", JSON.stringify(B.mergeStates(cur, cur)), JSON.stringify(S.normalizeState(cur)), "merging with itself changes nothing");
eq("csv", ["plain", "a,b", 'say "hi"', "=SUM(A1)", "-5", "@x", "line\nbreak", null].map(B.csvField), ["plain", '"a,b"', '"say ""hi"""', "'=SUM(A1)", "'-5", "'@x", '"line\nbreak"', ""], "CSV escaping, formulas defused");
const csvS = S.normalizeState({ cravings: [{ id: "a", at: at(2026, 12, 11, 1, 5), smoke: { at: at(2026, 12, 11, 1, 20), color: "red", reason: "kafa, posao" }, auto: false }, { id: "b", at: at(2026, 12, 11, 9) }], checkins: { "2026-12-10": { energy: 3, note: "ok" } } });
const lines = B.cravingsCsv(csvS).replace(/^\ufeff/, "").trim().split("\r\n");
eq("csv", lines, ["day,craving_time,outcome,smoked_time,reason,without_craving_tap,how_good", '2026-12-10,01:05,red,01:20,"kafa, posao",no,', "2026-12-11,09:00,resisted,,,no,"], "entries CSV (after midnight → day before)");
eq("csv", B.checkinsCsv(csvS).replace(/^\ufeff/, "").trim().split("\r\n")[1], "2026-12-10,3,,,,,,,,ok", "check-ins CSV, skipped = empty");
check("csv", B.cravingsCsv(csvS).startsWith("\ufeff"), "starts with a BOM so Excel reads č/ž");
const D7 = 7 * B.DAY, nowR = base + 30 * B.DAY;
check("remind", !B.needsBackupReminder(S.normalizeState({}), nowR), "no data → no reminder");
check("remind", !B.needsBackupReminder(S.normalizeState({ cravings: [{ id: "a", at: nowR - 2 * B.DAY }] }), nowR), "first entry 2 days ago → not yet");
check("remind", B.needsBackupReminder(S.normalizeState({ cravings: [{ id: "a", at: nowR - D7 }] }), nowR), "first entry 7 days ago, never backed up → remind");
check("remind", !B.needsBackupReminder(S.normalizeState({ cravings: [{ id: "a", at: nowR - 20 * B.DAY }], lastBackup: nowR - 10 * B.DAY }), nowR), "nothing new since the backup → no reminder");
check("remind", B.needsBackupReminder(S.normalizeState({ cravings: [{ id: "a", at: nowR - B.DAY }], lastBackup: nowR - 8 * B.DAY }), nowR), "new data and backup 8 days old → remind");
check("remind", !B.needsBackupReminder(S.normalizeState({ cravings: [{ id: "a", at: nowR - B.DAY }], lastBackup: nowR - 8 * B.DAY, backupSnooze: nowR + 1000 }), nowR), "'Later' snoozes it");
check("repair", S.normalizeState({ cravings: [{ id: "a", at: 5, edited: "x" }] }).cravings[0].edited === undefined, "bad 'edited' dropped");

// week statistics (M6) — a hand-counted test week: Mon 7 – Sun 13 Dec 2026
const ST = mod.stats;
eq("week", [ST.mondayOf("2026-12-07"), ST.mondayOf("2026-12-13"), ST.mondayOf("2026-12-14"), ST.mondayOf("2027-01-01")], ["2026-12-07", "2026-12-07", "2026-12-14", "2026-12-28"], "Monday of the week");
eq("week", ST.weekDays("2026-12-28"), ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"], "7 days over New Year");
const sm = (id, d, h, color, reason, mi = 0) => ({ id, at: at(2026, 12, d, h, mi), smoke: color ? { at: at(2026, 12, d, h, mi + 5), color, reason: reason || "" } : null });
S.replaceState({ cravings: [
  sm("p1", 6, 20, "red", "prev week"),                                        // Sunday before → last week
  sm("1", 7, 9, "red", "Coffee"), sm("2", 7, 10, null), sm("3", 7, 14, "yellow", "coffee "),
  sm("4", 8, 2, "yellow", "party"),                                           // Tue 02:00 → counts for Monday
  sm("5", 9, 9, null), sm("6", 9, 9, "yellow", "stress", 30),
  sm("7", 13, 23, "red", "stress"),
  sm("n1", 14, 9, "yellow")                                                   // next Monday
], checkins: { "2026-12-07": { stress: 8, energy: 4 }, "2026-12-09": { stress: 6 }, "2026-12-14": { stress: 1 } } });
const W = ST.weekStats("2026-12-07", "2026-12-13");
eq("week", [W.cravings, W.smoked, W.red, W.yellow, W.green], [7, 5, 2, 3, 2], "totals (cravings = red + yellow + green)");
eq("week", W.resistRate, 2 / 7, "resist rate");
eq("week", W.perDayAvg, 5 / 7, "cigarettes per day");
eq("week", W.perDay.map(d => d.red + d.yellow + d.green), [4, 0, 2, 0, 0, 0, 1], "per day (after midnight → day before)");
eq("week", W.perDay[0], { key: "2026-12-07", future: false, red: 1, yellow: 2, green: 1 }, "Monday's split");
eq("week", [W.hours[9], W.hours[2]], [{ red: 1, yellow: 1, green: 1 }, { red: 0, yellow: 1, green: 0 }], "per hour of the clock");
eq("week", W.reasons.map(r => [r.text, r.n, r.red, r.yellow]), [["stress", 2, 1, 1], ["coffee", 2, 1, 1], ["party", 1, 0, 1]], "top reasons grouped, ties → most recent first, latest spelling");
eq("week", W.longestGap, at(2026, 12, 13, 23, 5) - at(2026, 12, 9, 9, 35), "longest time between cigarettes");
eq("week", [W.ratings.stress, W.ratings.energy, W.ratings.guilt], [{ avg: 7, n: 2 }, { avg: 4, n: 1 }, { avg: null, n: 0 }], "check-in averages");
eq("week", [W.checkinDays, W.hasData], [2, true], "check-in days");
const Wnow = ST.weekStats("2026-12-07", "2026-12-09");
eq("week", [Wnow.perDayAvg, Wnow.perDay.filter(d => d.future).length], [5 / 3, 4], "this week so far: average over the days so far");
const Wempty = ST.weekStats("2026-11-02", "2026-12-13");
eq("week", [Wempty.cravings, Wempty.resistRate, Wempty.perDayAvg, Wempty.longestGap, Wempty.hasData], [0, null, 0, null, false], "empty week");
eq("week", [ST.delta(5, 3), ST.delta(null, 3), ST.delta(2, null)], [2, null, null], "change vs last week");

// links between ratings and smoking (M7)
eq("spearman", ST.ranks([10, 20, 20, 30]), [1, 2.5, 2.5, 4], "ties share their average rank");
eq("spearman", ST.spearman([1, 2, 3, 4, 5], [2, 4, 6, 8, 10]), 1, "same order → 1");
eq("spearman", ST.spearman([1, 2, 3, 4, 5], [9, 7, 5, 3, 1]), -1, "opposite order → −1");
eq("spearman", ST.spearman([1, 2, 3, 4, 5], [1, 4, 9, 16, 25]), 1, "monotone but not straight → still 1 (rank-based)");
const rhoTies = ST.spearman([1, 2, 2, 3], [1, 2, 3, 4]);
check("spearman", Math.abs(rhoTies - 0.9486832980505138) < 1e-9, "with ties = Pearson of the ranks (0.9487), got " + rhoTies);
eq("spearman", [ST.spearman([1, 2], [2, 1]), ST.spearman([3, 3, 3, 3], [1, 2, 3, 4])], [null, null], "too few pairs or no variation → null");
eq("spearman", [0, 0.19, -0.2, 0.39, 0.4, -0.59, 0.6, -1, null].map(ST.strength), ["none", "none", "weak", "weak", "moderate", "moderate", "strong", "strong", null], "strength thresholds by |rho|");
// 8 days: stress goes up with cigarettes; one day without check-in and one outside the window
S.replaceState({});
const cig = (key, n) => { for (let i = 0; i < n; i++) S.state.cravings.push({ id: key + i, at: D.timeOnDay(key, 12, i, 4), smoke: { at: D.timeOnDay(key, 12, i, 4), color: "yellow", reason: "" }, auto: false }); };
const days8 = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07", "2026-12-08"];
const stressV = [2, 3, 4, 5, 7, 8, 9, 10], cigs = [1, 2, 2, 4, 6, 7, 9, 9];
days8.forEach((k, i) => { cig(k, cigs[i]); S.state.checkins[k] = { stress: stressV[i], helped: 10 - i, happiness: i < 4 ? 3 : 6 }; });
cig("2026-12-09", 20);                          // no check-in → not used
S.state.checkins["2026-10-01"] = { stress: 1 }; // outside a 28-day window
S.state.cravings.sort((a, b) => a.at - b.at);
const LD = ST.linkDays("2026-12-10", 28);
eq("links", LD.map(d => d.key), days8, "days with a check-in inside the window");
eq("links", ST.linkDays("2026-12-10", 0).length, 9, "'all' includes older days");
eq("links", [LD[0].smoked, LD[7].smoked, LD[0].resist], [1, 9, 0], "cigarettes and resist share per day");
const SL = ST.ratingLink(LD, "stress");
eq("links", [SL.n, SL.strength, SL.rho > 0.95], [8, "strong", true], "stress: strong positive link");
eq("links", [SL.hi, SL.lo], [{ avg: 31 / 4, n: 4 }, { avg: 5 / 3, n: 3 }], "high (7–10) vs low (1–4) day averages (5 is in neither)");
eq("links", ST.ratingLink(LD.slice(0, 6), "stress").rho, null, "fewer than 7 days → no strength");
eq("links", ST.ratingLink(LD, "guilt").n, 0, "a rating never given → no points");
const HL = ST.helpedLink(LD, "stress");
check("links", HL.n === 8 && HL.rho < -0.95 && HL.strength === "strong", "helped vs stress: strong negative here");
const HH = ST.helpedLink(LD, "happiness");
check("links", HH.rho < 0 && HH.strength !== "none", "helped vs happiness computed");

// how good a cigarette was (smoke.enjoy, optional 1–10)
{
  const N = S.normalizeState({ cravings: [
    { id: "a", at: 5000, smoke: { at: 5000, color: "red", reason: "", enjoy: 7 } },
    { id: "b", at: 6000, smoke: { at: 6000, color: "yellow", reason: "", enjoy: "4" } },
    { id: "c", at: 7000, smoke: { at: 7000, color: "yellow", reason: "", enjoy: 11 } },
    { id: "d", at: 8000, smoke: { at: 8000, color: "yellow", reason: "", enjoy: 2.5 } },
    { id: "e", at: 9000, smoke: { at: 9000, color: "yellow", reason: "" } }] });
  eq("enjoy", N.cravings.map(c => c.smoke.enjoy), [7, 4, undefined, undefined, undefined], "kept if 1–10 whole number, else dropped");
  check("enjoy", !("enjoy" in N.cravings[4].smoke), "no rating → no field");
  S.replaceState({});
  const r1 = E.addSmoke({ at: Date.now() - 60000, color: "red", enjoy: 8, link: false });
  const r2 = E.addSmoke({ at: Date.now() - 30000, color: "yellow", enjoy: null, link: false });
  eq("enjoy", [r1.craving.smoke.enjoy, "enjoy" in r2.craving.smoke], [8, false], "addSmoke saves it only when given");
  E.updateCraving(r1.craving.id, { smoke: { at: r1.craving.smoke.at, color: "red", reason: "", enjoy: null } });
  check("enjoy", !("enjoy" in E.findCraving(r1.craving.id).smoke), "editing can clear it");
  E.updateCraving(r2.craving.id, { smoke: { at: r2.craving.smoke.at, color: "yellow", reason: "", enjoy: 3 } });
  eq("enjoy", E.findCraving(r2.craving.id).smoke.enjoy, 3, "editing can set it");
  const csvLine = B.cravingsCsv(S.state).replace(/^\ufeff/, "").trim().split("\r\n")[2];
  check("enjoy", csvLine.endsWith(",yes,3"), "CSV how_good column: " + csvLine);
  // week averages: all / red / yellow, unrated ones left out
  S.replaceState({});
  const mk = (id, day, color, enjoy) => S.state.cravings.push({ id, at: D.timeOnDay(day, 12, 0, 4), smoke: Object.assign({ at: D.timeOnDay(day, 12, 0, 4), color, reason: "" }, enjoy ? { enjoy } : {}), auto: true });
  mk("w1", "2026-12-07", "red", 9); mk("w2", "2026-12-08", "red", 7); mk("w3", "2026-12-09", "yellow", 2); mk("w4", "2026-12-10", "yellow", null);
  mk("w5", "2026-12-01", "yellow", 5); // last week
  S.state.cravings.sort((a, b) => a.at - b.at);
  const WE = ST.weekStats("2026-12-07", "2026-12-13").enjoy;
  eq("enjoy", [WE.avg, WE.n, WE.red, WE.yellow], [6, 3, { avg: 8, n: 2 }, { avg: 2, n: 1 }], "week: average of rated ones, split red / yellow");
  eq("enjoy", ST.weekStats("2026-11-30", "2026-12-13").enjoy.avg, 5, "other weeks separate");
}

// ---------------------------------------------------------------- summary
console.log("\n" + (failures ? "✗ " + failures + " problem(s), " : "✓ all good, ") + passes + " checks passed.");
process.exit(failures ? 1 : 0);
