// Finds a Chrome / Chromium / Edge to run headless (browser tests, icon drawing). CHROME=path overrides.
import fs from "node:fs";
import { execSync } from "node:child_process";

export function findChrome() {
  const candidates = [
    process.env.CHROME,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
  ].filter(Boolean);
  for (const c of candidates) if (fs.existsSync(c)) return c;
  for (const bin of ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"]) {
    try { return execSync("command -v " + bin, { stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch (e) {}
  }
  return null;
}
