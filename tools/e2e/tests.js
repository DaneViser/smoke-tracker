// Browser test scenarios — run inside headless Chrome by tools/e2e.js (see runner.html).
// Each test boots the real app in a 375×812 frame with prepared saved data, acts like a user,
// and checks the result. After EVERY test we also check: no JavaScript errors and no sideways scrolling.

const LANG_KEY = "smoketracker.lang", THEME_KEY = "smoketracker.theme";
const frame = document.getElementById("app");
const report = (type, data) => fetch("/__report", { method: "POST", body: JSON.stringify(Object.assign({ type }, data)) });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg); }
function assertEq(got, want, msg) { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(msg + ": got " + JSON.stringify(got) + ", want " + JSON.stringify(want)); }

// ---------- helpers ----------
let app; // current app context
async function boot({ lang = "en", storage = {}, reopen = false } = {}) {
  if (!reopen) localStorage.clear(); // reopen: keep everything, like closing and reopening the app
  if (lang) localStorage.setItem(LANG_KEY, lang);
  for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v);
  frame.src = "/?e2e=" + Date.now();
  await new Promise(r => { frame.onload = r; });
  const w = frame.contentWindow;
  const errors = [];
  w.addEventListener("error", e => errors.push(e.message));
  w.addEventListener("unhandledrejection", e => errors.push("unhandled promise: " + (e.reason && e.reason.message || e.reason)));
  for (let i = 0; i < 100 && !(w.__smoke && w.__smoke.ready); i++) await sleep(50);
  assert(w.__smoke && w.__smoke.ready, "app did not finish starting (startup crashed?)");
  w.navigator.vibrate = () => true;
  const d = w.document;
  app = {
    w, d, errors,
    $: id => d.getElementById(id),
    q: s => d.querySelector(s), qa: s => [...d.querySelectorAll(s)],
    click(el) { assert(el, "element to click not found"); el.click(); },
    key(k, el) { (el || d).dispatchEvent(new w.KeyboardEvent("keydown", { key: k, bubbles: true })); },
    shown: id => d.getElementById(id).classList.contains("show"),
    visible: id => !d.getElementById(id).hidden,
    text: el => (el ? el.textContent : "")
  };
  return app;
}
function noSideScroll(where) {
  const de = app.d.documentElement;
  assert(de.scrollWidth <= app.w.innerWidth + 1, "page scrolls sideways (" + de.scrollWidth + "px > " + app.w.innerWidth + "px) " + where);
}
const tab = name => app.q('#tabbar [data-tab="' + name + '"]');

// =====================================================================================
// M0: skeleton
// =====================================================================================
test("starts on Today with a zero counter and today's date", async () => {
  await boot();
  assert(app.visible("tabToday") && !app.visible("tabWeek") && !app.visible("tabHistory"), "only Today is shown");
  assertEq(app.text(app.$("cravingCount")), "0", "counter");
  assertEq(app.text(app.$("cravingLabel")), "cravings today", "counter label");
  assert(app.text(app.$("todayDate")).length > 5, "today's date in the header");
  assert(/Smoke/.test(app.text(app.q("h1"))), "English title");
  assert(app.q("#settingsBtn svg") && app.qa("#tabbar svg").length === 3, "icons drawn");
});

test("tab bar switches between Today, Week and History", async () => {
  await boot();
  app.click(tab("week"));
  assert(app.visible("tabWeek") && !app.visible("tabToday"), "Week shown");
  assert(tab("week").classList.contains("on") && tab("week").getAttribute("aria-current") === "page", "Week tab marked");
  assert(/weekly statistics/.test(app.text(app.$("tabWeek"))), "Week empty state");
  noSideScroll("(week)");
  app.click(tab("history"));
  assert(app.visible("tabHistory") && !app.visible("tabWeek"), "History shown");
  assert(/No entries yet/.test(app.text(app.$("tabHistory"))), "History empty state");
  app.click(tab("today"));
  assert(app.visible("tabToday") && !tab("history").classList.contains("on"), "back to Today");
});

test("settings: switch to Serbian and back, the choice is remembered", async () => {
  await boot();
  app.click(app.$("settingsBtn"));
  assert(app.shown("settings"), "settings open");
  assert(app.q('#langSeg [data-lang="en"]').classList.contains("on"), "English marked");
  assert(/Version /.test(app.text(app.$("versionLine"))), "version shown");
  app.click(app.q('#langSeg [data-lang="sr"]'));
  assertEq(app.w.localStorage.getItem(LANG_KEY), "sr", "saved");
  assertEq(app.text(app.$("settingsTitle")), "Podešavanja", "sheet in Serbian");
  assertEq(app.text(app.$("cravingLabel")), "želja danas", "Today in Serbian");
  assert(/Dnevnik/.test(app.text(app.q("h1"))) && app.d.documentElement.lang === "sr-Latn", "title and page language");
  assert(app.q('#langSeg [data-lang="sr"]').classList.contains("on"), "Serbian marked");
  await boot({ lang: null, reopen: true });
  assertEq(app.text(app.q('#tabbar [data-tab="week"] span')), "Nedelja", "still Serbian after reopening");
  app.click(app.$("settingsBtn"));
  app.click(app.q('#langSeg [data-lang="en"]'));
  assertEq(app.text(app.q('#tabbar [data-tab="week"] span')), "Week", "back to English");
});

test("settings: theme auto / dark / light", async () => {
  await boot();
  const root = app.d.documentElement;
  app.click(app.$("settingsBtn"));
  assert(app.q('#themeSeg [data-theme="auto"]').classList.contains("on"), "auto by default");
  app.click(app.q('#themeSeg [data-theme="dark"]'));
  assertEq(root.getAttribute("data-theme"), "dark", "dark applied");
  assertEq(app.w.localStorage.getItem(THEME_KEY), "dark", "dark saved");
  assertEq(app.w.getComputedStyle(app.d.body).backgroundColor, "rgb(17, 20, 19)", "dark background");
  await boot({ reopen: true });
  assertEq(app.d.documentElement.getAttribute("data-theme"), "dark", "dark kept after reopening");
  app.click(app.$("settingsBtn"));
  app.click(app.q('#themeSeg [data-theme="light"]'));
  assertEq(app.w.getComputedStyle(app.d.body).backgroundColor, "rgb(243, 244, 242)", "light background");
  app.click(app.q('#themeSeg [data-theme="auto"]'));
  assert(!app.d.documentElement.hasAttribute("data-theme") && app.w.localStorage.getItem(THEME_KEY) === null, "auto clears it");
});

test("settings closes with X, the backdrop and Escape", async () => {
  await boot();
  app.click(app.$("settingsBtn"));
  app.click(app.$("settingsClose"));
  assert(!app.shown("settings") && !app.d.body.classList.contains("modal-open"), "X closes");
  app.click(app.$("settingsBtn"));
  app.$("settings").dispatchEvent(new app.w.MouseEvent("click", { bubbles: true }));
  assert(!app.shown("settings"), "backdrop closes");
  app.click(app.$("settingsBtn"));
  app.click(app.q("#settings .sheet"));
  assert(app.shown("settings"), "a tap inside the sheet keeps it open");
  app.key("Escape");
  assert(!app.shown("settings"), "Escape closes");
});

test("phone language decides the first language; nonsense saved values are ignored", async () => {
  await boot({ lang: null, storage: { [LANG_KEY]: "klingon", [THEME_KEY]: "purple" } });
  assert(["Today", "Danas"].includes(app.text(app.q('#tabbar [data-tab="today"] span'))), "falls back to a real language");
  assert(!app.d.documentElement.hasAttribute("data-theme"), "unknown theme = auto");
});

test("install files: manifest and icons load", async () => {
  await boot();
  const m = await (await fetch("/manifest.webmanifest")).json();
  assertEq(m.display, "standalone", "standalone app");
  for (const ic of m.icons) {
    const r = await fetch("/" + ic.src);
    assert(r.ok && r.headers.get("content-type") === "image/png", ic.src + " loads as PNG");
  }
  assert((await fetch("/apple-touch-icon.png")).ok, "apple-touch-icon loads");
});

// =====================================================================================
// run
// =====================================================================================
for (const t of tests) {
  const t0 = performance.now();
  try {
    await t.fn();
    if (app) {
      assert(app.errors.length === 0, "JavaScript errors: " + app.errors.join(" | "));
      noSideScroll("(end of test)");
    }
    await report("pass", { name: t.name, ms: Math.round(performance.now() - t0) });
  } catch (e) {
    await report("fail", { name: t.name, error: (e && e.message) + (app && app.errors.length ? "\nJS errors: " + app.errors.join(" | ") : "") });
  }
  app = null;
}
localStorage.clear();
await report("done", {});
