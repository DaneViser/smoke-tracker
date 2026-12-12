// Hand-made SVG charts and bar rows (no chart library). Follows the dataviz rules: thin bars anchored to
// the baseline with a 4px rounded top, a 2px gap between stacked parts, a quiet grid, text in text colours
// (never the series colour), a tooltip on every bar (tap on phones, hover with a mouse), and colour never
// the only clue (legend with icons, plus a table view on the Week screen).

import { esc } from "./state.js";

// A round top value and step for an axis that has to reach `max` (about 3 grid lines).
export function niceScale(max) {
  if (!(max > 0)) return { top: 1, step: 1 };
  const raw = max / 3, mag = Math.pow(10, Math.floor(Math.log10(raw))), r = raw / mag;
  const step = Math.max(1, (r <= 1 ? 1 : r <= 2 ? 2 : r <= 5 ? 5 : 10) * mag);
  return { top: Math.ceil(max / step) * step, step };
}

// A column part with rounded top corners; the bottom stays square on the baseline.
const topRounded = (x, y, w, h, r) => {
  r = Math.min(r, w / 2, h);
  return '<path d="M' + x + "," + (y + h) + "V" + (y + r) + "Q" + x + "," + y + " " + (x + r) + "," + y + "H" + (x + w - r) + "Q" + (x + w) + "," + y + " " + (x + w) + "," + (y + r) + "V" + (y + h) + 'Z"';
};
const f1 = n => Math.round(n * 10) / 10;

// Stacked columns. cols: [{ label, parts: { red, yellow, green }, tip, faded }]; order = bottom → top.
// opts: width, height, showTotals, labelEvery (draw every n-th label), maxBar.
export function stackedColumns(cols, opts) {
  const W = Math.max(200, Math.round(opts.width)), H = opts.height, order = opts.order || ["red", "yellow", "green"];
  const padL = 24, padB = 22, padT = opts.showTotals ? 18 : 8, plotW = W - padL, plotH = H - padB - padT, base = padT + plotH;
  const totals = cols.map(c => order.reduce((s, k) => s + (c.parts[k] || 0), 0));
  const { top, step } = niceScale(Math.max(...totals, 1));
  const slot = plotW / cols.length, bw = Math.max(3, Math.min(opts.maxBar || 28, slot - Math.max(2, slot * 0.28)));
  let s = '<svg class="chart-svg" viewBox="0 0 ' + W + " " + H + '" width="' + W + '" height="' + H + '" role="img" aria-hidden="true">';
  for (let v = 0; v <= top; v += step) {
    const y = f1(base - (v / top) * plotH);
    s += '<line class="grid' + (v === 0 ? " base" : "") + '" x1="' + padL + '" x2="' + W + '" y1="' + y + '" y2="' + y + '"/>';
    s += '<text class="ax" x="' + (padL - 6) + '" y="' + (y + 4) + '" text-anchor="end">' + v + "</text>";
  }
  cols.forEach((c, i) => {
    const x = f1(padL + i * slot + (slot - bw) / 2), cx = f1(padL + i * slot + slot / 2);
    let y = base, drawn = 0;
    const parts = order.filter(k => c.parts[k] > 0);
    parts.forEach((k, j) => {
      const h = (c.parts[k] / top) * plotH, gap = drawn ? 2 : 0, hh = Math.max(1, h - gap);
      const yy = f1(y - h);
      s += j === parts.length - 1
        ? topRounded(x, yy, f1(bw), f1(hh), 4) + ' class="f-' + k + (c.faded ? " faded" : "") + '"/>'
        : '<rect class="f-' + k + (c.faded ? " faded" : "") + '" x="' + x + '" y="' + yy + '" width="' + f1(bw) + '" height="' + f1(hh) + '"/>';
      y -= h; drawn++;
    });
    if (opts.showTotals && totals[i]) s += '<text class="val" x="' + cx + '" y="' + f1(y - 5) + '" text-anchor="middle">' + totals[i] + "</text>";
    if (c.label && (!opts.labelEvery || i % opts.labelEvery === 0)) s += '<text class="ax" x="' + cx + '" y="' + (H - 6) + '" text-anchor="middle">' + esc(c.label) + "</text>";
    s += '<rect class="hit" x="' + f1(padL + i * slot) + '" y="0" width="' + f1(slot) + '" height="' + H + '" data-tip="' + esc(c.tip) + '"/>';
  });
  return s + "</svg>";
}

// Line chart for trends: points [{ label, v (number or null), tip }]; one series; gaps where v is null.
export function lineChart(pts, opts) {
  const W = Math.max(200, Math.round(opts.width)), H = opts.height, padL = 30, padR = 10, padB = 22, padT = 10;
  const plotW = W - padL - padR, plotH = H - padB - padT, base = padT + plotH;
  const vals = pts.map(p => p.v).filter(v => v != null);
  const sc = opts.top ? { top: opts.top, step: opts.step } : niceScale(Math.max(...vals, 1));
  const X = i => f1(padL + (pts.length === 1 ? plotW / 2 : (i / (pts.length - 1)) * plotW));
  const Y = v => f1(base - (v / sc.top) * plotH);
  let s = '<svg class="chart-svg" viewBox="0 0 ' + W + " " + H + '" width="' + W + '" height="' + H + '" role="img" aria-hidden="true">';
  for (let v = 0; v <= sc.top + 1e-9; v += sc.step) {
    s += '<line class="grid' + (v === 0 ? " base" : "") + '" x1="' + padL + '" x2="' + (W - padR) + '" y1="' + Y(v) + '" y2="' + Y(v) + '"/>';
    s += '<text class="ax" x="' + (padL - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + (opts.fmt ? opts.fmt(v) : v) + "</text>";
  }
  let d = "", pen = false;
  pts.forEach((p, i) => { if (p.v == null) { pen = false; return; } d += (pen ? "L" : "M") + X(i) + "," + Y(p.v); pen = true; });
  if (d) s += '<path class="line" d="' + d + '"/>';
  pts.forEach((p, i) => {
    if (p.v != null) s += '<circle class="pt" cx="' + X(i) + '" cy="' + Y(p.v) + '" r="4"/>';
    if (p.label) s += '<text class="ax" x="' + X(i) + '" y="' + (H - 6) + '" text-anchor="middle">' + esc(p.label) + "</text>";
    const half = plotW / Math.max(1, pts.length - 1) / 2;
    s += '<rect class="hit" x="' + f1(X(i) - half) + '" y="0" width="' + f1(half * 2) + '" height="' + H + '" data-tip="' + esc(p.tip) + '"/>';
  });
  return s + "</svg>";
}

// Scatter (M7): points [{ x: 1–10, y, tip }]; x axis fixed 1–10.
export function scatter(pts, opts) {
  const W = Math.max(200, Math.round(opts.width)), H = opts.height, padL = 30, padR = 12, padB = 30, padT = 10;
  const plotW = W - padL - padR, plotH = H - padB - padT, base = padT + plotH;
  const sc = niceScale(Math.max(...pts.map(p => p.y), 1));
  const X = x => f1(padL + ((x - 1) / 9) * plotW), Y = y => f1(base - (y / sc.top) * plotH);
  let s = '<svg class="chart-svg" viewBox="0 0 ' + W + " " + H + '" width="' + W + '" height="' + H + '" role="img" aria-hidden="true">';
  for (let v = 0; v <= sc.top; v += sc.step) {
    s += '<line class="grid' + (v === 0 ? " base" : "") + '" x1="' + padL + '" x2="' + (W - padR) + '" y1="' + Y(v) + '" y2="' + Y(v) + '"/>';
    s += '<text class="ax" x="' + (padL - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + v + "</text>";
  }
  for (const x of [1, 4, 7, 10]) s += '<text class="ax" x="' + X(x) + '" y="' + (base + 16) + '" text-anchor="middle">' + x + "</text>";
  if (opts.xLabel) s += '<text class="ax" x="' + f1(padL + plotW / 2) + '" y="' + (H - 2) + '" text-anchor="middle">' + esc(opts.xLabel) + "</text>";
  // same spot twice → nudge sideways so every day stays visible
  const seen = new Map();
  for (const p of pts) {
    const k = p.x + "," + p.y, n = seen.get(k) || 0; seen.set(k, n + 1);
    const dx = n ? (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 7 : 0;
    s += '<circle class="pt" cx="' + f1(X(p.x) + dx) + '" cy="' + Y(p.y) + '" r="5"/>';
    s += '<circle class="hit" cx="' + f1(X(p.x) + dx) + '" cy="' + Y(p.y) + '" r="14" data-tip="' + esc(p.tip) + '"/>';
  }
  return s + "</svg>";
}

// Tooltips for everything with data-tip inside `box` (a .chart with a <div class="tip">): hover with a mouse,
// tap on a phone. Tapping elsewhere hides it.
export function attachTips(box) {
  const tip = document.createElement("div");
  tip.className = "tip"; tip.hidden = true; tip.setAttribute("role", "status");
  box.appendChild(tip);
  let current = null;
  const show = el => {
    current = el;
    tip.textContent = el.getAttribute("data-tip");
    tip.hidden = false;
    const b = box.getBoundingClientRect(), r = el.getBoundingClientRect();
    const w = tip.offsetWidth, left = Math.min(Math.max(r.left + r.width / 2 - b.left - w / 2, 0), b.width - w);
    tip.style.left = left + "px";
    box.querySelectorAll(".on").forEach(x => x.classList.remove("on"));
    el.classList.add("on");
  };
  const hide = () => { current = null; tip.hidden = true; box.querySelectorAll(".on").forEach(x => x.classList.remove("on")); };
  box.addEventListener("pointerover", e => { if (e.pointerType === "mouse") { const el = e.target.closest("[data-tip]"); if (el) show(el); } });
  box.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") hide(); });
  box.addEventListener("click", e => { const el = e.target.closest("[data-tip]"); if (!el) return hide(); if (el === current && !tip.hidden) hide(); else show(el); });
}
