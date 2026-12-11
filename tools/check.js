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

// ---------------------------------------------------------------- summary
console.log("\n" + (failures ? "✗ " + failures + " problem(s), " : "✓ all good, ") + passes + " checks passed.");
process.exit(failures ? 1 : 0);
