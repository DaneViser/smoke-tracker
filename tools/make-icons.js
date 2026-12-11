// Draws icon.svg into the three app icon PNGs with headless Chrome/Edge (no packages needed).
// Run after changing icon.svg:   node tools/make-icons.js     then bump CACHE in sw.js.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { findChrome } from "./chrome.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const chrome = findChrome();
if (!chrome) { console.error("No Chrome/Chromium/Edge found. Set CHROME=/path/to/chrome"); process.exit(1); }

const svg = fs.readFileSync(path.join(ROOT, "icon.svg"), "utf8");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "smoke-icons-"));
for (const [file, size] of [["icon-512.png", 512], ["icon-192.png", 192], ["apple-touch-icon.png", 180]]) {
  const page = path.join(tmp, "icon.html");
  fs.writeFileSync(page, '<!doctype html><style>html,body{margin:0;overflow:hidden}svg{display:block;width:' + size + 'px;height:' + size + 'px}</style>' + svg);
  const out = path.join(ROOT, file);
  const r = spawnSync(chrome, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1",
    "--user-data-dir=" + path.join(tmp, "profile"), "--window-size=" + size + "," + size, "--screenshot=" + out, page], { stdio: "ignore" });
  if (r.status !== 0 || !fs.existsSync(out)) { console.error("Could not draw " + file); process.exit(1); }
  console.log("  " + file + " (" + size + "×" + size + ")");
}
try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
