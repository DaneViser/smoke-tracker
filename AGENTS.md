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
- Not deployed yet (hosting is decided in M8). Not pushed anywhere unless the user says so.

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
| `.github/workflows/checks.yml` | Runs both test tools on every push (once the repo is on GitHub). |
| `PLAN.md` | The plan: decisions, data model, screens, stats, backup, milestones. |
| `THIRD_PARTY_LICENSES.md` | License for the Tabler icons (MIT). List every icon used. |

### CSS (loaded in this order; later files win ties)

| File | What's in it |
|---|---|
| `tokens.css` | Colour variables. Dark mode is defined **twice** (media query + `[data-theme="dark"]`); change both. `--red`, `--yellow`, `--green` are only for craving outcomes. |
| `base.css` | Body, layout, header, `.icon-btn`, `.pill`, `.seg`, `.field`, `.card`, `.empty`, bottom tab bar, icon sizes. |
| `sheets.css` | Bottom sheets (`.modal`, `.sheet`, `.p-top`, `.p-close`), privacy box. |
| `notices.css` | "New version" bar, toast. |
| `today.css` | Today screen. |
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
| `state.js` | `lang`, `t()`, `tn()` (plural text), `esc()`, language and theme load/save. Saved app data comes in M1. |
| `dates.js` | Date formatting in the current language. |
| `render.js` | `applyStatic()`, `render()`, tabs (`showTab`, `TABS`), `openSheet`/`closeSheet`, `toast()`, `buzz()`. |
| `today.js` | Today screen. |
| `settings.js` | Settings sheet: language, theme, privacy note, version. |
| `offline.js` | Service worker registration, `navigator.storage.persist()`, new-version check. |

Rules that keep modules safe:
- **Top level = definitions only.** Anything that touches the page or storage (listeners, `localStorage`) goes
  inside a function, usually the file's `export function init()`, which `main.js` calls once. This is why
  `tools/check.js` can load every module in Node.
- **Adding a JS file:** import it where it's used (call its `init()` from `main.js` if it has one).
  **Adding a CSS file:** add its `<link>` to `index.html` before `responsive.css`. Either way add it to `SHELL`
  in `sw.js`. `node tools/check.js` fails if you forget.

## Saved data

`localStorage` keys: `smoketracker.lang` (`en`/`sr`), `smoketracker.theme` (`light`/`dark`, missing = auto).
The data key `smoketracker.v1` and its shape are defined in `PLAN.md` §4 and arrive in M1.
**Once real data exists, never rename or reshape fields without a migration** — add optional fields instead.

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

## Tests (run before every commit)

```bash
node tools/check.js   # modules load, both languages, keys, ids, icons, no emojis, offline list, no outside requests, unit tests
node tools/e2e.js     # real app in headless Chrome/Edge at 375×812; after every test: no JS errors, no sideways scroll
```

Add unit tests for new pure logic to `tools/check.js` and a browser scenario for every new screen or flow to
`tools/e2e/tests.js`. Service workers don't run in the tests; check offline by hand in Chrome/Edge
(DevTools → Application → Service workers → Offline).
