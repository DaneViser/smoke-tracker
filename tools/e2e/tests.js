// Browser test scenarios — run inside headless Chrome by tools/e2e.js (see runner.html).
// Each test boots the real app in a 375×812 frame with prepared saved data, acts like a user,
// and checks the result. After EVERY test we also check: no JavaScript errors and no sideways scrolling.

const KEY = "smoketracker.v1", LANG_KEY = "smoketracker.lang", THEME_KEY = "smoketracker.theme";
const frame = document.getElementById("app");
const report = (type, data) => fetch("/__report", { method: "POST", body: JSON.stringify(Object.assign({ type }, data)) });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg); }
function assertEq(got, want, msg) { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(msg + ": got " + JSON.stringify(got) + ", want " + JSON.stringify(want)); }

// ---------- helpers ----------
let app; // current app context
// welcome: true = a real first visit (the welcome cards show); otherwise the cards count as already seen.
async function boot({ lang = "en", storage = {}, data, rawState, reopen = false, welcome = false } = {}) {
  if (!reopen) localStorage.clear(); // reopen: keep everything, like closing and reopening the app
  if (lang) localStorage.setItem(LANG_KEY, lang);
  for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v);
  if (data !== undefined) localStorage.setItem(KEY, JSON.stringify(Object.assign({ onboarded: !welcome }, data)));
  else if (!reopen && rawState === undefined && !welcome) localStorage.setItem(KEY, JSON.stringify({ onboarded: true }));
  if (rawState !== undefined) localStorage.setItem(KEY, rawState);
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
    stored: () => JSON.parse(w.localStorage.getItem(KEY) || "null"),
    count: () => d.getElementById("cravingCount").textContent,
    text: el => (el ? el.textContent : "")
  };
  return app;
}
function noSideScroll(where) {
  const de = app.d.documentElement;
  assert(de.scrollWidth <= app.w.innerWidth + 1, "page scrolls sideways (" + de.scrollWidth + "px > " + app.w.innerWidth + "px) " + where);
}
const tab = name => app.q('#tabbar [data-tab="' + name + '"]');
// Same rule as the app (js/dates.js): before the day-start hour it still counts for the day before.
const keyOf = (ms, start) => { const d = new Date(ms); if (d.getHours() < start) d.setDate(d.getDate() - 1); return d.toDateString(); };
const todayAt = (h, m = 0, plusDays = 0) => { const d = new Date(); d.setDate(d.getDate() + plusDays); d.setHours(h, m, 0, 0); return d.getTime(); };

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
// M1: craving button, saved data
// =====================================================================================
test("'I want one' counts, survives reopening, and the last tap can be undone", async () => {
  await boot();
  assert(app.visible("wantHint"), "hint shown before the first tap");
  for (let i = 0; i < 3; i++) app.click(app.$("wantBtn"));
  assertEq(app.count(), "3", "counter");
  assertEq(app.text(app.$("cravingLabel")), "cravings today", "label");
  assert(/^Last one at \d\d:\d\d$/.test(app.text(app.$("lastCraving"))), "time of the last one: " + app.text(app.$("lastCraving")));
  assert(!app.visible("wantHint"), "hint hidden once something is logged");
  const s = app.stored();
  assertEq(s.cravings.length, 3, "3 saved");
  assert(s.cravings.every(c => c.smoke === null && c.auto === false && c.id && Math.abs(c.at - Date.now()) < 60000), "saved as green cravings, now");
  assert(app.$("toast").classList.contains("show") && app.q(".toast-undo"), "toast with Undo showing");
  assert(/Craving counted/.test(app.text(app.$("toast"))), "toast text");
  app.click(app.q(".toast-undo"));
  assertEq(app.count(), "2", "undo removes one");
  assertEq(app.stored().cravings.length, 2, "undo saved");
  assert(/Undone/.test(app.text(app.$("toast"))) && !app.q(".toast-undo"), "says it's undone, no second undo");
  await boot({ reopen: true, lang: null });
  assertEq(app.count(), "2", "still 2 after reopening");
});

test("Serbian counter uses the right plural", async () => {
  await boot({ lang: "sr" });
  app.click(app.$("wantBtn"));
  assertEq(app.text(app.$("cravingLabel")), "želja danas", "1");
  app.click(app.$("wantBtn")); app.click(app.$("wantBtn"));
  assertEq(app.text(app.$("cravingLabel")), "želje danas", "3");
  app.click(app.$("wantBtn")); app.click(app.$("wantBtn"));
  assertEq(app.text(app.$("cravingLabel")), "želja danas", "5");
  assert(/^Poslednja u \d\d:\d\d$/.test(app.text(app.$("lastCraving"))), "Serbian time line");
  assert(/Želja zapisana/.test(app.text(app.$("toast"))) && app.text(app.q(".toast-undo")) === "Poništi", "Serbian toast");
});

test("after midnight counts for the day before, following the 'new day starts at' setting", async () => {
  const times = [todayAt(12, 0, -1), todayAt(23, 30, -1), todayAt(1, 30), todayAt(3, 59), todayAt(4, 0), todayAt(12, 0)];
  const cravings = times.map((at, i) => ({ id: "c" + i, at, smoke: null, auto: false }));
  const expect = start => String(times.filter(ms => keyOf(ms, start) === keyOf(Date.now(), start)).length);
  await boot({ data: { cravings } });
  assertEq(app.count(), expect(4), "day starts at 04:00 (default)");
  app.click(app.$("settingsBtn"));
  assertEq(app.$("dayStart").value, "4", "setting shows 04:00");
  assertEq(app.qa("#dayStart option").length, 7, "00:00 to 06:00");
  app.$("dayStart").value = "0"; app.$("dayStart").dispatchEvent(new app.w.Event("change", { bubbles: true }));
  assertEq(app.stored().settings.dayStartsAt, 0, "setting saved");
  assertEq(app.count(), expect(0), "day starts at midnight");
  await boot({ data: { cravings, settings: { dayStartsAt: 9 } } });
  app.click(app.$("settingsBtn"));
  assertEq(app.$("dayStart").value, "9", "an unusual saved hour is still shown");
});

test("broken saved data: the app still starts and keeps a copy", async () => {
  await boot({ rawState: "{not json" });
  assertEq(app.count(), "0", "starts empty");
  assert(/couldn't be read/.test(app.text(app.$("toast"))), "says so");
  const copies = Object.keys(app.w.localStorage).filter(k => k.startsWith(KEY + ".corrupt-"));
  assertEq(copies.length, 1, "copy kept");
  assertEq(app.w.localStorage.getItem(copies[0]), "{not json", "copy is the original text");
  app.click(app.$("wantBtn"));
  assertEq(app.stored().cravings.length, 1, "new taps are saved normally");
  await boot({ rawState: JSON.stringify({ cravings: "lots", settings: [], checkins: 5 }) });
  assertEq(app.count(), "0", "wrong shapes are repaired");
  assert(!app.$("toast").classList.contains("show"), "no warning for repairable data");
  await boot({ rawState: "null" });
  assertEq(app.count(), "0", "null is fine");
});

test("when the phone refuses to save, it says so instead of 'counted'", async () => {
  await boot();
  app.w.Storage.prototype.setItem = function () { throw new Error("QuotaExceededError"); };
  app.click(app.$("wantBtn"));
  assert(/Couldn't save/.test(app.text(app.$("toast"))), "warning shown: " + app.text(app.$("toast")));
  assert(!app.q(".toast-undo"), "no undo for an unsaved tap");
  app.click(app.$("wantBtn"));
  assert(/Couldn't save/.test(app.text(app.$("toast"))), "warns again on the next tap");
});

// =====================================================================================
// M2: "I smoked", linking, dots, edit
// =====================================================================================
const MIN = 60 * 1000;
const hhmm = ms => { const d = new Date(ms); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };
const setInput = (el, v, type = "input") => { el.value = v; el.dispatchEvent(new app.w.Event(type, { bubbles: true })); };
const smoke = (color, at, reason = "") => ({ at, color, reason });
// Near the day-start hour "a few minutes ago" can belong to the day before; those checks are skipped then.
const nearDayStart = () => { const d = new Date(); return d.getHours() === 4 && d.getMinutes() < 40; };

test("craving, then 'I smoked' Red: one red entry, linked, and Undo makes it green again", async () => {
  await boot();
  app.click(app.$("wantBtn"));
  app.click(app.$("smokedBtn"));
  assert(app.shown("smokeSheet"), "sheet open");
  assert(app.visible("smokeLinkLine") && app.$("smokeLink").checked, "offers to link");
  assert(/^Counts for your craving at \d\d:\d\d$/.test(app.text(app.$("smokeLinkText"))), "link text: " + app.text(app.$("smokeLinkText")));
  assertEq(app.$("smokeTime").value, hhmm(Date.now()), "time defaults to now");
  assert(!app.visible("reasonChips"), "no chips before any reason was written");
  app.$("smokeReason").value = "fight with landlord";
  app.click(app.$("smokeRed"));
  assert(!app.shown("smokeSheet"), "sheet closes on Red");
  assertEq(app.count(), "1", "still one craving");
  assertEq(app.text(app.$("cravingSplit")), "1 smoked (1 red) · 0 resisted", "split line");
  const s = app.stored();
  assertEq(s.cravings.length, 1, "one entry");
  assertEq([s.cravings[0].smoke.color, s.cravings[0].smoke.reason, s.cravings[0].auto], ["red", "fight with landlord", false], "saved on the craving");
  assert(/Craving at \d\d:\d\d → smoked/.test(app.text(app.$("toast"))), "toast says which craving");
  assert(app.q("#dots .dot.red svg") && app.qa("#dots .dot").length === 1, "a red dot with its icon");
  assert(/fight with landlord/.test(app.q("#dots .dot").getAttribute("aria-label")), "dot label has the reason");
  assert(/serious/.test(app.text(app.$("dotsLegend"))), "legend explains the mark");
  app.click(app.q(".toast-undo"));
  const after = app.stored();
  assert(after.cravings.length === 1 && after.cravings[0].smoke === null, "undo: craving green again");
  assert(app.q("#dots .dot.open"), "back to an open (outlined) craving");
  assert(/still open/.test(app.text(app.$("dotsLegend"))), "legend: still open");
});

test("'I smoked' with no craving tap counts both; a craving older than 60 min stays green", async () => {
  const old = Date.now() - 90 * MIN;
  await boot({ data: { cravings: [{ id: "old", at: old, smoke: null, auto: false }] } });
  if (keyOf(old, 4) === keyOf(Date.now(), 4)) assert(app.q('#dots .dot.green[data-id="old"]'), "old craving is solid green");
  app.click(app.$("smokedBtn"));
  assert(!app.visible("smokeLinkLine") && app.visible("smokeNoLink"), "nothing to link to");
  assert(/also counts as one/.test(app.text(app.$("smokeNoLink"))), "explains it counts as a craving too");
  app.click(app.$("smokeYellow"));
  const s = app.stored();
  assertEq(s.cravings.length, 2, "a new craving was added");
  const neu = s.cravings.find(c => c.id !== "old");
  assert(neu.auto === true && neu.smoke.color === "yellow" && neu.smoke.at === neu.at, "auto craving, yellow, same time");
  assertEq(s.cravings.find(c => c.id === "old").smoke, null, "old craving untouched");
  assert(/Cigarette counted/.test(app.text(app.$("toast"))), "toast");
  app.click(app.q(".toast-undo"));
  assertEq(app.stored().cravings.length, 1, "undo removes the auto craving");
});

test("reason chips: most used first, one tap fills the reason", async () => {
  const t0 = Date.now() - 3 * 24 * 60 * MIN;
  const cravings = ["coffee", "Coffee", "stress", "after lunch", "coffee"].map((r, i) => ({ id: "p" + i, at: t0 + i * MIN, smoke: smoke("yellow", t0 + i * MIN, r) }));
  await boot({ data: { cravings } });
  app.click(app.$("smokedBtn"));
  assertEq(app.qa("#reasonChips .chip").map(b => b.textContent), ["coffee", "after lunch", "stress"], "chips");
  app.click(app.qa("#reasonChips .chip")[1]);
  assertEq(app.$("smokeReason").value, "after lunch", "filled");
  app.click(app.$("smokeYellow"));
  assertEq(app.stored().cravings.pop().smoke.reason, "after lunch", "saved with the reason");
  app.click(app.$("smokedBtn"));
  assertEq(app.$("smokeReason").value, "", "the sheet starts empty next time");
  app.$("smokeReason").value = "<b>x</b>";
  app.click(app.$("smokeRed"));
  app.click(app.$("smokedBtn"));
  assert(app.qa("#reasonChips .chip").some(b => b.textContent === "<b>x</b>") && !app.q("#reasonChips b"), "typed text is shown as text, never as HTML");
});

test("earlier time, 'don't link', and a time in the future", async () => {
  if (nearDayStart()) return;
  const k = Date.now() - 30 * MIN;
  await boot({ data: { cravings: [{ id: "k", at: k, smoke: null, auto: false }] } });
  app.click(app.$("smokedBtn"));
  assert(app.visible("smokeLinkLine"), "links to the craving from 30 min ago");
  setInput(app.$("smokeTime"), hhmm(k - 10 * MIN));
  assert(!app.visible("smokeLinkLine"), "a cigarette before the craving can't link to it");
  setInput(app.$("smokeTime"), hhmm(k + 5 * MIN));
  assert(app.visible("smokeLinkLine"), "5 min after the craving links again");
  app.$("smokeLink").checked = false;
  app.click(app.$("smokeYellow"));
  let s = app.stored();
  assertEq(s.cravings.length, 2, "don't link → its own craving");
  assert(s.cravings.find(c => c.id === "k").smoke === null, "craving stays green");
  const a = s.cravings.find(c => c.auto);
  assertEq(hhmm(a.smoke.at), hhmm(k + 5 * MIN), "logged at the typed time");
  if (new Date().getHours() < 23) {
    app.click(app.$("smokedBtn"));
    setInput(app.$("smokeTime"), hhmm(Date.now() + 30 * MIN));
    app.click(app.$("smokeRed"));
    assert(app.shown("smokeSheet") && /hasn't come yet/.test(app.text(app.$("toast"))), "future time refused, sheet stays open");
    assertEq(app.stored().cravings.length, 2, "nothing saved");
  }
});

test("tap a dot to edit: colour, reason, time, 'resisted after all', and delete with Undo", async () => {
  if (nearDayStart()) return;
  const k = Date.now() - 40 * MIN;
  await boot({ data: { cravings: [{ id: "k", at: k, smoke: smoke("yellow", k + 5 * MIN, "coffee"), auto: false }] } });
  app.click(app.q('#dots .dot[data-id="k"]'));
  assert(app.shown("entrySheet"), "edit sheet open");
  assertEq(app.text(app.$("entryTitle")), "Craving at " + hhmm(k), "title");
  assert(app.q('#entryOutcome [data-outcome="yellow"]').classList.contains("on"), "yellow marked");
  assertEq([app.$("entryAt").value, app.$("entrySmokeAt").value, app.$("entryReason").value], [hhmm(k), hhmm(k + 5 * MIN), "coffee"], "fields filled");
  assert(app.visible("entrySmokeAtField") && app.visible("entryReasonField") && !app.visible("entryAuto"), "cigarette fields shown");
  app.click(app.q('#entryOutcome [data-outcome="red"]'));
  app.$("entryReason").value = "bad news";
  setInput(app.$("entrySmokeAt"), hhmm(k + 15 * MIN), "change");
  app.click(app.$("entrySave"));
  assert(!app.shown("entrySheet") && /Saved/.test(app.text(app.$("toast"))), "saved");
  let c = app.stored().cravings[0];
  assertEq([c.at, c.smoke.color, c.smoke.reason, hhmm(c.smoke.at)], [k, "red", "bad news", hhmm(k + 15 * MIN)], "changes stored, craving time kept exactly");
  app.click(app.q('#dots .dot[data-id="k"]'));
  app.click(app.q('#entryOutcome [data-outcome="green"]'));
  assert(!app.visible("entrySmokeAtField") && !app.visible("entryReasonField"), "resisted: no cigarette fields");
  app.click(app.$("entrySave"));
  assertEq(app.stored().cravings[0].smoke, null, "resisted after all");
  assertEq(app.text(app.$("cravingSplit")), "0 smoked · 1 resisted", "split updated");
  app.click(app.q('#dots .dot[data-id="k"]'));
  setInput(app.$("entryAt"), hhmm(Date.now() + 30 * MIN), "change");
  app.click(app.$("entrySave"));
  assert(app.shown("entrySheet") && /hasn't come yet/.test(app.text(app.$("toast"))), "future time refused");
  app.click(app.$("entryDelete"));
  assert(!app.shown("entrySheet") && app.stored().cravings.length === 0 && app.count() === "0", "deleted");
  assert(/Deleted/.test(app.text(app.$("toast"))), "toast");
  app.click(app.q(".toast-undo"));
  assertEq(app.stored().cravings.map(x => [x.id, x.at]), [["k", k]], "undo brings it back unchanged");
});

test("an entry logged with 'I smoked' alone has one time field", async () => {
  if (nearDayStart()) return;
  const a = Date.now() - 20 * MIN;
  await boot({ data: { cravings: [{ id: "a", at: a, smoke: smoke("red", a, ""), auto: true }] } });
  app.click(app.q('#dots .dot[data-id="a"]'));
  assert(app.visible("entryAuto") && !app.visible("entrySmokeAtField"), "one time field + note");
  assertEq(app.text(app.$("entryAtLabel")), "Time", "label");
  setInput(app.$("entryAt"), hhmm(a - 10 * MIN), "change");
  app.click(app.$("entrySave"));
  const c = app.stored().cravings[0];
  assert(hhmm(c.at) === hhmm(a - 10 * MIN) && c.smoke.at === c.at, "both times moved together");
});

test("Serbian: split line plurals and the sheet", async () => {
  const t0 = Date.now() - 2 * MIN;
  const cravings = [smoke("red", t0), smoke("red", t0), smoke("yellow", t0), null, null, null, null, null]
    .map((s, i) => ({ id: "s" + i, at: t0 - i * 1000, smoke: s && Object.assign({}, s, { at: t0 - i * 1000 }), auto: false }));
  if (keyOf(t0 - 8000, 4) !== keyOf(Date.now(), 4)) return;
  await boot({ lang: "sr", data: { cravings } });
  assertEq(app.text(app.$("cravingSplit")), "3 popušene (2 crvene, 1 žuta) · 5 odbijenih", "Serbian split");
  app.click(app.$("smokedBtn"));
  assertEq(app.text(app.q("#smokeRed b")) + "/" + app.text(app.q("#smokeYellow b")), "Crvena/Žuta", "Serbian buttons");
  noSideScroll("(smoke sheet)");
});

// =====================================================================================
// M3: daily check-in
// =====================================================================================
const keyStr = ms => { const d = new Date(ms); if (d.getHours() < 4) d.setDate(d.getDate() - 1); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const todayStr = () => keyStr(Date.now());
const yesterdayStr = () => { const d = new Date(Date.now()); if (d.getHours() < 4) d.setDate(d.getDate() - 1); d.setDate(d.getDate() - 1); d.setHours(12); return keyStr(d.getTime()); };
const slide = (r, v) => { const el = app.q('.ci-range[data-r="' + r + '"]'); el.value = String(v); el.dispatchEvent(new app.w.Event("input", { bubbles: true })); };

test("check-in: rate some, skip the rest, note; reopens with the values", async () => {
  await boot();
  app.click(app.$("wantBtn"));
  assert(app.visible("ciCard"), "card shows once something is logged");
  app.click(app.$("ciOpen"));
  assert(app.shown("checkinSheet"), "sheet open");
  assert(/^Today, /.test(app.text(app.$("ciDate"))), "date at the top");
  assertEq(app.qa("#ciRows .ci-row").length, 8, "8 ratings");
  assert(app.qa("#ciRows .ci-row.unset").length === 8 && app.text(app.q('.ci-val[data-clear="energy"]')) === "not set", "all start not set");
  slide("energy", 8); slide("stress", 9); slide("guilt", 3);
  assert(app.q('.ci-val[data-clear="energy"]').classList.contains("good") && app.q('.ci-val[data-clear="stress"]').classList.contains("bad"), "number colour follows the direction");
  slide("food", 4);
  app.click(app.q('.ci-val[data-clear="food"]'));
  assert(app.q('.ci-row[data-r="food"]').classList.contains("unset"), "tap the number to clear it");
  app.$("ciNote").value = "long day";
  app.click(app.$("ciSave"));
  assert(!app.shown("checkinSheet") && /Check-in saved/.test(app.text(app.$("toast"))), "saved");
  const c = app.stored().checkins[todayStr()];
  assertEq([c.energy, c.stress, c.guilt, c.food, c.note], [8, 9, 3, undefined, "long day"], "stored");
  assertEq(app.text(app.$("ciCardTitle")), "Today's check-in", "card shows it's done");
  assertEq(app.qa("#ciGrid .ci-cell b").map(b => b.textContent), ["8", "9", "–", "–", "3", "–", "–", "–"], "values on the card");
  await boot({ reopen: true, lang: null });
  app.click(app.$("ciOpen"));
  assertEq(+app.q('.ci-range[data-r="stress"]').value, 9, "reopens with values");
  assertEq(app.$("ciNote").value, "long day", "and the note");
  ["energy", "stress", "guilt"].forEach(r => app.click(app.q('.ci-val[data-clear="' + r + '"]')));
  app.$("ciNote").value = "";
  app.click(app.$("ciSave"));
  assert(!(todayStr() in app.stored().checkins) && /removed/.test(app.text(app.$("toast"))), "clearing everything removes the day's check-in");
});

test("check-in: yesterday can be filled in the next morning", async () => {
  const y = new Date(); if (y.getHours() < 4) y.setDate(y.getDate() - 1); y.setDate(y.getDate() - 1); y.setHours(15, 0, 0, 0);
  await boot({ data: { cravings: [{ id: "y", at: y.getTime(), smoke: null, auto: false }] } });
  assert(app.visible("ciCard") && app.visible("ciYesterday"), "link to rate yesterday");
  app.click(app.$("ciYesterday"));
  assert(/^Yesterday, /.test(app.text(app.$("ciDate"))), "sheet is for yesterday");
  slide("happiness", 6);
  app.click(app.$("ciSave"));
  assertEq(app.stored().checkins[yesterdayStr()].happiness, 6, "saved for yesterday");
  assert(!app.visible("ciYesterday"), "link gone once done");
  assert(!(todayStr() in app.stored().checkins), "today untouched");
});

test("check-in in Serbian fits the phone", async () => {
  await boot({ lang: "sr", data: { checkins: { [todayStr()]: { energy: 5, stress: 7, helped: 2, productivity: 8, guilt: 6, food: 5, stomach: 1, happiness: 7, note: "" } } } });
  assertEq(app.text(app.$("ciCardTitle")), "Današnja ocena", "Serbian card");
  app.click(app.$("ciOpen"));
  assertEq(app.text(app.q("#ciL_helped")), "Koliko su cigarete pomogle", "Serbian labels");
  noSideScroll("(check-in sheet)");
});

// =====================================================================================
// M4: history
// =====================================================================================
const daysAgo = (n, h, m = 0) => { const d = new Date(); if (d.getHours() < 4) d.setDate(d.getDate() - 1); d.setDate(d.getDate() - n); d.setHours(h, m, 0, 0); return d.getTime(); };

test("history lists days newest first; a day opens with its entries and check-in", async () => {
  const cravings = [
    { id: "a", at: daysAgo(3, 10), smoke: smoke("red", daysAgo(3, 10, 5), "work"), auto: false },
    { id: "b", at: daysAgo(3, 15), smoke: null, auto: false },
    { id: "c", at: daysAgo(1, 9), smoke: smoke("yellow", daysAgo(1, 9), ""), auto: true }
  ];
  const k3 = keyStr(daysAgo(3, 12)), k5 = keyStr(daysAgo(5, 12));
  await boot({ data: { cravings, checkins: { [k3]: { energy: 4, stress: 8, note: "rough" }, [k5]: { happiness: 7 } } } });
  app.click(tab("history"));
  assert(!app.visible("historyEmpty"), "no empty state");
  const rows = app.qa("#historyList .h-day");
  assertEq(rows.map(r => r.dataset.key), [keyStr(daysAgo(1, 12)), k3, k5], "days with data, newest first");
  assertEq(app.text(rows[1].querySelector(".h-sum")), "2 cravings · 1 smoked", "summary");
  assertEq(rows[1].querySelectorAll(".d.mini").length, 2, "small dots");
  assertEq(app.text(rows[1].querySelector(".h-ci")), "Check-in: 2 of 8 rated", "check-in line");
  assertEq(app.text(rows[2].querySelector(".h-sum")), "Nothing logged", "a check-in-only day");
  app.click(rows[1]);
  assert(app.shown("daySheet"), "day sheet open");
  assertEq(app.qa("#dayDots .dot").length, 2, "its entries");
  assert(/1 smoked \(1 red\) · 1 resisted/.test(app.text(app.$("daySplit"))), "split: " + app.text(app.$("daySplit")));
  assertEq(app.text(app.$("dayCiNote")), "rough", "note shown");
  app.click(app.$("dayCiBtn"));
  assert(app.shown("checkinSheet") && app.text(app.$("ciDate")).length > 5, "check-in for that day opens on top");
  slide("guilt", 6); app.click(app.$("ciSave"));
  assertEq(app.stored().checkins[k3].guilt, 6, "saved for that day");
  assert(app.shown("daySheet") && /6/.test(app.text(app.$("dayCiGrid"))), "day sheet refreshed");
  noSideScroll("(day sheet)");
});

test("history: add a missed cigarette to a past day, edit and delete entries there", async () => {
  const k2 = keyStr(daysAgo(2, 12));
  await boot({ data: { cravings: [{ id: "old", at: daysAgo(2, 14), smoke: null, auto: false }] } });
  app.click(tab("history"));
  app.click(app.q("#historyList .h-day"));
  assertEq(app.$("addTime").value, "12:00", "past day: time defaults to noon");
  assert(!app.visible("addReasonField"), "no reason for a resisted craving");
  app.click(app.q('#addOutcome [data-outcome="red"]'));
  assert(app.visible("addReasonField"), "reason for a cigarette");
  setInput(app.$("addTime"), "14:20");
  app.$("addReason").value = "visit";
  app.click(app.$("addBtn"));
  let s = app.stored();
  assertEq(s.cravings.length, 1, "linked to the craving at 14:00 that day");
  assertEq([s.cravings[0].smoke.color, s.cravings[0].smoke.reason, hhmm(s.cravings[0].smoke.at), keyStr(s.cravings[0].smoke.at)], ["red", "visit", "14:20", k2], "stored on that day");
  setInput(app.$("addTime"), "02:30");
  app.click(app.q('#addOutcome [data-outcome="green"]'));
  app.click(app.$("addBtn"));
  s = app.stored();
  const late = s.cravings.find(c => c.id !== "old");
  assert(late && keyStr(late.at) === k2 && new Date(late.at).getHours() === 2, "02:30 after midnight still belongs to that day");
  assertEq(app.qa("#dayDots .dot").length, 2, "day sheet shows both");
  app.click(app.q('#dayDots .dot[data-id="old"]'));
  assert(app.shown("entrySheet"), "edit sheet over the day sheet");
  app.click(app.$("entryDelete"));
  assertEq(app.stored().cravings.length, 1, "deleted");
  assert(app.shown("daySheet") && app.qa("#dayDots .dot").length === 1, "day sheet updated");
  app.click(app.$("dayClose"));
  assert(/1 craving · 0 smoked/.test(app.text(app.q("#historyList .h-day"))), "history row updated");
});

test("history: open a day with nothing logged; future dates are refused", async () => {
  await boot();
  app.click(tab("history"));
  assert(app.visible("historyEmpty"), "empty state");
  const k = keyStr(daysAgo(10, 12));
  app.$("hDate").value = k;
  app.click(app.$("hOpen"));
  assert(app.shown("daySheet") && /Nothing logged/.test(app.text(app.$("daySplit"))), "empty day opens");
  app.click(app.$("addBtn"));
  assertEq(keyStr(app.stored().cravings[0].at), k, "added to that day");
  app.click(app.$("dayClose"));
  assert(!app.visible("historyEmpty") && app.qa("#historyList .h-day").length === 1, "now listed");
  app.click(app.q("#historyList .h-day"));
  if (!nearDayStart() && new Date().getHours() < 23) {
    app.click(app.$("dayClose"));
    app.$("hDate").value = todayStr(); app.click(app.$("hOpen"));
    setInput(app.$("addTime"), hhmm(Date.now() + 30 * MIN));
    app.click(app.$("addBtn"));
    assert(/hasn't come yet/.test(app.text(app.$("toast"))) && app.stored().cravings.length === 1, "future time refused");
  }
});

test("history shows 30 days at a time", async () => {
  const cravings = [];
  for (let i = 0; i < 45; i++) cravings.push({ id: "d" + i, at: daysAgo(i + 1, 12), smoke: null, auto: false });
  await boot({ data: { cravings } });
  app.click(tab("history"));
  assertEq(app.qa("#historyList .h-day").length, 30, "first 30");
  app.click(app.$("hMore"));
  assertEq(app.qa("#historyList .h-day").length, 45, "then the rest");
  assert(!app.visible("hMore"), "no more button");
});

// =====================================================================================
// M5: backup
// =====================================================================================
// Catch files the app hands over (download path: no touch screen in the tests).
function catchDownloads() {
  const got = [];
  app.w.URL.createObjectURL = blob => { const o = { blob }; got.push(o); return "blob:test-" + got.length; };
  app.w.URL.revokeObjectURL = () => {};
  app.w.HTMLAnchorElement.prototype.click = function () { got[got.length - 1].name = this.download; };
  return got;
}
async function chooseFile(text, name = "backup.json") {
  app.$("toast").classList.remove("show"); // wait below for a NEW toast or the sheet
  const dt = new app.w.DataTransfer();
  dt.items.add(new app.w.File([text], name, { type: "application/json" }));
  app.$("importFile").files = dt.files;
  app.$("importFile").dispatchEvent(new app.w.Event("change", { bubbles: true }));
  for (let i = 0; i < 40 && !app.shown("restoreSheet") && !app.$("toast").classList.contains("show"); i++) await sleep(25);
}
const sample = () => ({
  cravings: [
    { id: "a", at: daysAgo(3, 10), smoke: smoke("red", daysAgo(3, 10, 5), "work, deadline"), auto: false },
    { id: "b", at: daysAgo(2, 15), smoke: null, auto: false },
    { id: "c", at: daysAgo(1, 9), smoke: smoke("yellow", daysAgo(1, 9), "=1+1"), auto: true }
  ],
  checkins: { [keyStr(daysAgo(2, 12))]: { energy: 4, stress: 8, note: "rough, \"long\" day", at: daysAgo(2, 22) } },
  settings: { dayStartsAt: 4, linkMinutes: 45, dailyGoal: null }
});

test("backup round trip: save → delete all → restore (Replace) gives identical data", async () => {
  await boot({ data: sample() });
  const got = catchDownloads();
  app.click(app.$("settingsBtn"));
  assertEq(app.text(app.$("backupLast")), "No backup yet.", "never backed up");
  app.click(app.$("exportBtn"));
  await sleep(50);
  assertEq(got.length, 1, "one file");
  assert(/^smoke-tracker-\d{4}-\d{2}-\d{2}\.json$/.test(got[0].name), "file name: " + got[0].name);
  const text = await got[0].blob.text();
  const before = app.stored();
  assert(before.lastBackup && /^Last backup: /.test(app.text(app.$("backupLast"))), "last backup date saved and shown");
  app.click(app.$("wipeBtn"));
  assert(app.visible("wipeBox") && /Type delete to confirm/.test(app.text(app.$("wipeHint"))), "asks to type the word");
  app.$("wipeInput").value = "nope";
  app.click(app.$("wipeConfirm"));
  assertEq(app.stored().cravings.length, 3, "wrong word → nothing deleted");
  app.$("wipeInput").value = "Delete";
  app.click(app.$("wipeConfirm"));
  assertEq([app.stored().cravings.length, Object.keys(app.stored().checkins).length], [0, 0], "all deleted");
  assert(!app.shown("settings") && /All data deleted/.test(app.text(app.$("toast"))), "settings closed, toast");
  app.click(app.$("settingsBtn"));
  await chooseFile(text);
  assert(app.shown("restoreSheet"), "restore sheet open");
  assert(/3 cravings, 1 check-ins/.test(app.text(app.$("restoreFile"))), "file summary: " + app.text(app.$("restoreFile")));
  assert(/0 cravings, 0 check-ins/.test(app.text(app.$("restoreNow"))), "phone summary");
  app.click(app.$("restoreReplace"));
  const after = app.stored();
  assertEq(JSON.stringify([after.cravings, after.checkins, after.settings]), JSON.stringify([before.cravings, before.checkins, before.settings]), "identical after restore");
  assert(!app.shown("restoreSheet") && /Backup restored/.test(app.text(app.$("toast"))), "done");
  app.click(tab("history"));
  assertEq(app.qa("#historyList .h-day").length, 3, "history shows the restored days");
});

test("restore: Merge keeps both; a wrong file is refused", async () => {
  await boot({ data: { cravings: [{ id: "mine", at: daysAgo(1, 20), smoke: null, auto: false }] } });
  app.click(app.$("settingsBtn"));
  await chooseFile("this is not json");
  assert(!app.shown("restoreSheet") && /isn't a Smoke Tracker backup/.test(app.text(app.$("toast"))), "bad file");
  await chooseFile(JSON.stringify({ weeks: {}, program: [] }));
  assert(!app.shown("restoreSheet"), "a gym-tracker backup is refused");
  await chooseFile(JSON.stringify(sample()));
  app.click(app.$("restoreMerge"));
  const s = app.stored();
  assertEq(s.cravings.map(c => c.id).sort(), ["a", "b", "c", "mine"], "both kept");
  assertEq(s.settings.linkMinutes, 60, "this phone's settings kept");
  assert(app.w.localStorage.getItem(KEY + ".before-restore"), "a copy of the data before restoring is kept");
  await chooseFile(JSON.stringify(sample()));
  app.click(app.$("restoreCancel"));
  assertEq(app.stored().cravings.length, 4, "cancel changes nothing");
});

test("CSV: entries and check-ins as spreadsheets", async () => {
  await boot({ data: sample() });
  const got = catchDownloads();
  app.click(app.$("settingsBtn"));
  app.click(app.$("csvCravings")); app.click(app.$("csvCheckins"));
  await sleep(50);
  assert(/^smoke-tracker-entries-.*\.csv$/.test(got[0].name) && /^smoke-tracker-checkins-.*\.csv$/.test(got[1].name), "names");
  const rows = (await got[0].blob.text()).replace(/^﻿/, "").trim().split("\r\n");
  assertEq(rows.length, 4, "header + 3 entries");
  assert(rows[1].endsWith(',red,10:05,"work, deadline",no,') && rows[3].includes(",'=1+1,yes"), "rows: " + rows.join(" | "));
  const ci = (await got[1].blob.text()).replace(/^﻿/, "").trim().split("\r\n");
  assert(ci[1].endsWith(',4,8,,,,,,,"rough, ""long"" day"'), "check-in row: " + ci[1]);
});

test("backup reminder: shows after a week without a backup, 'Later' hides it, saving clears it", async () => {
  await boot({ data: { cravings: [{ id: "a", at: daysAgo(9, 12), smoke: null, auto: false }] } });
  assert(app.visible("nag"), "reminder shown");
  app.click(app.$("nagLater"));
  assert(!app.visible("nag") && app.stored().backupSnooze > Date.now(), "snoozed");
  await boot({ data: { cravings: [{ id: "a", at: daysAgo(9, 12), smoke: null, auto: false }] } });
  const got = catchDownloads();
  app.click(app.$("nagBackup"));
  await sleep(50);
  assert(got.length === 1 && !app.visible("nag"), "backup made, reminder gone");
  await boot({ data: { cravings: [{ id: "a", at: daysAgo(2, 12), smoke: null, auto: false }] } });
  assert(!app.visible("nag"), "not for new users in their first week");
});

// =====================================================================================
// M6: week stats
// =====================================================================================
// Days of the current week (Monday = 0) as day keys, using the app's day-start rule.
const thisMonday = () => { const d = new Date(); if (d.getHours() < 4) d.setDate(d.getDate() - 1); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); d.setHours(12, 0, 0, 0); return d; };
const weekAt = (weekOffset, dayIdx, h, m = 0) => { const d = thisMonday(); d.setDate(d.getDate() + weekOffset * 7 + dayIdx); d.setHours(h, m, 0, 0); return d.getTime(); };

test("week: tiles vs last week, per-day bars with tooltips and a table, reasons, check-in averages", async () => {
  // last full week: 4 cravings (2 red, 1 yellow, 1 green); the week before that is empty
  const cr = [
    ["l1", -1, 0, 9, "red", "work"], ["l2", -1, 0, 12, "red", "work"], ["l3", -1, 2, 10, "yellow", "coffee"], ["l4", -1, 3, 18, null],
    ["w1", -2, 1, 9, "yellow", "x"]
  ].map(([id, w, d, h, color, reason]) => ({ id, at: weekAt(w, d, h), smoke: color ? smoke(color, weekAt(w, d, h, 5), reason) : null, auto: false }));
  const mon = keyStr(weekAt(-1, 0, 12)), wed = keyStr(weekAt(-1, 2, 12));
  await boot({ data: { cravings: cr, checkins: { [mon]: { stress: 8, energy: 3 }, [wed]: { stress: 6 } } } });
  app.click(tab("week"));
  assert(!app.visible("weekEmpty") && app.visible("wkWrap"), "week screen");
  assert(/This week/.test(app.text(app.$("wkSub"))) && app.$("wkNext").disabled, "starts on this week; can't go to the future");
  app.click(app.$("wkPrev"));
  assertEq(app.text(app.$("wkSub")), "Last week", "last week");
  assert(app.visible("wkToday"), "'back to this week' offered");
  const tiles = app.qa("#wkTiles .tile").map(x => app.text(x.querySelector("b")));
  assertEq(tiles.slice(0, 7), ["4", "3", "2", "1", "1", "25%", "0.4"], "tiles: cravings, smoked, red, yellow, resisted, share, per day");
  assert(/2 vs last week/.test(app.text(app.qa("#wkTiles .tile")[1])) && app.q("#wkTiles .tile:nth-child(2) .ch.bad"), "more smoked than the week before → marked, not hidden");
  const bars = app.qa("#wkDays .hit");
  assertEq(bars.length, 7, "7 days");
  bars[0].dispatchEvent(new app.w.MouseEvent("click", { bubbles: true }));
  const tip = app.q("#wkDays .tip");
  assert(tip && !tip.hidden && /2 red/.test(tip.textContent), "tap a bar → tooltip: " + (tip && tip.textContent));
  assert(app.qa("#wkDays path.f-red, #wkDays rect.f-red").length >= 1 && app.qa("#wkDays .val").length === 3, "bars drawn with totals on 3 days");
  app.click(app.$("wkTableBtn"));
  const rows = app.qa("#wkTable tbody tr").map(r => [...r.children].map(c => c.textContent).slice(1));
  assertEq(rows.slice(0, 4), [["2", "0", "0", "2"], ["0", "0", "0", "0"], ["0", "1", "0", "1"], ["0", "0", "1", "1"]], "table view");
  assertEq(app.qa("#wkReasons .r-row").map(r => app.text(r.querySelector(".r-name"))), ["work", "coffee"], "reasons");
  assert(/From 2 rated days/.test(app.text(app.$("wkRatingsNote"))), "ratings note");
  const stress = app.qa("#wkRatings .g-row")[1];
  assertEq(app.text(stress.querySelector("b")), "7", "stress average");
  app.click(app.$("wkToday"));
  assert(/This week/.test(app.text(app.$("wkSub"))), "back to this week");
  noSideScroll("(week)");
});

test("week: an empty week says so; no data at all shows the intro", async () => {
  await boot({ data: { cravings: [{ id: "old", at: weekAt(-3, 2, 12), smoke: null, auto: false }] } });
  app.click(tab("week"));
  assert(app.visible("wkNothing") && !app.visible("wkBody"), "nothing this week");
  app.click(app.$("wkPrev")); app.click(app.$("wkPrev")); app.click(app.$("wkPrev"));
  assert(app.visible("wkBody") && app.text(app.q("#wkTiles .tile b")) === "1", "3 weeks back has data");
  await boot();
  app.click(tab("week"));
  assert(app.visible("weekEmpty") && !app.visible("wkWrap"), "intro when nothing is logged yet");
});

test("week in Serbian with a full week of data fits the phone", async () => {
  const cr = [];
  for (let d = 0; d < 7; d++) for (let i = 0; i < 6; i++) cr.push({ id: d + "-" + i, at: weekAt(-1, d, 8 + i * 2), smoke: i % 3 ? smoke(i % 2 ? "red" : "yellow", weekAt(-1, d, 8 + i * 2, 3), "jako dug razlog koji ne staje u jedan red na telefonu " + i) : null, auto: false });
  await boot({ lang: "sr", data: { cravings: cr } });
  app.click(tab("week"));
  app.click(app.$("wkPrev"));
  assertEq(app.text(app.$("wkSub")), "Prošla nedelja", "Serbian");
  app.click(app.$("wkTableBtn"));
  noSideScroll("(week, sr)");
});

// =====================================================================================
// M7: links between ratings and smoking
// =====================================================================================
test("links: below 7 rated days it says how many more; with enough it explains, labels and plots", async () => {
  const mk = n => {
    const cravings = [], checkins = {};
    for (let i = 0; i < n; i++) {
      const at0 = daysAgo(i + 1, 12), k = keyStr(at0), cigs = i % 5;
      for (let j = 0; j < cigs; j++) cravings.push({ id: k + j, at: at0 + j * MIN, smoke: smoke("yellow", at0 + j * MIN), auto: false });
      checkins[k] = { stress: 2 + cigs * 2, helped: 5, happiness: 9 - cigs };
    }
    return { cravings, checkins };
  };
  await boot({ data: mk(5) });
  app.click(tab("week"));
  assert(app.visible("lkNeed") && !app.visible("lkBody"), "not enough yet");
  assertEq(app.text(app.$("lkNeed")), "This needs at least 7 days with a check-in in this period. So far: 5.", "says how many");
  await boot({ data: mk(10) });
  app.click(tab("week"));
  assert(!app.visible("lkNeed") && app.visible("lkBody"), "shown with 10 days");
  const stress = app.q('.lk-row[data-r="stress"]');
  assertEq(app.text(stress.querySelector(".lk-str")), "Strong link", "strength label");
  assert(/higher rating, more cigarettes/.test(app.text(stress.querySelector(".lk-dir"))), "direction in words");
  assert(/^Rated 7–10: [\d.]+ cigarettes a day on average \(\d+ days?\)/.test(app.text(stress.querySelector(".lk-sent"))), "plain words first: " + app.text(stress.querySelector(".lk-sent")));
  assertEq(app.text(app.q('.lk-row[data-r="guilt"] .lk-str')), "0 of 7 days", "a rating never given");
  assert(app.q('.lk-row[data-r="guilt"] .lk-head').disabled, "nothing to open there");
  app.click(stress.querySelector(".lk-head"));
  const plot = app.q('.lk-row[data-r="stress"] .lk-plot');
  assert(plot && plot.querySelectorAll("circle.pt").length === 10, "scatter: one dot per day");
  plot.querySelector("circle.hit").dispatchEvent(new app.w.MouseEvent("click", { bubbles: true }));
  assert(/Stress \d+ · \d+ smoked/.test(app.text(plot.querySelector(".tip"))), "dot tooltip");
  assertEq(app.qa("#lkHelped li").length, 2, "helped vs stress and happiness");
  assert(/always the same/.test(app.text(app.$("lkHelped"))), "'helped' never changed → says so: " + app.text(app.$("lkHelped")));
  app.click(app.q('#lkWindow [data-win="0"]'));
  assert(app.q('#lkWindow [data-win="0"]').classList.contains("on"), "window switch");
  noSideScroll("(links)");
});

// =====================================================================================
// M8: welcome, daily limit, link window, trends
// =====================================================================================
test("welcome: three cards on a first visit, language switch, only once; reopen from Settings", async () => {
  await boot({ welcome: true });
  assert(app.shown("welcome"), "welcome on a first visit");
  assert(app.visible("wStep0") && !app.visible("wBack"), "first card");
  app.click(app.q('#wLang [data-lang="sr"]'));
  assertEq(app.text(app.q("#wStep0 h2")), "Dobrodošlica", "switches to Serbian right there");
  assertEq(app.text(app.q('#tabbar [data-tab="today"] span')), "Danas", "the app behind too");
  app.click(app.q('#wLang [data-lang="en"]'));
  app.click(app.$("wNext"));
  assert(app.visible("wStep1") && app.qa("#wStep1 .w-colors li").length === 3, "colours card");
  app.click(app.$("wBack"));
  assert(app.visible("wStep0"), "back");
  app.click(app.$("wNext")); app.click(app.$("wNext"));
  assert(app.visible("wStep2") && app.text(app.$("wNext")) === "Start", "last card");
  noSideScroll("(welcome)");
  app.click(app.$("wNext"));
  assert(!app.shown("welcome"), "closed");
  await boot({ reopen: true, lang: null });
  assert(!app.shown("welcome"), "not again after reopening");
  app.click(app.$("settingsBtn"));
  app.click(app.$("howBtn"));
  assert(app.shown("welcome") && !app.shown("settings") && app.visible("wStep0"), "reopened from Settings");
  app.click(app.$("wSkip"));
  assert(!app.shown("welcome"), "skip closes");
  await boot({ welcome: true, data: { cravings: [{ id: "a", at: Date.now() - MIN, smoke: null, auto: false }] } });
  assert(!app.shown("welcome") && app.stored().onboarded === true, "existing data without the flag: no welcome, flag set");
});

test("daily limit: off by default; shows progress on Today without scolding", async () => {
  await boot({ data: { cravings: [{ id: "a", at: Date.now() - 5 * MIN, smoke: smoke("red", Date.now() - 4 * MIN), auto: false }] } });
  assert(!app.visible("goalLine"), "off by default");
  app.click(app.$("settingsBtn"));
  assertEq(app.$("goalSel").value, "", "No limit selected");
  setInput(app.$("goalSel"), "3", "change");
  assertEq(app.stored().settings.dailyGoal, 3, "saved");
  assert(app.visible("goalLine") && app.text(app.$("goalText")) === "1 of 3 cigarettes today", "progress: " + app.text(app.$("goalText")));
  app.click(app.$("smokedBtn")); app.click(app.$("smokeYellow"));
  app.click(app.$("smokedBtn")); app.click(app.$("smokeYellow"));
  app.click(app.$("smokedBtn")); app.click(app.$("smokeYellow"));
  assertEq(app.text(app.$("goalText")), "4 of 3 cigarettes today", "over the limit: same plain line");
  assertEq(app.$("goalFill").style.width, "100%", "bar full, not overflowing");
  setInput(app.$("goalSel"), "", "change");
  assert(!app.visible("goalLine") && app.stored().settings.dailyGoal === null, "turned off");
});

test("link window setting changes which craving a cigarette joins", async () => {
  if (nearDayStart()) return;
  await boot({ data: { cravings: [{ id: "k", at: Date.now() - 40 * MIN, smoke: null, auto: false }] } });
  app.click(app.$("settingsBtn"));
  assertEq(app.$("linkWin").value, "60", "60 min by default");
  setInput(app.$("linkWin"), "30", "change");
  assertEq(app.stored().settings.linkMinutes, 30, "saved");
  app.click(app.$("smokedBtn"));
  assert(!app.visible("smokeLinkLine"), "a 40-minute-old craving no longer links");
  app.click(app.$("smokeClose"));
  assert(app.q('#dots .dot.green[data-id="k"]'), "and it's drawn solid green (resisted)");
});

test("8-week trends appear once two weeks have entries", async () => {
  await boot({ data: { cravings: [{ id: "a", at: weekAt(0, 0, 12), smoke: null, auto: false }] } });
  app.click(tab("week"));
  assert(!app.visible("trendCard"), "one week: no trend yet");
  const cr = [];
  for (let w = -5; w <= 0; w++) for (let i = 0; i < 3; i++) cr.push({ id: w + "-" + i, at: weekAt(w, 0, 9 + i), smoke: i ? smoke("yellow", weekAt(w, 0, 9 + i, 5)) : null, auto: false });
  await boot({ data: { cravings: cr } });
  app.click(tab("week"));
  assert(app.visible("trendCard"), "trend shown");
  assertEq(app.qa("#trendPer circle.pt").length, 6, "6 weeks with data → 6 points (2 empty weeks are gaps)");
  const hit = app.qa("#trendResist .hit")[7];
  hit.dispatchEvent(new app.w.MouseEvent("click", { bubbles: true }));
  assert(/^Week of .*: 33% resisted$/.test(app.text(app.q("#trendResist .tip"))), "tooltip: " + app.text(app.q("#trendResist .tip")));
  noSideScroll("(trends)");
});

// =====================================================================================
// How good a cigarette was (optional 1–10)
// =====================================================================================
test("cigarette rating: optional in 'I smoked', editable and clearable later, averaged on Week", async () => {
  await boot();
  const slideIn = (id, v) => { const el = app.q("#" + id + " .ci-range"); el.value = String(v); el.dispatchEvent(new app.w.Event("input", { bubbles: true })); };
  app.click(app.$("smokedBtn"));
  assert(app.q("#smokeEnjoy").classList.contains("unset"), "not set until touched");
  assertEq(app.text(app.q("#smokeEnjoy .ci-val")), "not set", "says not set");
  app.click(app.$("smokeYellow"));
  assert(!("enjoy" in app.stored().cravings[0].smoke), "untouched → nothing saved");
  app.click(app.$("smokedBtn"));
  assert(app.q("#smokeEnjoy").classList.contains("unset"), "fresh for the next cigarette");
  slideIn("smokeEnjoy", 8);
  assertEq(app.text(app.q("#smokeEnjoy .ci-val")), "8", "shows the value");
  app.click(app.q("#smokeEnjoy .ci-val"));
  assert(app.q("#smokeEnjoy").classList.contains("unset"), "tap the number to clear");
  slideIn("smokeEnjoy", 9);
  app.click(app.$("smokeRed"));
  const saved = app.stored().cravings.map(c => c.smoke.enjoy);
  assertEq(saved, [undefined, 9], "saved with the cigarette");
  // edit later: rate the first one, clear the second
  const dots = app.qa("#dots .dot");
  app.click(dots[0]);
  assert(app.visible("entryEnjoy") && app.q("#entryEnjoy").classList.contains("unset"), "edit sheet: not rated yet");
  slideIn("entryEnjoy", 3);
  app.click(app.$("entrySave"));
  app.click(app.qa("#dots .dot")[1]);
  assertEq(app.text(app.q("#entryEnjoy .ci-val")), "9", "edit sheet shows the saved value");
  app.click(app.q("#entryEnjoy .ci-val"));
  app.click(app.$("entrySave"));
  assertEq(app.stored().cravings.map(c => c.smoke.enjoy), [3, undefined], "set and cleared from the edit sheet");
  app.click(app.qa("#dots .dot")[0]);
  app.click(app.q('#entryOutcome [data-outcome="green"]'));
  assert(!app.visible("entryEnjoy"), "a resisted craving has no rating");
  app.click(app.$("entryClose"));
  noSideScroll("(rating)");
  app.click(tab("week"));
  assertEq(app.text(app.$("wkEnjoyNote")), "1 of 2 cigarettes rated (1–10).", "week note");
  const rows = app.qa("#wkEnjoy .g-row");
  assertEq(rows.length, 3, "all / red / yellow");
  assertEq(app.text(rows[0].querySelector("b")), "3", "average of rated ones");
  assertEq(app.text(rows[1].querySelector("b")), "–", "no rated red one");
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
