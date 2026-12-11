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
    todayEmpty: "Nothing logged yet today.",
    weekEmpty: "Your weekly statistics will appear here once you have logged a few days.",
    historyEmpty: "No entries yet. Everything you log will be listed here, day by day.",
    language: "Language",
    theme: "Theme",
    themeAuto: "Auto",
    themeLight: "Light",
    themeDark: "Dark",
    privacyTitle: "Where is my data?",
    privacyText: "Everything you log stays in this browser on this phone and is never sent anywhere. Clearing this site's data or uninstalling the app deletes it.",
    version: "Version {v}",
    updateReady: "New version — tap to refresh"
  },
  sr: {
    appTitle: "Dnevnik <span>pušenja</span>",
    settings: "Podešavanja",
    close: "Zatvori",
    tabToday: "Danas",
    tabWeek: "Nedelja",
    tabHistory: "Istorija",
    cravingsToday: ["želja danas", "želje danas", "želja danas"],
    todayEmpty: "Danas još ništa nije zapisano.",
    weekEmpty: "Nedeljna statistika će se pojaviti ovde kad zapišeš nekoliko dana.",
    historyEmpty: "Još nema unosa. Sve što zapišeš biće ovde, dan po dan.",
    language: "Jezik",
    theme: "Tema",
    themeAuto: "Automatski",
    themeLight: "Svetla",
    themeDark: "Tamna",
    privacyTitle: "Gde su moji podaci?",
    privacyText: "Sve što zapišeš ostaje u ovom pregledaču na ovom telefonu i nikad se nigde ne šalje. Brisanje podataka ovog sajta ili uklanjanje aplikacije ih briše.",
    version: "Verzija {v}",
    updateReady: "Nova verzija — dodirni za osvežavanje"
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
