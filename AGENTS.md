# Smoke Tracker — guide for AI agents

Read this whole file and `PLAN.md` before changing anything.

## What this is

A phone-first app to count cigarette cravings and cigarettes smoked (red / yellow / green), with a daily 1–10
check-in and weekly statistics. The plan, data model and milestones (M0–M8) are in **`PLAN.md`**; build one
milestone at a time and only when the user asks for it.

- **No build step, no framework, no npm packages, no backend, no CDN, no outside requests.** Plain HTML + CSS +
  JavaScript **ES modules**. Edit a file, reload, done.
- **User data lives only in this browser's `localStorage` on the phone.** It is personal health data: never send
  it anywhere, never add analytics, fonts or scripts from other sites (`tools/check.js` fails if you do).
- Two languages: **English (`en`) and Serbian Latin script (`sr`)**. Never use Cyrillic.
- Live at **https://daneviser.github.io/smoke-tracker/** (repo `DaneViser/smoke-tracker`, branch `main`, GitHub Pages).
  Every push to `main` goes live for real users within a minute: run both test tools first and bump `APP_VERSION`.

## Files

| File | What it is |
|---|---|
| `index.html` | Page structure only (header, tabs, tab bar, sheets). Loads the CSS files and `js/main.js`. |
| `css/*.css` | Styles, one file per area (below). |
| `js/*.js` | Code, one file per area (below). |
| `sw.js` | Service worker: keeps a copy of the app on the phone so it works offline. |
| `manifest.webmanifest` | "Add to home screen" settings (name, colours, icons). |
| `icon.svg` | Source of `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`. Redraw: `node tools/make-icons.js`. |
| `tools/serve.js` | Local server: `node tools/serve.js` → http://localhost:5173 (modules don't work from file://). |
| `tools/check.js` | Static checks + unit tests (no browser). |
| `tools/e2e.js`, `tools/e2e/` | Browser tests in headless Chrome/Edge (`tests.js` = the scenarios). |
| `tools/chrome.js` | Finds Chrome/Edge for the two tools above. |
| `.github/workflows/checks.yml` | Runs both test tools on every push. |
| `PLAN.md` | The plan: decisions, data model, screens, stats, backup, milestones. |
| `THIRD_PARTY_LICENSES.md` | License for the Tabler icons (MIT). List every icon used. |

### CSS (loaded in this order; later files win ties)

| File | What's in it |
|---|---|
| `tokens.css` | Colour variables. Dark mode is defined **twice** (media query + `[data-theme="dark"]`); change both. `--red`, `--yellow`, `--green` (+ `-soft`, `--on-…` for icons on them) are only for craving outcomes. |
| `base.css` | Body, layout, header, `.icon-btn`, `.pill`, `.seg`, `.field`, `.inp`, `.card`, `.empty`, bottom tab bar, icon sizes. `[hidden]` always hides. |
| `sheets.css` | Bottom sheets (`.modal`, `.sheet`, `.p-top`, `.p-close`), privacy box, Settings backup buttons, delete-all box, restore sheet, welcome cards. |
| `notices.css` | "New version" bar, toast (with optional Undo button), backup reminder card. |
| `today.css` | Today screen: counter, big "I want one" button, daily-limit bar. |
| `smoke.css` | "I smoked" button, today's dots + legend, the "I smoked" sheet (chips, time, Red / Yellow), the edit-entry sheet. |
| `checkin.css` | Check-in card on Today (values grid) and the check-in sheet (sliders). `.good` / `.bad` number colours. |
| `history.css` | History tab (day rows, "open another day") and the day sheet. |
| `stats.css` | Week tab: navigator, tiles, SVG chart styles (`.f-red` etc.), tooltip, reason and check-in rows, table view. |
| `responsive.css` | Phone overrides (`max-width: 420px`). **Must stay the last stylesheet.** |

### JS (ES modules)

`index.html` loads only `js/main.js`; every file `import`s what it uses and `export`s its own functions.

| File | What's in it |
|---|---|
| `main.js` | Startup: `loadState()`, every file's `init()`, `applyStatic()`, first `render()`. |
| `version.js` | `APP_VERSION` — **bump on every deploy**. |
| `dom.js` | `$()` = `document.getElementById`. |
| `icons.js` | `ICONS` (Tabler, MIT), `icon(name, cls)` → `<svg>`, `applyIcons()` fills `<i data-icon="name">`. |
| `i18n.js` | `I18N` — **all UI text**, `en` then `sr`; `pluralIndex()` (Serbian plurals). |
| `state.js` | **`state`** (saved data), `normalizeState()` (repairs old/broken data), `replaceState()`, `loadState()`, `save()` + `lastSaveOk` + `onSaveFailed()`, `RATINGS`, `uid()`, `lang`, `t()`, `tn()` (plural text), `esc()`, theme. |
| `dates.js` | `dayKey(ms, startHour)` (the day an entry counts for), `ymd()`, `dateOfKey()`, date/time formatting, time-field helpers (`inputTime`, `parseTime`, `timeOnDay`, `nearestTime`), `shiftKey()`. |
| `events.js` | Cravings and cigarettes: `addCraving()`, `addSmoke()` + **the linking rule** (`openCravingFor()`), `undoSmoke()`, `updateCraving()`, `removeCraving()` / `restoreCraving()`, `isOpen()`, `tally()`, `recentReasons()`, `cravingsOn(dayKey)`, `daysWithData()`, `dayOf()`, `todayKey()`. Changes `state` and saves; no page access. |
| `render.js` | `applyStatic()`, `render()`, tabs (`showTab`, `TABS`), `openSheet`/`closeSheet`, `toast(text, icon, onUndo)`, `buzz()`. |
| `today.js` | Today screen: counter + red/yellow/green split, last craving time, "I want one" + Undo, today's dots (tap → `entry.js`), redraw every minute. |
| `smoked.js` | "I smoked" sheet: reason + chips, time, link line, how good (optional), Red / Yellow save buttons, Undo. |
| `enjoy.js` | `enjoyRow(id)`: the optional "How good was it?" 1–10 slider in the "I smoked" and edit sheets. |
| `entry.js` | Edit-entry sheet (tap a dot): outcome, times, reason, how good, Save, Delete + Undo. |
| `ratings.js` | Check-in data: `RATING_DIR` (higher = better / worse / neither), `ratingTone()`, `getCheckin()`, `saveCheckin()`, `ratedCount()`. No page access. |
| `checkin.js` | Check-in sheet (`openCheckin(dayKey)`) and the card on Today (`renderCheckinCard()`), `dayTitle()`. |
| `dots.js` | Drawing craving dots: `dotsHtml()` (tappable, with time), `miniDotsHtml()`, `legendHtml()`, `kindOf()`, `KINDS` (colour + icon per outcome). |
| `history.js` | History tab (`renderHistory()`, 30 days at a time) and the day sheet (`openDay(key)`): entries, check-in, add a missed entry. |
| `backup.js` | Backups, pure part: `parseBackup()`, `summarize()`, `mergeStates()` (by id / day, newer wins), `cravingsCsv()` / `checkinsCsv()` (`csvField()` defuses formulas), `needsBackupReminder()`. |
| `files.js` | Backup buttons (share sheet on phones, download on computers), restore sheet (Replace / Merge; keeps `smoketracker.v1.before-restore`), reminder card (`renderNag()`), delete all data (typed word). |
| `stats.js` | Pure maths: `mondayOf()`, `weekDays()`, `weekStats()` (totals, per day, per hour, reasons, check-in averages, longest break), `topReasons()`, `delta()`; Spearman + `ratingLink()` / `helpedLink()` / `linkDays()` (M7); `trend()` (M8). |
| `charts.js` | Hand-made SVG: `stackedColumns()`, `lineChart()`, `scatter()`, `niceScale()`, `attachTips()` (tap / hover tooltips). Follows the dataviz rules in its header. |
| `week.js` | Week tab: navigator, tiles vs last week, encouragement line, per-day chart + table, time of day, reasons, how good the cigarettes were, check-in averages. |
| `links.js` | "How your day relates to smoking" (Week tab): per rating high/low sentences, strength label (Spearman), scatter on tap, "did cigarettes help" lines, 4 / 8 weeks / all, 7-day minimum. |
| `trends.js` | 8-week trends on the Week tab (cigarettes a day, resisted share), shown once 2 weeks have entries. |
| `welcome.js` | First-visit cards (`maybeWelcome()`, once; sets `onboarded`), reopened from Settings → How it works. |
| `settings.js` | Settings sheet: language, theme, "new day starts at", link window, daily limit, how it works, backup (files.js), privacy note, delete all, version. |
| `offline.js` | Service worker registration, `navigator.storage.persist()`, new-version check. |

Rules that keep modules safe:
- **Top level = definitions only.** Anything that touches the page or storage (listeners, `localStorage`) goes
  inside a function, usually the file's `export function init()`, which `main.js` calls once. This is why
  `tools/check.js` can load every module in Node.
- **Adding a JS file:** import it where it's used (call its `init()` from `main.js` if it has one).
  **Adding a CSS file:** add its `<link>` to `index.html` before `responsive.css`. Either way add it to `SHELL`
  in `sw.js`. `node tools/check.js` fails if you forget.

## Saved data

`localStorage` keys: **`smoketracker.v1`** (all data, shape below), `smoketracker.lang` (`en`/`sr`),
`smoketracker.theme` (`light`/`dark`, missing = auto). If `smoketracker.v1` can't be parsed, it is kept as
`smoketracker.v1.corrupt-<time>` and the app starts empty (with a warning).

```js
state = {
  v: 1,
  cravings: [                      // every urge, sorted by time; green = smoke is null
    { id: "mj3k2a9x1f", at: 1765459200000, smoke: null, auto: false }
    // smoke: { at, color: "red" | "yellow", reason, enjoy? };  enjoy = how good it was, 1–10 (optional, missing = not rated)
    // auto: true = logged via "I smoked" with no craving tap (then at === smoke.at)
    // edited: ms of the last change in the app (optional; merging backups uses it)
  ],
  checkins: { "2026-12-11": { energy: 6, stress: 8, /* … 1–10, missing = skipped */ note: "", at: 0 } },  // removed when empty
  settings: { dayStartsAt: 4, linkMinutes: 60, dailyGoal: null },
  lastBackup, backupSnooze,         // ms: last backup saved; reminder hidden until
  onboarded                         // welcome cards seen (M8)
}
```

A **day key** is `dayKey(at, settings.dayStartsAt)`: before that hour an entry counts for the day before.
`normalizeState()` runs on every load and restore: it drops entries without a valid time, makes ids unique, sorts,
clamps ratings and settings, and **keeps unknown fields**. Add a unit test in `tools/check.js` for every new rule.
**Real data now exists on phones: never rename or reshape fields without a migration** — add optional fields instead.

## Rules

1. No frameworks, bundlers, npm packages, CDNs or outside requests. Keep files small and on one topic.
2. **Every visible string goes through `t("key")`** (or `tn("key", n)` for a number-dependent text, which is a
   list `[one, few, many]`) and must exist in **both** `I18N.en` and `I18N.sr`.
   Serbian = Latin script, ekavian, informal "ti", gender-neutral wording where possible.
3. Put user-typed text into the page with `textContent`, or `esc()` when building HTML strings. Never raw `innerHTML`.
4. Phone first: check at **375 px wide**, tap targets ≥ 44 px, inputs `font-size: 16px`, no horizontal scroll.
5. Use the colour tokens (`var(--accent)` etc.), never hard-coded colours, so dark mode keeps working.
   Never show red / yellow / green by colour alone: add a letter, shape or label too.
6. Wrap every `localStorage` call in `try/catch` (private mode can throw).
7. **No emojis** anywhere. Use icons: `icon("name", "i")` in JS, `<i data-icon="name"></i>` in HTML or texts.
   New icons: copy the `d` paths from Tabler 3.19.0 (`icons/outline/<name>.svg`) into `js/icons.js` and list the
   name in `THIRD_PARTY_LICENSES.md`.
8. Tone in texts: neutral and kind, never scolding (see PLAN.md §5).

## Deploying

Push `main`; GitHub Pages publishes it. On the owner's Windows PC the GitHub CLI is at
`C:\Program Files\GitHub CLI\gh.exe` (may not be on PATH). Check the build finished and the tests passed:

```bash
"/c/Program Files/GitHub CLI/gh.exe" api repos/DaneViser/smoke-tracker/pages/builds/latest --jq .status
"/c/Program Files/GitHub CLI/gh.exe" run list -R DaneViser/smoke-tracker --limit 3
```

## Tests (run before every commit)

```bash
node tools/check.js   # modules load, both languages, keys, ids, icons, no emojis, offline list, no outside requests, unit tests
node tools/e2e.js     # real app in headless Chrome/Edge at 375×812; after every test: no JS errors, no sideways scroll
```

Add unit tests for new pure logic to `tools/check.js` and a browser scenario for every new screen or flow to
`tools/e2e/tests.js`. In the browser tests `boot()` marks the welcome cards as seen unless you pass `welcome: true`. Service workers don't run in the tests; check offline by hand in Chrome/Edge
(DevTools → Application → Service workers → Offline).
