# Smoke Tracker — plan

Status: **approved.** Done: M0 (skeleton), M1 (craving button), M2 ("I smoked"), M3 (check-in), M4 (history), M5 (backup), M6 (week stats), M7 (links). Next: M8.

## 1. The idea (translated from Serbian)

1. **Craving counter.** A part I tap every time I want a cigarette. It counts the taps for the day and
   always shows how many times today I've wanted to smoke.
2. **Cigarettes smoked.** A second part I tap every time I actually light a cigarette.
   - I can type the reason.
   - I pick a colour: **red** when the reason is more serious, **yellow** when it's just a small inconvenience.
   - **Green** for when I want a cigarette but don't smoke it, so I can see those too.
   - At the end of the week I get statistics, e.g. how many reds and how many yellows. The point is to
     push me to smoke less and to resist the urge now and then.
3. **Daily check-in, each rated 1–10:** energy, stress, how much I think the cigarettes helped,
   how satisfied I am with my productivity, guilt, how much I ate, stomach pain, and happiness.

## 2. Decisions already made

| Question | Decision |
|---|---|
| Platform | Phone web app (PWA): installable on the home screen, works offline, no app store. |
| Data | **Only on the phone** (browser `localStorage`). Nothing is sent anywhere. Backup = a file you export. |
| Green | **A craving is green by default.** If you then smoke, that craving turns red or yellow. |
| Folder | `C:\Users\kobys\Projects\smoke-tracker` |
| Languages | English + Serbian (Latin script, ekavian, informal "ti"), with a switch. |

## 3. Stack, and why

The same stack as `gym-tracker`, which is already known and working:

- **Plain HTML + CSS + JavaScript ES modules.** No framework, no bundler, no npm packages, no CDN.
  Edit a file, reload, done. Nothing to update or break in a year.
- **PWA**: `manifest.webmanifest` + service worker (`sw.js`), so it installs to the home screen and opens
  instantly offline. Tapping "I want one" must work in two seconds, anywhere, with no signal.
- **`localStorage`** for data (small: even 10 years of taps is well under 1 MB). `navigator.storage.persist()`
  asks the browser not to evict it.
- **Hosting: GitHub Pages**, like gym-tracker. Only the *code* is public; your entries never leave the phone.
  Note: a free GitHub Pages site needs a **public** repo, and its URL shows the repo name
  (`<user>.github.io/smoke-tracker`). If that feels too visible, pick a neutral repo name at deploy time
  (decided in M8, nothing depends on it before then).
- **No analytics, no external fonts, no third-party requests** at all.
- **Charts are hand-made SVG** (as in gym-tracker's `progress.js`), no chart library.
- **Tests copied from gym-tracker's tooling**: `tools/serve.js` (local server), `tools/check.js` (static checks
  + unit tests of the pure maths, runs in Node), `tools/e2e.js` (clicks through the real app in headless
  Chrome/Edge). Same rules as gym-tracker's `AGENTS.md` (all text through `t()`, both languages, no emojis,
  `esc()`/`textContent` for user text, colour tokens, 375 px phone first, tap targets ≥ 40 px).

## 4. Data model

One `localStorage` key, `smoketracker.v1`. Plus `smoketracker.lang` and `smoketracker.theme`, as in gym-tracker.

```js
state = {
  v: 1,                          // data version, for future migrations
  cravings: [                    // every urge, in time order
    {
      id: "k8f2…",               // uid()
      at: 1765459200000,         // when the urge was tapped (ms)
      smoke: null,               // null = resisted (green)
      // or, if a cigarette followed:
      // smoke: { at: 1765459800000, color: "red" | "yellow", reason: "fight with landlord" },
      auto: false                // true = no craving tap first; created by "I smoked" directly
    }
  ],
  checkins: {                    // one per day, keyed by day key
    "2026-12-11": {
      energy: 6, stress: 8, helped: 4, productivity: 5,
      guilt: 7, food: 5, stomach: 3, happiness: 5,   // each 1–10, or missing if skipped
      note: "",                  // optional free text
      at: 1765494000000          // last saved
    }
  },
  settings: {
    dayStartsAt: 4,              // hour; a cigarette at 01:30 belongs to the day before
    linkMinutes: 60,             // how long a craving stays "open" for a following cigarette
    dailyGoal: null              // optional max cigarettes per day (M8)
  },
  lastBackup: 0, backupSnooze: 0, onboarded: false
}
```

**Why one list instead of two:** every cigarette starts as a craving, so "red / yellow / green" are just three
outcomes of the same thing. That makes the numbers add up by construction:
`cravings = red + yellow + green`, and **resist rate = green ÷ cravings**.

**Linking rule (the "green by default" choice):**

- **"I want one"** adds a craving with `smoke: null`. The counter goes up.
- **"I smoked"** attaches the cigarette to the **newest open craving** (one with no smoke, tapped within the
  last `linkMinutes`). A toast says which one ("Craving at 14:32 → smoked") with **Undo**.
- If there is no open craving, it creates one with `auto: true` (you craved it, you just didn't tap first).
- While a craving is still open it is drawn **outlined green** ("still deciding"); after `linkMinutes` it is
  solid green. Stats count it as green either way; a later cigarette simply flips it.
- Everything can be edited afterwards (time, colour, reason, or "this was a resisted craving after all").

**Day key** = local date of `at − dayStartsAt hours`, so late nights count toward the day they belong to.
Weeks are Monday–Sunday (ISO), as in gym-tracker.

**Rule for the future:** never rename or reshape fields without a migration in `normalizeState()`; add new
optional fields instead (same rule as gym-tracker).

## 5. Screens

Bottom tab bar with three tabs (**Today · Week · History**) and a settings icon in the header.

### Today (home screen)
- Big number: **"5 cravings today"**, with the split underneath: *2 smoked (1 red, 1 yellow) · 3 resisted*.
- Two large buttons, reachable by thumb: **"I want one"** and **"I smoked"**.
- A strip of today's dots in time order (green / outlined green / yellow / red), each with a small letter or
  shape too, so it never relies on colour alone. Tap a dot to edit it.
- Optional goal line (M8): "3 of 8 today".
- **Check-in card**: from 18:00 (or once something was logged) it says "How was today?"; once done it shows
  the 8 values in a compact row and can be reopened.

### "I smoked" sheet (bottom sheet)
- Reason field (optional) with chips of your 6 most-used recent reasons, so it's one tap in the moment.
- Two big buttons that also save: **Red — serious** and **Yellow — small thing**.
- Time (defaults to now; change it to log a cigarette after the fact).
- Line showing which open craving it will link to, with "don't link" option.

### Daily check-in sheet
- 8 rows, each a 1–10 slider with a large thumb and the number shown; a row stays "not set" until touched
  (skipping one is fine).
- Labels make the direction clear: for stress, guilt and stomach pain **higher = worse**; for "how much I ate"
  neither is better. The colour of the number follows that direction.
- Optional note. Date at the top, so a missed day can be filled in the next morning.

### Week (stats)
Week navigator (‹ this week ›), then sections described in §6.

### History
Days listed newest first: each day's dots + check-in summary. Tap a day to see every entry; edit, delete, or add
a missed one with a time.

### Settings
Language, theme (auto / light / dark), day starts at, link window, daily goal, export / import / CSV, delete all
data (with typed confirmation), "where is my data" explanation.

### First visit
Three short cards: what the buttons do, what red / yellow / green mean, and that data stays on this phone
(so back it up).

**Tone:** neutral and kind. A red day isn't a failure; the app never scolds (you're already tracking guilt).
Encouragement is about greens and trends ("6 resisted this week, 2 more than last week").

## 6. Weekly statistics and charts

All maths lives in a pure `stats.js` (no page access), so `check.js` can unit-test it.

**This week, at a glance (cards):**
- Cravings, smoked, red, yellow, green, resist rate — each with the change vs. last week (▲/▼ as icons).
- Average cigarettes per day; longest time between two cigarettes this week.

**Charts:**
1. **Per day, stacked bars** (Mon–Sun): green / yellow / red per day.
2. **Time of day**: cravings per hour (bars by hour, split smoked vs. resisted) — shows *when* the hard
   moments are.
3. **Top reasons**: the most common reasons with counts and their red/yellow split (reasons grouped
   case-insensitively; similar wording is your own call).
4. **Check-in averages for the week**: the 8 ratings as small bars, with last week's value as a tick.
5. **8-week trend** (M8): cigarettes per day and resist rate, one line each.

Colours: red, amber and green chosen to stay distinct in light and dark mode and for colour-blind eyes, and
every mark also carries a shape or label, never colour alone.

**How the daily ratings relate to cigarettes (the "links" section):**
- Data: for each day that has a check-in, pair each rating with that day's cigarettes (and resist rate).
- Window: the last 4 weeks (selectable 4 / 8 / all), because one week is only 7 points.
- For each of the 8 ratings, show it in **plain words first**:
  *"On high-stress days (7–10) you smoked 9.2 on average; on low-stress days (1–4), 5.1."*
- Then a strength label from the **Spearman rank correlation** (suits 1–10 ratings and small samples):
  none / weak / moderate / strong, with the number of days used. Tap a rating to see its **scatter plot**
  (rating on x, cigarettes on y, one dot per day).
- Needs at least **7 days** with both a check-in and data; below that it says how many more days are needed
  instead of showing noise.
- A special comparison for **"how much cigarettes helped"**: does a high "helped" score line up with lower
  stress or higher happiness on the same day, or not? That shows whether the felt help matches the other ratings.
- A fixed one-line caveat: these are patterns, not causes (e.g. guilt is high *because* of smoking, not the
  other way round), and ratings are entered in the evening, after the day's cigarettes.

## 7. Export and backup

Because the data lives only on the phone, losing the phone or clearing the browser = losing everything.
So backup gets real attention:

- **Export backup (JSON)**: the full `state`, named `smoke-tracker-2026-12-11.json`. On the phone it opens the
  share sheet (Web Share API) so you can save it to Drive / Files / send to yourself; on desktop it downloads.
- **Restore**: pick a file → it is checked and shows what it contains ("214 cravings, 61 check-ins, Oct 3 – Dec 11")
  → choose **Replace** or **Merge** (merge by `id`, newer wins). Never silently overwrites.
- **CSV export** for spreadsheets: `cravings.csv` (date, time, outcome, colour, reason, smoked at) and
  `checkins.csv` (date + the 8 ratings + note).
- **Backup reminder** card (as in gym-tracker) if the last backup is older than 7 days and there's new data;
  "Later" hides it for 3 days.
- `navigator.storage.persist()` on first use. Settings explains plainly: installed to the home screen = safe
  from automatic cleanup; "clear site data" or uninstalling deletes it.

## 8. Files (planned layout)

```
smoke-tracker/
  index.html  manifest.webmanifest  sw.js  icon-192.png  icon-512.png  apple-touch-icon.png
  AGENTS.md  CLAUDE.md  PLAN.md  package.json  THIRD_PARTY_LICENSES.md
  css/  tokens.css base.css sheets.css today.css checkin.css stats.css history.css responsive.css
  js/   main.js version.js dom.js state.js dates.js i18n.js icons.js
        events.js     (add craving, add smoke, linking rule, edit/delete — pure + save)
        today.js      (Today screen)    smoked.js (the "I smoked" sheet)
        checkin.js    history.js        settings.js  welcome.js
        stats.js      (pure maths: weekly totals, reasons, hours, Spearman, high/low comparison)
        charts.js     (SVG bars, lines, scatter)     week.js (Week screen)
        backup.js     (export, restore, CSV, reminder)   offline.js
  tools/ serve.js check.js e2e.js e2e/tests.js
```

`gym-tracker`'s `serve.js`, `check.js`, `e2e.js`, `offline.js`, `icons.js` and the sheet/toast/theme CSS are
copied and trimmed, not shared (each app stays self-contained).

## 9. Milestones

Each one ends with something you can open on the phone and try, and with `node tools/check.js` and
`node tools/e2e.js` passing. Commit after each.

| # | Milestone | Done when | Tests added |
|---|---|---|---|
| **M0** | **Skeleton.** `git init`, tooling copied from gym-tracker, `index.html`, manifest, service worker, icons, EN/SR switch, theme, empty Today, `AGENTS.md`. | App opens at 375 px, installs, works offline, language and theme switch. | check.js: every string in both languages, no emojis, every file in the SW list. |
| **M1** | **Craving button.** Data model, `state.js` load/save/normalize, "I want one", today's counter, undo toast, day key with `dayStartsAt`. | Tapping counts; survives reload; a tap at 01:30 counts for yesterday. | Unit: `dayKey()`, normalize of missing/broken data. E2E: tap, reload, undo. |
| **M2** | **"I smoked".** Sheet with reason + recent chips, red/yellow, linking rule, `auto` cravings, today's dots strip, tap a dot to edit/delete. | Craving then smoke → one yellow/red; smoke alone → auto craving; old craving (> 60 min) stays green. | Unit: linking rule edge cases. E2E: full flow + edit. |
| **M3** | **Daily check-in.** Sheet with 8 sliders, skip allowed, note, fill in a past date; card on Today. | Saved per day, reopens with values, yesterday can be filled in. | E2E: save, edit, past day. |
| **M4** | **History.** Day list, day detail, add a missed entry with a time, edit/delete anything. | Past days can be corrected fully. | E2E: add past cigarette, delete one. |
| **M5** | **Backup.** JSON export/share, restore with preview + replace/merge, CSV, reminder, `storage.persist()`. | Export → delete all → restore gives identical data. | Unit: merge by id. E2E: round trip. |
| **M6** | **Week stats.** Week navigator, summary cards vs last week, per-day stacked bars, time-of-day chart, top reasons, check-in averages. | Numbers match a hand-counted test week. | Unit: weekly totals on fixed data. |
| **M7** | **Links between ratings and smoking.** High/low comparison sentences, Spearman labels, scatter per rating, "helped" comparison, 7-day minimum message. | Sensible output on fixed sample data; graceful with few days. | Unit: Spearman (incl. ties), thresholds. |
| **M8** | **Trends, goal, polish, deploy.** 8-week trends, optional daily goal, welcome cards, final 375 px pass, pick repo name, push to GitHub Pages (your go-ahead first). | Installed on your phone from the live URL. | E2E: welcome flow. |

Useful from **M2** on (you can start tracking before stats exist; the data is kept and the stats in M6–M7 work on it).

## 10. Not planned (possible later)

- Push notifications / evening reminder: needs a server for reliable push on a PWA; the in-app card covers it.
- Home-screen widget for one-tap logging: not possible for a PWA (would need a native Android app).
- Sync between devices: deliberately left out (data stays on the phone); export/restore moves data by hand.
- PIN lock: in a client-only app it would only be cosmetic; the phone's own lock is the real protection.
- Money saved / health milestones after quitting: easy to add later from the same data (price per pack in settings).
