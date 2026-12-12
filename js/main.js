// Startup — the only file index.html loads. Importing it pulls in every other module.
// Order: language + theme + saved data → connect every screen's buttons (init) → texts → draw → background jobs.

import { loadProblem, loadState, onSaveFailed, t } from "./state.js";
import { applyStatic, render, toast, init as initRender } from "./render.js";
import { init as initToday } from "./today.js";
import { init as initSmoked } from "./smoked.js";
import { init as initEntry } from "./entry.js";
import { init as initCheckin } from "./checkin.js";
import { init as initHistory } from "./history.js";
import { init as initFiles } from "./files.js";
import { init as initWeek } from "./week.js";
import { init as initLinks } from "./links.js";
import { init as initTrends } from "./trends.js";
import { maybeWelcome, init as initWelcome } from "./welcome.js";
import { init as initSettings } from "./settings.js";
import { protectStorage, init as initOffline } from "./offline.js";

loadState();
initRender(); initToday(); initSmoked(); initEntry(); initCheckin(); initHistory(); initFiles(); initWeek(); initLinks(); initTrends(); initWelcome(); initSettings(); initOffline();
onSaveFailed(() => toast(t("saveFailed"), "alert-triangle")); // every time: an unsaved tap must never look saved
applyStatic();
render();
protectStorage();
if (loadProblem) toast(t("loadProblem"), "alert-triangle");
else maybeWelcome();
window.__smoke = { ready: true }; // lets the automated browser tests know startup finished
