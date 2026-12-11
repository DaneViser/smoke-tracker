// Startup — the only file index.html loads. Importing it pulls in every other module.
// Order: language + theme → connect every screen's buttons (init) → texts → draw → background jobs.

import { loadState } from "./state.js";
import { applyStatic, render, init as initRender } from "./render.js";
import { init as initSettings } from "./settings.js";
import { protectStorage, init as initOffline } from "./offline.js";

loadState();
initRender(); initSettings(); initOffline();
applyStatic();
render();
protectStorage();
window.__smoke = { ready: true }; // lets the automated browser tests know startup finished
