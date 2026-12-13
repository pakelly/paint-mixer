/**
 * glaze.test.mjs — Contract tests for the K-M layering engine
 *
 * Tests the glaze-engine.js module using spectral.js for K/S data.
 * Same DEFEND-mode contract pattern as test/mix.test.mjs.
 */

import { createRequire } from 'module';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load spectral.js (UMD — avoid `self` reference by using Function wrapper)
const spectralSrc = readFileSync(join(__dirname, 'spectral.js'), 'utf-8');
const spectralModule = { exports: {} };
new Function('module', 'exports', spectralSrc)(spectralModule, spectralModule.exports);
const spectral = spectralModule.exports;

// Set up sandbox global for glaze-engine.js IIFE
// The IIFE resolves to: typeof window !== 'undefined' ? window : typeof global !== 'undefined' ? global : this
// We wrap the source in a function that defines `window` in scope
const sandbox = { spectral };
sandbox.window = sandbox;
sandbox.global = sandbox;

const engineSrc = readFileSync(join(__dirname, '..', 'glaze-engine.js'), 'utf8');
// Wrap so that `window` is defined in the function scope
const wrappedSrc = 'var window = arguments[0]; var global = arguments[0]; var self = arguments[0];' + engineSrc;
const engineFn = new Function(wrappedSrc);
engineFn.call(sandbox, sandbox);
const GlazeEngine = sandbox.GlazeEngine;

// --- Helpers ---
const STANDARD_THICKNESS = 0.043;

function hexToColor(hex) {
  return new spectral.Color(hex);
}

function colorToHex(color) {
  const rgb = color.sRGB.map(v => Math.max(0, Math.min(255, Math.round(v))));
  return '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join('');
}

function deltaE(hexA, hexB) {
  const labA = GlazeEngine.hexToLab(hexA);
  const labB = GlazeEngine.hexToLab(hexB);
  return GlazeEngine.deltaE2000(labA, labB);
}

// --- Tests ---

import { test } from 'node:test';
import assert from 'node:assert';

test('1. Identity: glaze over itself at high thickness → approaches own color', () => {
  const red = '#FF0000';
  const result = GlazeEngine.glaze(red, red, 10.0); // very thick
  const resultHex = colorToHex(result);
  const dE = deltaE(resultHex, red);
  assert.ok(dE < 2.0, `Expected ΔE < 2.0 for self-glaze at high thickness, got ${dE.toFixed(2)} (${resultHex} vs ${red})`);
});

test('2. Transparency limit: thickness → 0 → result = substrate', () => {
  const base = '#3366AA';
  const glaze = '#FF0000';
  const result = GlazeEngine.glaze(base, glaze, 0.0001);
  const resultHex = colorToHex(result);
  const dE = deltaE(resultHex, base);
  assert.ok(dE < 1.0, `Expected ΔE < 1.0 for near-zero thickness, got ${dE.toFixed(2)} (${resultHex} vs ${base})`);
});

test('3. White base brightens: blue glaze over white → brighter than blue wet-mixed with white', () => {
  const white = '#FFFFFF';
  const blue = '#0066CC'; // less extreme than pure red, avoids clamping
  const glazeResult = GlazeEngine.glaze(white, blue, STANDARD_THICKNESS);
  const glazeHex = colorToHex(glazeResult);
  const glazeLab = GlazeEngine.rgbToLab(glazeResult.sRGB.map(v => Math.max(0, Math.min(255, Math.round(v)))));

  // Wet mix: spectral.mix([blue, 0.5], [white, 0.5])
  const wetMix = spectral.mix([new spectral.Color(blue), 0.5], [new spectral.Color(white), 0.5]);
  const wetHex = colorToHex(wetMix);
  const wetLab = GlazeEngine.rgbToLab(wetMix.sRGB.map(v => Math.max(0, Math.min(255, Math.round(v)))));

  // Glaze result should have higher chroma (C = sqrt(a² + b²)) than wet mix
  const glazeChroma = Math.sqrt(glazeLab[1] ** 2 + glazeLab[2] ** 2);
  const wetChroma = Math.sqrt(wetLab[1] ** 2 + wetLab[2] ** 2);

  assert.ok(glazeChroma > wetChroma,
    `Expected glaze chroma (${glazeChroma.toFixed(2)}) > wet mix chroma (${wetChroma.toFixed(2)})`);
  assert.ok(glazeLab[0] > wetLab[0],
    `Expected glaze lightness (${glazeLab[0].toFixed(2)}) > wet mix lightness (${wetLab[0].toFixed(2)})`);
});

test('4. Black base darkens: red glaze over black → dark, low-chroma result', () => {
  const black = '#000000';
  const red = '#FF0000';
  const result = GlazeEngine.glaze(black, red, STANDARD_THICKNESS);
  const lab = GlazeEngine.rgbToLab(result.sRGB.map(v => Math.max(0, Math.min(255, Math.round(v)))));
  const chroma = Math.sqrt(lab[1] ** 2 + lab[2] ** 2);

  assert.ok(lab[0] < 30, `Expected lightness < 30 over black, got ${lab[0].toFixed(2)}`);
  assert.ok(chroma < 30, `Expected chroma < 30 over black, got ${chroma.toFixed(2)}`);
});

test('5. Multi-layer stacking: yellow over red over white → warm orange', () => {
  const white = '#FFFFFF';
  const red = '#FF0000';
  const yellow = '#FFFF00';

  const result = GlazeEngine.glazeStack(white, [
    { color: red, thickness: STANDARD_THICKNESS },
    { color: yellow, thickness: STANDARD_THICKNESS }
  ]);
  const resultHex = colorToHex(result);
  const lab = GlazeEngine.rgbToLab(result.sRGB.map(v => Math.max(0, Math.min(255, Math.round(v)))));

  // Should be in warm orange territory: a > 0, b > 0, hue between 20° and 60°
  const hue = Math.atan2(lab[2], lab[1]) * 180 / Math.PI;
  assert.ok(lab[1] > 0, `Expected positive a* (red direction), got ${lab[1].toFixed(2)}`);
  assert.ok(lab[2] > 0, `Expected positive b* (yellow direction), got ${lab[2].toFixed(2)}`);
  assert.ok(hue > 10 && hue < 80,
    `Expected hue between 10° and 80° (orange), got ${hue.toFixed(1)}°`);
});

test('6. Glaze ≠ wet mix: same pair produces different results', () => {
  const white = '#FFFFFF';
  const blue = '#0066CC';

  const glazeResult = GlazeEngine.glaze(white, blue, STANDARD_THICKNESS);
  const glazeHex = colorToHex(glazeResult);

  const wetMix = spectral.mix([new spectral.Color(blue), 0.5], [new spectral.Color(white), 0.5]);
  const wetHex = colorToHex(wetMix);

  const dE = deltaE(glazeHex, wetHex);
  assert.ok(dE > 5.0, `Expected ΔE > 5.0 between glaze and wet mix, got ${dE.toFixed(2)} (${glazeHex} vs ${wetHex})`);
});

test('7. Thickness monotonicity: increasing thickness shifts from substrate toward glaze', () => {
  const base = '#3366AA';
  const glazePaint = '#FF0000';

  const thicknesses = [0.005, 0.01, 0.025, 0.043, 0.1, 0.2, 0.5];
  let prevDeltaFromBase = null;
  let prevDeltaFromGlaze = null;

  for (const t of thicknesses) {
    const result = GlazeEngine.glaze(base, glazePaint, t);
    const resultHex = colorToHex(result);
    const deltaFromBase = deltaE(resultHex, base);
    const deltaFromGlaze = deltaE(resultHex, glazePaint);

    if (prevDeltaFromBase !== null) {
      // As thickness increases, result moves away from base (ΔE increases)
      assert.ok(deltaFromBase >= prevDeltaFromBase - 0.5,
        `Expected ΔE from base to increase with thickness, but at t=${t} got ${deltaFromBase.toFixed(2)} vs prev ${prevDeltaFromBase.toFixed(2)}`);
      // ...and toward glaze (ΔE decreases)
      assert.ok(deltaFromGlaze <= prevDeltaFromGlaze + 0.5,
        `Expected ΔE from glaze to decrease with thickness, but at t=${t} got ${deltaFromGlaze.toFixed(2)} vs prev ${prevDeltaFromGlaze.toFixed(2)}`);
    }

    prevDeltaFromBase = deltaFromBase;
    prevDeltaFromGlaze = deltaFromGlaze;
  }
});

test('8. Search finds near-exact match: target = known glaze result → search returns that pair', () => {
  const basePaint = { name: 'White Primer', hex: '#FFFFFF', type: 'Opaque' };
  const glazePaint = { name: 'Pure Red', hex: '#FF0000', type: 'Opaque' };
  const paints = [basePaint, glazePaint, { name: 'Blue', hex: '#0000FF', type: 'Opaque' }];

  // Compute the glaze result we want to find
  const expectedResult = GlazeEngine.glaze(basePaint.hex, glazePaint.hex, STANDARD_THICKNESS);
  const expectedHex = colorToHex(expectedResult);
  const targetLab = GlazeEngine.rgbToLab(expectedResult.sRGB.map(v => Math.max(0, Math.min(255, Math.round(v)))));

  // Search for it
  const results = GlazeEngine.findGlaze(paints, targetLab, {
    thickness: STANDARD_THICKNESS,
    maxResults: 5,
    huePrune: false // disable pruning for small paint set
  });

  assert.ok(results.length > 0, 'Expected at least one search result');
  const best = results[0];
  assert.ok(best.dE < 1.0,
    `Expected best match ΔE < 1.0, got ${best.dE.toFixed(2)} (base: ${best.base.name}, glaze: ${best.glaze.name})`);
  assert.strictEqual(best.base.hex, basePaint.hex);
  assert.strictEqual(best.glaze.hex, glazePaint.hex);
});
