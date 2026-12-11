// All UI text: I18N.en, then I18N.sr (Serbian, Latin script, ekavian, informal "ti"). Both must have the
// same keys and the same {placeholders} (tools/check.js checks this). Texts may contain <i data-icon="…">.
// A text that depends on a number is a list of 3 forms [one, few, many] — pick one with tn("key", n).
// No imports, so it is always ready first.

export const I18N = {
  en: {
    appTitle: "Smoke <span>Tracker</span>",
    settings: "Settings",
    close: "Close",
    tabToday: "Today",
    tabWeek: "Week",
    tabHistory: "History",
    cravingsToday: ["craving today", "cravings today", "cravings today"],
    wantOne: "I want one",
    wantHint: "Tap every time you want a cigarette, even if you don't smoke it.",
    lastCraving: "Last one at {time}",
    cravingCounted: "Craving counted",
    undo: "Undo",
    undone: "Undone",
    weekEmpty: "Your weekly statistics will appear here once you have logged a few days.",
    historyEmpty: "No entries yet. Everything you log will be listed here, day by day.",
    language: "Language",
    theme: "Theme",
    themeAuto: "Auto",
    themeLight: "Light",
    themeDark: "Dark",
    dayStartsAt: "New day starts at",
    dayStartsNote: "Anything you log after midnight but before this time counts for the day before.",
    privacyTitle: "Where is my data?",
    privacyText: "Everything you log stays in this browser on this phone and is never sent anywhere. Clearing this site's data or uninstalling the app deletes it.",
    version: "Version {v}",
    updateReady: "New version — tap to refresh",
    saveFailed: "Couldn't save: the browser's storage is full or blocked.",
    loadProblem: "Your saved data couldn't be read. A copy was kept aside."
  },
  sr: {
    appTitle: "Dnevnik <span>pušenja</span>",
    settings: "Podešavanja",
    close: "Zatvori",
    tabToday: "Danas",
    tabWeek: "Nedelja",
    tabHistory: "Istorija",
    cravingsToday: ["želja danas", "želje danas", "želja danas"],
    wantOne: "Želim jednu",
    wantHint: "Dodirni svaki put kad poželiš cigaretu, čak i ako je ne zapališ.",
    lastCraving: "Poslednja u {time}",
    cravingCounted: "Želja zapisana",
    undo: "Poništi",
    undone: "Poništeno",
    weekEmpty: "Nedeljna statistika će se pojaviti ovde kad zapišeš nekoliko dana.",
    historyEmpty: "Još nema unosa. Sve što zapišeš biće ovde, dan po dan.",
    language: "Jezik",
    theme: "Tema",
    themeAuto: "Automatski",
    themeLight: "Svetla",
    themeDark: "Tamna",
    dayStartsAt: "Novi dan počinje u",
    dayStartsNote: "Ono što zapišeš posle ponoći, a pre ovog sata, računa se u prethodni dan.",
    privacyTitle: "Gde su moji podaci?",
    privacyText: "Sve što zapišeš ostaje u ovom pregledaču na ovom telefonu i nikad se nigde ne šalje. Brisanje podataka ovog sajta ili uklanjanje aplikacije ih briše.",
    version: "Verzija {v}",
    updateReady: "Nova verzija — dodirni za osvežavanje",
    saveFailed: "Čuvanje nije uspelo: memorija pregledača je puna ili blokirana.",
    loadProblem: "Sačuvani podaci nisu mogli da se pročitaju. Kopija je sačuvana sa strane."
  }
};

// Which of the 3 forms [one, few, many] fits the number n.
// English: 1 → one, everything else → many. Serbian: 1, 21, 31… → one; 2–4, 22–24… → few; the rest → many
// (11–14 are always many).
export function pluralIndex(l, n) {
  n = Math.abs(Math.trunc(n));
  if (l !== "sr") return n === 1 ? 0 : 2;
  const d = n % 10, h = n % 100;
  if (d === 1 && h !== 11) return 0;
  if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return 1;
  return 2;
}
