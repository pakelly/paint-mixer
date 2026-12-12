#!/usr/bin/env node
/**
 * 12-Paint Starter Collection Analysis
 *
 * Evaluates five candidate 12-paint collections for coverage
 * across a representative color gamut using Spectral.js mixing and CIEDE2000.
 */

import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const spectral = require('/tmp/node_modules/spectral.js/spectral.js');
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const __basedir = path.resolve(__dirname, '..');

// ─── Color Science Utilities ─────────────────────────────────────────────────

function srgbToLinear(c) {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

const M = [
  [0.4124564, 0.3575761, 0.1804375],
  [0.2126729, 0.7151522, 0.0721750],
  [0.0193339, 0.1191920, 0.9503041],
];

function rgbLinearToXyz(r, g, b) {
  return [
    M[0][0] * r + M[0][1] * g + M[0][2] * b,
    M[1][0] * r + M[1][1] * g + M[1][2] * b,
    M[2][0] * r + M[2][1] * g + M[2][2] * b,
  ];
}

const REF_X = 0.95047, REF_Y = 1.0, REF_Z = 1.08883;

function labF(t) {
  return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
}

function labFInv(t) {
  return t > 0.206893 ? t * t * t : (t - 16 / 116) / 7.787;
}

function xyzToLab(x, y, z) {
  const fx = labF(x / REF_X), fy = labF(y / REF_Y), fz = labF(z / REF_Z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

function rgbToLab(rgb) {
  const r = srgbToLinear(rgb[0] / 255);
  const g = srgbToLinear(rgb[1] / 255);
  const b = srgbToLinear(rgb[2] / 255);
  const [x, y, z] = rgbLinearToXyz(r, g, b);
  return xyzToLab(x, y, z);
}

function ciede2000(l1, l2) {
  const [L1, a1, b1] = l1, [L2, a2, b2] = l2;
  const C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2);
  const Cbar = (C1 + C2) / 2;
  const Cbar7 = Math.pow(Cbar, 7);
  const G = 0.5 * (1 - Math.sqrt(Cbar7 / (Cbar7 + Math.pow(25, 7))));
  const a1p = a1 * (1 + G), a2p = a2 * (1 + G);
  const C1p = Math.hypot(a1p, b1), C2p = Math.hypot(a2p, b2);
  let h1p = Math.atan2(b1, a1p) * 180 / Math.PI;
  if (h1p < 0) h1p += 360;
  let h2p = Math.atan2(b2, a2p) * 180 / Math.PI;
  if (h2p < 0) h2p += 360;
  const dLp = L2 - L1, dCp = C2p - C1p;
  let dhp = 0;
  if (C1p * C2p !== 0) {
    let d = h2p - h1p;
    if (d > 180) d -= 360;
    else if (d < -180) d += 360;
    dhp = d;
  }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin(dhp * Math.PI / 360);
  const Lbarp = (L1 + L2) / 2, Cbarp = (C1p + C2p) / 2;
  let hbarp = 0;
  if (C1p * C2p !== 0) {
    hbarp = (h1p + h2p) / 2;
    if (Math.abs(h1p - h2p) > 180) {
      if (h1p + h2p < 360) hbarp += 180;
      else hbarp -= 180;
    }
  }
  const T = 1 - 0.17 * Math.cos((hbarp - 30) * Math.PI / 180)
    + 0.24 * Math.cos(2 * hbarp * Math.PI / 180)
    - 0.32 * Math.cos((3 * hbarp + 6) * Math.PI / 180)
    - 0.20 * Math.cos((4 * hbarp - 63) * Math.PI / 180);
  const dTheta = 30 * Math.exp(-Math.pow((hbarp - 275) / 25, 2));
  const RC = 2 * Math.sqrt(Math.pow(Cbarp, 7) / (Math.pow(Cbarp, 7) + Math.pow(25, 7)));
  const SL = 1 + (0.015 * Math.pow(Lbarp - 50, 2)) / Math.sqrt(20 + Math.pow(Lbarp - 50, 2));
  const SC = 1 + 0.045 * Cbarp;
  const SH = 1 + 0.015 * Cbarp * T;
  const RT = -Math.sin(2 * dTheta * Math.PI / 180) * RC;
  const dLpSL = dLp / SL, dCpSC = dCp / SC, dHpSH = dHp / SH;
  return Math.sqrt(dLpSL * dLpSL + dCpSC * dCpSC + dHpSH * dHpSH + RT * dCpSC * dHpSH);
}

function hslToRgb(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hp = h / 60;
  const x = c * (1 - Math.abs(hp % 2 - 1));
  let r, g, b;
  if (hp < 1) { r = c; g = x; b = 0; }
  else if (hp < 2) { r = x; g = c; b = 0; }
  else if (hp < 3) { r = 0; g = c; b = x; }
  else if (hp < 4) { r = 0; g = x; b = c; }
  else if (hp < 5) { r = x; g = 0; b = c; }
  else { r = c; g = 0; b = x; }
  const m = l - c / 2;
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}

// ─── Spectral.js Color Memoization ───────────────────────────────────────────

const _spColorCache = new Map();
function spColor(hex) {
  if (!_spColorCache.has(hex)) {
    _spColorCache.set(hex, new spectral.Color(hex));
  }
  return _spColorCache.get(hex);
}

// ─── Paint Data ──────────────────────────────────────────────────────────────

function loadPaints() {
  const html = fs.readFileSync(path.join(__basedir, 'paint-mixer.html'), 'utf8');
  const start = html.indexOf('const ALL_PAINTS = [');
  const arrayStart = html.indexOf('[', start);
  let depth = 0, end = arrayStart;
  for (let i = arrayStart; i < html.length; i++) {
    if (html[i] === '[') depth++;
    else if (html[i] === ']') { depth--; if (depth === 0) { end = i + 1; break; } }
  }
  const allPaints = JSON.parse(html.slice(arrayStart, end));
  return allPaints.filter(p => p.type !== 'Metallic');
}

function rgbToHsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  const v = max;
  return [h, s * 100, v * 100];
}

function ensureHSV(paints) {
  for (const p of paints) {
    if (p.h === undefined || p.h === null) {
      const r = p.r !== undefined ? p.r : parseInt(p.hex.slice(1, 3), 16);
      const g = p.g !== undefined ? p.g : parseInt(p.hex.slice(3, 5), 16);
      const b = p.b !== undefined ? p.b : parseInt(p.hex.slice(5, 7), 16);
      const [h, s, v] = rgbToHsv(r, g, b);
      p.h = h; p.s = s; p.v = v;
    }
  }
}

// ─── Mix Evaluation ──────────────────────────────────────────────────────────

function spectralMixRgb(paints, ratios) {
  const args = [];
  for (let i = 0; i < paints.length; i++) {
    const r = ratios[i];
    if (r <= 0) continue;
    args.push([spColor(paints[i].hex), r]);
  }
  if (args.length === 0) return [0, 0, 0];
  const m = spectral.mix(...args);
  const rgb = m.sRGB;
  return [rgb[0], rgb[1], rgb[2]];
}

const GRID5 = [0, 0.2, 0.4, 0.6, 0.8, 1.0];

const RATIO_PAIRS_5 = [];
for (const r1 of GRID5) RATIO_PAIRS_5.push([r1, 1 - r1]);

const RATIO_TRIPLES_5 = [];
for (const r1 of GRID5) {
  for (const r2 of GRID5) {
    const r3 = 1 - r1 - r2;
    if (r3 >= -0.001) RATIO_TRIPLES_5.push([r1, r2, Math.max(0, r3)]);
  }
}

function bestMixDeltaE_3paint(paints, targetLab) {
  let bestD = Infinity;
  const n = paints.length;
  for (let i = 0; i < n; i++) {
    const mixRgb = spectralMixRgb([paints[i]], [1]);
    const d = ciede2000(rgbToLab(mixRgb), targetLab);
    if (d < bestD) bestD = d;
  }
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      for (const [r1, r2] of RATIO_PAIRS_5) {
        const d = ciede2000(rgbToLab(spectralMixRgb([paints[i], paints[j]], [r1, r2])), targetLab);
        if (d < bestD) bestD = d;
      }
    }
  }
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      for (let k = j + 1; k < n; k++) {
        for (const [r1, r2, r3] of RATIO_TRIPLES_5) {
          const d = ciede2000(rgbToLab(spectralMixRgb([paints[i], paints[j], paints[k]], [r1, r2, r3])), targetLab);
          if (d < bestD) bestD = d;
        }
      }
    }
  }
  return bestD;
}

function bestMixDeltaE_2paint(paints, targetLab) {
  let bestD = Infinity;
  const n = paints.length;
  for (let i = 0; i < n; i++) {
    const d = ciede2000(rgbToLab(spectralMixRgb([paints[i]], [1])), targetLab);
    if (d < bestD) bestD = d;
  }
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      for (const [r1, r2] of RATIO_PAIRS_5) {
        const d = ciede2000(rgbToLab(spectralMixRgb([paints[i], paints[j]], [r1, r2])), targetLab);
        if (d < bestD) bestD = d;
      }
    }
  }
  return bestD;
}

// ─── Target Gamut ────────────────────────────────────────────────────────────

function generateTargets() {
  const targets = [];
  const hues = [];
  for (let h = 0; h < 360; h += 15) hues.push(h);
  const sats = [0.20, 0.40, 0.60, 0.80, 1.00];
  const vals = [0.33, 0.50, 0.67];
  for (const h of hues) {
    for (const s of sats) {
      for (const l of vals) {
        const rgb = hslToRgb(h, s, l);
        targets.push({ h, s, l, rgb, lab: rgbToLab(rgb) });
      }
    }
  }
  return targets;
}

// ─── Evaluate a Collection ───────────────────────────────────────────────────

function evaluateCollection(paints, targets, label) {
  console.log(`\n  Evaluating: ${label}`);
  console.log(`  Paints (${paints.length}): ${paints.map(p => p.name).join(', ')}`);
  const results = [];
  let covered = 0, totalDelta = 0;
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    const dE = bestMixDeltaE_3paint(paints, t.lab);
    const isCovered = dE < 5.0;
    if (isCovered) covered++;
    totalDelta += dE;
    results.push({ ...t, dE, covered: isCovered });
    if ((i + 1) % 60 === 0) console.log(`    Progress: ${i + 1}/${targets.length} (${covered} covered)`);
  }
  const avgDelta = totalDelta / targets.length;
  const coveragePct = (covered / targets.length) * 100;
  const worst = [...results].sort((a, b) => b.dE - a.dE).slice(0, 10);
  const segments = { R: [345, 15], O: [15, 75], Y: [75, 135], G: [135, 195], B: [195, 255], V: [255, 345] };
  const segStats = {};
  for (const [name, [lo, hi]] of Object.entries(segments)) {
    const segR = results.filter(r => name === 'R' ? (r.h >= 345 || r.h < 15) : r.h >= lo && r.h < hi);
    const segC = segR.filter(r => r.covered).length;
    segStats[name] = { total: segR.length, covered: segC, pct: segR.length ? (segC / segR.length) * 100 : 0, avgDelta: segR.length ? segR.reduce((s, r) => s + r.dE, 0) / segR.length : 0 };
  }
  return { label, paints: paints.map(p => ({ name: p.name, hex: p.hex, brand: p.brand, h: p.h, s: p.s, v: p.v })), coveragePct, covered, total: targets.length, avgDelta, worst, segStats };
}

// ─── Hue helpers ─────────────────────────────────────────────────────────────

function hueDist(h1, h2) { return Math.min(Math.abs(h1 - h2), 360 - Math.abs(h1 - h2)); }
function findByName(paints, name) { return paints.find(p => p.name === name); }

// ─── RBY Split-12 ────────────────────────────────────────────────────────────

function buildRBYSplit12(paints) {
  console.log('\n  Building RBY Split-12...');
  const result = [];
  const slots = [
    { primary: 'Red', temp: 'warm', value: 'high', hueMin: 0, hueMax: 20, preferHue: 10 },
    { primary: 'Red', temp: 'warm', value: 'low', hueMin: 0, hueMax: 20, preferHue: 10 },
    { primary: 'Red', temp: 'cool', value: 'high', hueMin: 340, hueMax: 360, preferHue: 350 },
    { primary: 'Red', temp: 'cool', value: 'low', hueMin: 340, hueMax: 360, preferHue: 350 },
    { primary: 'Blue', temp: 'warm', value: 'high', hueMin: 240, hueMax: 270, preferHue: 255 },
    { primary: 'Blue', temp: 'warm', value: 'low', hueMin: 240, hueMax: 270, preferHue: 255 },
    { primary: 'Blue', temp: 'cool', value: 'high', hueMin: 190, hueMax: 220, preferHue: 205 },
    { primary: 'Blue', temp: 'cool', value: 'low', hueMin: 190, hueMax: 220, preferHue: 205 },
    { primary: 'Yellow', temp: 'warm', value: 'high', hueMin: 30, hueMax: 50, preferHue: 40 },
    { primary: 'Yellow', temp: 'warm', value: 'low', hueMin: 30, hueMax: 50, preferHue: 40 },
    { primary: 'Yellow', temp: 'cool', value: 'high', hueMin: 60, hueMax: 90, preferHue: 75 },
    { primary: 'Yellow', temp: 'cool', value: 'low', hueMin: 60, hueMax: 90, preferHue: 75 },
  ];

  for (const slot of slots) {
    let candidates = paints.filter(p => {
      const h = p.h;
      if (slot.hueMin > slot.hueMax) return h >= slot.hueMin || h <= slot.hueMax;
      return h >= slot.hueMin && h <= slot.hueMax;
    }).filter(p => p.s > 30);

    if (candidates.length === 0) {
      candidates = paints.filter(p => hueDist(p.h, slot.preferHue) < 30 && p.s > 20);
    }
    if (candidates.length === 0) {
      console.log(`    WARNING: No candidates for ${slot.primary} ${slot.temp} ${slot.value}`);
      continue;
    }

    candidates.sort((a, b) => {
      const dA = hueDist(a.h, slot.preferHue), dB = hueDist(b.h, slot.preferHue);
      if (Math.abs(dA - dB) > 5) return dA - dB;
      return b.s - a.s;
    });

    const top = candidates.slice(0, 10);
    top.sort((a, b) => b.v - a.v);

    let chosen = slot.value === 'high' ? top[0] : top[top.length - 1];
    if (result.find(p => p.name === chosen.name)) {
      const alt = top.find(p => !result.find(r => r.name === p.name));
      if (alt) chosen = alt;
    }
    result.push(chosen);
    console.log(`    ${slot.primary} ${slot.temp} ${slot.value}: ${chosen.name} (h=${chosen.h.toFixed(1)}, s=${chosen.s.toFixed(1)}, v=${chosen.v.toFixed(1)})`);
  }
  return result.filter(Boolean);
}

// ─── CMY Split-12 ────────────────────────────────────────────────────────────

function buildCMYSplit12(paints) {
  console.log('\n  Building CMY Split-12...');
  const result = [];
  const slots = [
    { primary: 'Cyan', temp: 'warm', value: 'high', hueMin: 185, hueMax: 205, preferHue: 195 },
    { primary: 'Cyan', temp: 'warm', value: 'low', hueMin: 185, hueMax: 205, preferHue: 195 },
    { primary: 'Cyan', temp: 'cool', value: 'high', hueMin: 165, hueMax: 185, preferHue: 175 },
    { primary: 'Cyan', temp: 'cool', value: 'low', hueMin: 165, hueMax: 185, preferHue: 175 },
    { primary: 'Magenta', temp: 'warm', value: 'high', hueMin: 320, hueMax: 345, preferHue: 335 },
    { primary: 'Magenta', temp: 'warm', value: 'low', hueMin: 320, hueMax: 345, preferHue: 335 },
    { primary: 'Magenta', temp: 'cool', value: 'high', hueMin: 295, hueMax: 320, preferHue: 308 },
    { primary: 'Magenta', temp: 'cool', value: 'low', hueMin: 295, hueMax: 320, preferHue: 308 },
    { primary: 'Yellow', temp: 'warm', value: 'high', hueMin: 35, hueMax: 55, preferHue: 45 },
    { primary: 'Yellow', temp: 'warm', value: 'low', hueMin: 35, hueMax: 55, preferHue: 45 },
    { primary: 'Yellow', temp: 'cool', value: 'high', hueMin: 55, hueMax: 85, preferHue: 70 },
    { primary: 'Yellow', temp: 'cool', value: 'low', hueMin: 55, hueMax: 85, preferHue: 70 },
  ];

  for (const slot of slots) {
    let candidates = paints.filter(p => p.h >= slot.hueMin && p.h <= slot.hueMax && p.s > 25);
    if (candidates.length === 0) {
      candidates = paints.filter(p => hueDist(p.h, slot.preferHue) < 25 && p.s > 15);
    }
    if (candidates.length === 0) {
      console.log(`    WARNING: No candidates for ${slot.primary} ${slot.temp} ${slot.value}`);
      continue;
    }

    candidates.sort((a, b) => {
      const dA = hueDist(a.h, slot.preferHue), dB = hueDist(b.h, slot.preferHue);
      if (Math.abs(dA - dB) > 5) return dA - dB;
      return b.s - a.s;
    });

    const top = candidates.slice(0, 10);
    top.sort((a, b) => b.v - a.v);

    let chosen = slot.value === 'high' ? top[0] : top[top.length - 1];
    if (result.find(p => p.name === chosen.name)) {
      const alt = top.find(p => !result.find(r => r.name === p.name));
      if (alt) chosen = alt;
    }
    result.push(chosen);
    console.log(`    ${slot.primary} ${slot.temp} ${slot.value}: ${chosen.name} (h=${chosen.h.toFixed(1)}, s=${chosen.s.toFixed(1)}, v=${chosen.v.toFixed(1)})`);
  }
  return result.filter(Boolean);
}

// ─── Swap 2 weakest for B/W ──────────────────────────────────────────────────

function swapWeakestForBW(paints, allPaints, targets) {
  console.log('\n  Swapping 2 weakest for Matt Black + Matt White...');
  const contributions = [];
  for (let i = 0; i < paints.length; i++) {
    const subset = paints.filter((_, j) => j !== i);
    let covered = 0;
    for (let j = 0; j < targets.length; j += 3) {
      const dE = bestMixDeltaE_2paint(subset, targets[j].lab);
      if (dE < 5.0) covered++;
    }
    contributions.push({ index: i, name: paints[i].name, covered });
    console.log(`    ${paints[i].name}: ${covered}/${Math.ceil(targets.length / 3)} when removed`);
  }
  contributions.sort((a, b) => a.covered - b.covered);
  const removeNames = new Set([contributions[0].name, contributions[1].name]);
  const result = paints.filter(p => !removeNames.has(p.name));
  const black = findByName(allPaints, 'Matt Black');
  const white = findByName(allPaints, 'Matt White');
  if (black) result.push(black);
  if (white) result.push(white);
  console.log(`    Removed: ${[...removeNames].join(', ')}`);
  console.log(`    Final: ${result.map(p => p.name).join(', ')}`);
  return result;
}

// ─── Greedy Exhaustive 12 ───────────────────────────────────────────────────

function buildGreedy12(paints, targets) {
  console.log('\n  Building Greedy Exhaustive 12...');
  const black = findByName(paints, 'Matt Black');
  const white = findByName(paints, 'Matt White');
  const selected = [black, white].filter(Boolean);
  const remaining = paints.filter(p => p.name !== 'Matt Black' && p.name !== 'Matt White');

  for (let round = 0; round < 10; round++) {
    console.log(`    Greedy round ${round + 1}/10...`);
    let bestPaint = null, bestScore = -1;
    for (let i = 0; i < remaining.length; i++) {
      const candidate = [...selected, remaining[i]];
      let quickCovered = 0;
      for (let j = 0; j < targets.length; j += 4) {
        const dE = bestMixDeltaE_2paint(candidate, targets[j].lab);
        if (dE < 5.0) quickCovered++;
      }
      if (quickCovered > bestScore) { bestScore = quickCovered; bestPaint = remaining[i]; }
    }
    if (bestPaint) {
      selected.push(bestPaint);
      remaining.splice(remaining.indexOf(bestPaint), 1);
      console.log(`      Added: ${bestPaint.name} (score: ${bestScore}/${Math.ceil(targets.length / 4)})`);
    }
  }
  return selected;
}

// ─── Main ────────────────────────────────────────────────────────────────────

async function main() {
  console.log('Loading paints...');
  const paints = loadPaints();
  ensureHSV(paints);
  console.log(`Loaded ${paints.length} non-metallic paints`);

  console.log('Generating target gamut (360 colors)...');
  const targets = generateTargets();
  console.log(`Generated ${targets.length} targets`);

  console.log('\n' + '═'.repeat(80));
  console.log('BUILDING CANDIDATE COLLECTIONS');
  console.log('═'.repeat(80));

  const rby12 = buildRBYSplit12(paints);
  console.log(`\n  RBY Split-12: ${rby12.length} paints`);

  const rby12BW = swapWeakestForBW(rby12, paints, targets);
  console.log(`  RBY Split-12 + B/W: ${rby12BW.length} paints`);

  const cmy12 = buildCMYSplit12(paints);
  console.log(`\n  CMY Split-12: ${cmy12.length} paints`);

  const cmy12BW = swapWeakestForBW(cmy12, paints, targets);
  console.log(`  CMY Split-12 + B/W: ${cmy12BW.length} paints`);

  const greedy12 = buildGreedy12(paints, targets);
  console.log(`\n  Greedy Exhaustive 12: ${greedy12.length} paints`);

  console.log('\n' + '═'.repeat(80));
  console.log('EVALUATING COLLECTIONS (3-paint search, grid=5)');
  console.log('═'.repeat(80));

  const results = [];
  results.push(evaluateCollection(rby12, targets, 'RBY Split-12 (no B/W)'));
  results.push(evaluateCollection(rby12BW, targets, 'RBY Split-12 + B/W'));
  results.push(evaluateCollection(cmy12, targets, 'CMY Split-12 (no B/W)'));
  results.push(evaluateCollection(cmy12BW, targets, 'CMY Split-12 + B/W'));
  results.push(evaluateCollection(greedy12, targets, 'Greedy Exhaustive 12'));

  // Print summary
  console.log('\n' + '='.repeat(80));
  console.log('SUMMARY');
  console.log('='.repeat(80));
  for (const r of results) {
    console.log(`\n${r.label}:`);
    console.log(`  Paints: ${r.paints.map(p => `${p.name} (${p.hex})`).join(', ')}`);
    console.log(`  Coverage: ${r.covered}/${r.total} (${r.coveragePct.toFixed(1)}%)`);
    console.log(`  Average ΔE: ${r.avgDelta.toFixed(2)}`);
    console.log(`  Worst 10 targets:`);
    for (const w of r.worst) {
      console.log(`    H=${w.h}° S=${(w.s * 100).toFixed(0)}% L=${(w.l * 100).toFixed(0)}% → ΔE=${w.dE.toFixed(2)}`);
    }
    console.log(`  Coverage by hue segment:`);
    for (const [seg, st] of Object.entries(r.segStats)) {
      console.log(`    ${seg}: ${st.covered}/${st.total} (${st.pct.toFixed(1)}%) avg ΔE=${st.avgDelta.toFixed(2)}`);
    }
  }

  // Write markdown report
  const reportPath = path.join(__basedir, 'docs', 'starter-analysis-12-2026-12-11.md');
  let md = `# 12-Paint Starter Collection Analysis\n\n`;
  md += `**Date:** 2026-12-11\n`;
  md += `**Paints evaluated:** ${paints.length} (non-metallic only, Army Painter + Pro Acryl)\n`;
  md += `**Targets:** ${targets.length} colors (24 hues × 5 saturations × 3 values)\n`;
  md += `**Coverage threshold:** ΔE < 5.0 (CIEDE2000)\n`;
  md += `**Mixing:** Spectral.js (Kubelka-Munk spectral mixing)\n`;
  md += `**Search:** 3-paint exhaustive, grid resolution 5 (6 ratio steps)\n\n`;

  md += `## Summary Table\n\n`;
  md += `| Collection | Paints | Coverage % | Covered | Avg ΔE |\n`;
  md += `|---|---|---|---|---|\n`;
  for (const r of results) {
    md += `| ${r.label} | ${r.paints.length} | ${r.coveragePct.toFixed(1)}% | ${r.covered}/${r.total} | ${r.avgDelta.toFixed(2)} |\n`;
  }

  for (const r of results) {
    md += `\n## ${r.label}\n\n`;
    md += `### Paints (${r.paints.length})\n\n`;
    md += `| # | Name | Hex | Brand | Hue | Sat | Val |\n`;
    md += `|---|---|---|---|---|---|---|\n`;
    r.paints.forEach((p, i) => {
      md += `| ${i + 1} | ${p.name} | ${p.hex} | ${p.brand} | ${p.h.toFixed(1)}° | ${p.s.toFixed(1)}% | ${p.v.toFixed(1)}% |\n`;
    });

    md += `\n### Coverage\n\n`;
    md += `- **Covered:** ${r.covered}/${r.total} (${r.coveragePct.toFixed(1)}%)\n`;
    md += `- **Average ΔE:** ${r.avgDelta.toFixed(2)}\n`;

    md += `\n### Worst 10 Targets\n\n`;
    md += `| Hue | Saturation | Lightness | ΔE |\n`;
    md += `|---|---|---|---|\n`;
    for (const w of r.worst) {
      md += `| ${w.h}° | ${(w.s * 100).toFixed(0)}% | ${(w.l * 100).toFixed(0)}% | ${w.dE.toFixed(2)} |\n`;
    }

    md += `\n### Coverage by Hue Segment\n\n`;
    md += `| Segment | Covered | Total | % | Avg ΔE |\n`;
    md += `|---|---|---|---|---|\n`;
    for (const [seg, st] of Object.entries(r.segStats)) {
      md += `| ${seg} | ${st.covered} | ${st.total} | ${st.pct.toFixed(1)}% | ${st.avgDelta.toFixed(2)} |\n`;
    }
    md += `\n`;
  }

  fs.writeFileSync(reportPath, md);
  console.log(`\nReport written to: ${reportPath}`);
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
