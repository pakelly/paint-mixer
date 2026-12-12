#!/usr/bin/env node
/**
 * Starter Paint Collection Analysis
 *
 * Evaluates three candidate 8-paint starter collections for coverage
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

function linearToSrgb(c) {
  return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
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

const MINV = [
  [3.2404542, -1.5371385, -0.4985314],
  [-0.9692660, 1.8760108, 0.0415560],
  [0.0556434, -0.2040259, 1.0572252],
];

function xyzToRgbLinear(x, y, z) {
  return [
    MINV[0][0] * x + MINV[0][1] * y + MINV[0][2] * z,
    MINV[1][0] * x + MINV[1][1] * y + MINV[1][2] * z,
    MINV[2][0] * x + MINV[2][1] * y + MINV[2][2] * z,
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

function labToXyz(L, a, b) {
  const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200;
  return [labFInv(fx) * REF_X, labFInv(fy) * REF_Y, labFInv(fz) * REF_Z];
}

function rgbToLab(rgb) {
  // rgb is [0-255]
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

// ─── HSL → RGB ───────────────────────────────────────────────────────────────

function hslToRgb(h, s, l) {
  // h: 0-360, s: 0-1, l: 0-1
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

// Extract ALL_PAINTS from paint-mixer.html
function loadPaints() {
  const html = fs.readFileSync(
    path.join(__basedir, 'paint-mixer.html'),
    'utf8'
  );
  // Find the ALL_PAINTS array
  const start = html.indexOf('const ALL_PAINTS = [');
  const arrayStart = html.indexOf('[', start);
  // Find matching closing bracket
  let depth = 0;
  let end = arrayStart;
  for (let i = arrayStart; i < html.length; i++) {
    if (html[i] === '[') depth++;
    else if (html[i] === ']') { depth--; if (depth === 0) { end = i + 1; break; } }
  }
  const jsonStr = html.slice(arrayStart, end);
  const allPaints = JSON.parse(jsonStr);

  // Filter out Metallic types
  return allPaints.filter(p => p.type !== 'Metallic');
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

function bestMixDeltaE(paints, targetLab) {
  let bestD = Infinity;
  const n = paints.length;

  // Try all pairs at 5 ratios
  const ratios2 = [0, 0.25, 0.5, 0.75, 1.0];
  for (let i = 0; i < n; i++) {
    for (let j = i; j < n; j++) {
      for (const r of ratios2) {
        const mixRgb = spectralMixRgb([paints[i], paints[j]], [r, 1 - r]);
        const mixLab = rgbToLab(mixRgb);
        const d = ciede2000(mixLab, targetLab);
        if (d < bestD) bestD = d;
      }
    }
  }

  // Try all triples at grid resolution 3 (3 ratios that sum to 1)
  const grid = [0, 1/3, 2/3, 1];
  for (let i = 0; i < n; i++) {
    for (let j = i; j < n; j++) {
      for (let k = j; k < n; k++) {
        for (const r1 of grid) {
          for (const r2 of grid) {
            const r3 = 1 - r1 - r2;
            if (r3 < -0.001) continue;
            const mixRgb = spectralMixRgb(
              [paints[i], paints[j], paints[k]],
              [r1, r2, Math.max(0, r3)]
            );
            const mixLab = rgbToLab(mixRgb);
            const d = ciede2000(mixLab, targetLab);
            if (d < bestD) bestD = d;
          }
        }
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
  const vals = [0.33, 0.50, 0.67]; // L in HSL

  for (const h of hues) {
    for (const s of sats) {
      for (const l of vals) {
        const rgb = hslToRgb(h, s, l);
        const lab = rgbToLab(rgb);
        targets.push({ h, s, l, rgb, lab });
      }
    }
  }
  return targets;
}

// ─── Evaluate a Collection ───────────────────────────────────────────────────

function evaluateCollection(paints, targets, label) {
  console.log(`\n  Evaluating: ${label}`);
  console.log(`  Paints: ${paints.map(p => p.name).join(', ')}`);

  const results = [];
  let covered = 0;
  let totalDelta = 0;

  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    const dE = bestMixDeltaE(paints, t.lab);
    const isCovered = dE < 5.0;
    if (isCovered) covered++;
    totalDelta += dE;
    results.push({ ...t, dE, covered: isCovered });

    if ((i + 1) % 60 === 0) {
      console.log(`    Progress: ${i + 1}/${targets.length} targets (${covered} covered so far)`);
    }
  }

  const avgDelta = totalDelta / targets.length;
  const coveragePct = (covered / targets.length) * 100;

  // Worst 10
  const worst = [...results].sort((a, b) => b.dE - a.dE).slice(0, 10);

  // Coverage by hue segment
  const segments = { R: [345, 15], O: [15, 75], Y: [75, 135], G: [135, 195], B: [195, 255], V: [255, 345] };
  const segStats = {};
  for (const [name, [lo, hi]] of Object.entries(segments)) {
    const segResults = results.filter(r => {
      const h = r.h;
      if (name === 'R') return h >= 345 || h < 15;
      return h >= lo && h < hi;
    });
    const segCovered = segResults.filter(r => r.covered).length;
    segStats[name] = {
      total: segResults.length,
      covered: segCovered,
      pct: segResults.length ? (segCovered / segResults.length) * 100 : 0,
      avgDelta: segResults.length ? segResults.reduce((s, r) => s + r.dE, 0) / segResults.length : 0,
    };
  }

  return {
    label,
    paints: paints.map(p => ({ name: p.name, hex: p.hex, brand: p.brand })),
    coveragePct,
    covered,
    total: targets.length,
    avgDelta,
    worst,
    segStats,
  };
}

// ─── Candidate Collections ───────────────────────────────────────────────────

function findByName(paints, name) {
  return paints.find(p => p.name === name);
}

function buildCurrentRBY(paints) {
  const names = [
    'Matt Black', 'Matt White', 'Pure Red', 'Bold Pyrrole Red',
    'Royal Blue', 'Shieldwall Blue', 'Daemonic Yellow', 'Ice Yellow'
  ];
  return names.map(n => findByName(paints, n)).filter(Boolean);
}

function buildCMY(paints) {
  // Find best cyan (hue ~180), magenta (hue ~300), yellow (hue ~60)
  // Pick 2 closest to each primary with good separation
  const result = [findByName(paints, 'Matt Black'), findByName(paints, 'Matt White')];

  // For each primary, sort by hue distance, pick 2 with good separation
  const primaries = [
    { name: 'Cyan', targetHue: 180 },
    { name: 'Magenta', targetHue: 300 },
    { name: 'Yellow', targetHue: 60 },
  ];

  for (const prim of primaries) {
    // Compute hue distance for each paint
    const candidates = paints
      .map(p => ({
        ...p,
        hueDist: Math.min(
          Math.abs(p.h - prim.targetHue),
          360 - Math.abs(p.h - prim.targetHue)
        ),
      }))
      .filter(p => p.hueDist < 45) // within 45° of target
      .sort((a, b) => a.hueDist - b.hueDist);

    // Pick the closest one
    const first = candidates[0];
    if (!first) continue;
    result.push(first);

    // Pick the second one with maximum separation from the first (in value/saturation)
    let bestSecond = null;
    let bestSep = -1;
    for (const c of candidates.slice(1, 15)) {
      // Separation = difference in HSV value + saturation
      const sep = Math.abs(c.v - first.v) + Math.abs(c.s - first.s);
      if (sep > bestSep) {
        bestSep = sep;
        bestSecond = c;
      }
    }
    if (bestSecond) result.push(bestSecond);
  }

  return result.filter(Boolean);
}

function buildGreedy(paints, targets) {
  console.log('\n  Building greedy collection...');
  const selected = [findByName(paints, 'Matt Black'), findByName(paints, 'Matt White')];
  const remaining = paints.filter(p => p.name !== 'Matt Black' && p.name !== 'Matt White');

  for (let round = 0; round < 6; round++) {
    console.log(`    Greedy round ${round + 1}/6...`);
    let bestPaint = null;
    let bestScore = -1;

    for (let i = 0; i < remaining.length; i++) {
      const candidate = [...selected, remaining[i]];
      // Quick evaluation: coverage on a subset of targets for speed
      const subsetSize = 60; // every 6th target
      let quickCovered = 0;
      for (let j = 0; j < targets.length; j += 6) {
        const dE = bestMixDeltaE(candidate, targets[j].lab);
        if (dE < 5.0) quickCovered++;
      }
      const score = quickCovered;
      if (score > bestScore) {
        bestScore = score;
        bestPaint = remaining[i];
      }
    }

    if (bestPaint) {
      selected.push(bestPaint);
      const idx = remaining.indexOf(bestPaint);
      remaining.splice(idx, 1);
      console.log(`      Added: ${bestPaint.name} (quick score: ${bestScore}/${Math.ceil(targets.length / 6)})`);
    }
  }

  return selected;
}

// ─── Main ────────────────────────────────────────────────────────────────────

async function main() {
  console.log('Loading paints...');
  const paints = loadPaints();
  console.log(`Loaded ${paints.length} non-metallic paints`);

  console.log('Generating target gamut (360 colors)...');
  const targets = generateTargets();
  console.log(`Generated ${targets.length} targets`);

  // Build all three candidate sets
  console.log('\nBuilding candidate collections...');
  const rbySet = buildCurrentRBY(paints);
  console.log(`  RBY: ${rbySet.length} paints`);

  const cmySet = buildCMY(paints);
  console.log(`  CMY: ${cmySet.length} paints`);

  const greedySet = buildGreedy(paints, targets);
  console.log(`  Greedy: ${greedySet.length} paints`);

  // Evaluate each
  const results = [];
  results.push(evaluateCollection(rbySet, targets, 'Current RBY Split'));
  results.push(evaluateCollection(cmySet, targets, 'CMY Split'));
  results.push(evaluateCollection(greedySet, targets, 'Greedy Exhaustive'));

  // Print summary to stdout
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
  const reportPath = path.join(__basedir, 'docs', 'starter-analysis-2026-12-11.md');
  let md = `# Starter Paint Collection Analysis\n\n`;
  md += `**Date:** 2026-12-11\n`;
  md += `**Paints evaluated:** ${paints.length} (non-metallic only, Army Painter + Pro Acryl)\n`;
  md += `**Targets:** ${targets.length} colors (24 hues × 5 saturations × 3 values)\n`;
  md += `**Coverage threshold:** ΔE < 5.0 (CIEDE2000)\n`;
  md += `**Mixing:** Spectral.js (Kubelka-Munk spectral mixing)\n\n`;

  md += `## Summary Table\n\n`;
  md += `| Collection | Coverage % | Avg ΔE |\n`;
  md += `|---|---|---|\n`;
  for (const r of results) {
    md += `| ${r.label} | ${r.coveragePct.toFixed(1)}% | ${r.avgDelta.toFixed(2)} |\n`;
  }

  for (const r of results) {
    md += `\n## ${r.label}\n\n`;
    md += `### Paints (${r.paints.length})\n\n`;
    md += `| # | Name | Hex | Brand |\n`;
    md += `|---|---|---|---|\n`;
    r.paints.forEach((p, i) => {
      md += `| ${i + 1} | ${p.name} | ${p.hex} | ${p.brand} |\n`;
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
