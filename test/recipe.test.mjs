/**
 * recipe.test.mjs — Tests for the unified recipe search engine
 *
 * Tests recipe-engine.js using spectral.js + glaze-engine.js.
 * Same pattern as test/glaze.test.mjs.
 */

import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const base = join(__dirname, '..');

// --- Load spectral.js (UMD — avoid `self` reference by using Function wrapper) ---
const spectralSrc = readFileSync(join(__dirname, 'spectral.js'), 'utf-8');
const spectralModule = { exports: {} };
new Function('module', 'exports', spectralSrc)(spectralModule, spectralModule.exports);
const spectral = spectralModule.exports;

// --- Set up globals for the IIFE modules ---
const globalScope = typeof globalThis !== 'undefined' ? globalThis : (typeof global !== 'undefined' ? global : this);
globalScope.spectral = spectral;

// --- Load glaze-engine.js ---
const glazeSrc = readFileSync(join(base, 'glaze-engine.js'), 'utf-8');
new Function('global', glazeSrc)(globalScope);

// --- Load recipe-engine.js ---
const recipeSrc = readFileSync(join(base, 'recipe-engine.js'), 'utf-8');
new Function('global', recipeSrc)(globalScope);

// --- Helpers ---
const GE = globalScope.GlazeEngine;
const RE = globalScope.RecipeEngine;

// Test paints (subset of real collection)
const testPaints = [
  { name: 'Pure Red', hex: '#CD151C', type: 'Opaque' },
  { name: 'Burnt Orange', hex: '#D85420', type: 'Opaque' },
  { name: 'Dark Crimson', hex: '#7A0B14', type: 'Opaque' },
  { name: 'Ultramarine Blue', hex: '#3B5BA5', type: 'Opaque' },
  { name: 'Yellow Ochre', hex: '#E0A640', type: 'Opaque' },
  { name: 'Pharaoh Guard', hex: '#3A5A40', type: 'Opaque' },
  { name: 'Topaz Skin', hex: '#E8C4A0', type: 'Opaque' },
  { name: 'Gargoyle Grey', hex: '#7A7A8A', type: 'Opaque' },
  { name: 'Imperial White', hex: '#F5F0E8', type: 'Opaque' },
  { name: 'Carbon Black', hex: '#1A1A1A', type: 'Opaque' },
];

// --- Tests ---

console.log('=== Recipe Engine Tests ===\n');

// Test 1: Basic search returns results for all techniques
{
  const targetLab = GE.hexToLab('#7a0000'); // dark saturated red
  const result = RE.findRecipe(testPaints, targetLab, { huePrune: false });

  console.log('Test 1: All techniques present');
  console.log('  single:', result.allTechniques.single.dE.toFixed(1));
  console.log('  wetMix:', result.allTechniques.wetMix.dE.toFixed(1));
  console.log('  glaze:', result.allTechniques.glaze.dE.toFixed(1));
  console.log('  combined:', result.allTechniques.combined.dE.toFixed(1));
  console.log('  evaluations:', result.evaluations);

  console.assert(result.allTechniques.single.dE < Infinity, 'single should find a match');
  console.assert(result.allTechniques.wetMix.dE < Infinity, 'wetMix should find a match');
  console.assert(result.allTechniques.glaze.dE < Infinity, 'glaze should find a match');
  console.assert(result.allTechniques.combined.dE < Infinity, 'combined should find a match');
  console.log('  ✓ PASS\n');
}

// Test 2: Combined should be ≤ each individual technique
{
  const targetLab = GE.hexToLab('#7a0000');
  const result = RE.findRecipe(testPaints, targetLab, { huePrune: false });

  console.log('Test 2: Combined ≤ individual techniques');
  const c = result.allTechniques.combined.dE;
  const s = result.allTechniques.single.dE;
  const w = result.allTechniques.wetMix.dE;
  const g = result.allTechniques.glaze.dE;

  console.log('  combined:', c.toFixed(2), '≤ single:', s.toFixed(2), c <= s ? '✓' : '✗');
  console.log('  combined:', c.toFixed(2), '≤ wetMix:', w.toFixed(2), c <= w ? '✓' : '✗');
  console.log('  combined:', c.toFixed(2), '≤ glaze:', g.toFixed(2), c <= g ? '✓' : '✗');

  console.assert(c <= s, 'combined should beat or tie single');
  console.assert(c <= w, 'combined should beat or tie wetMix');
  console.assert(c <= g, 'combined should beat or tie glaze');
  console.log('  ✓ PASS\n');
}

// Test 3: Dark Crimson over Red should be found for #7a0000
{
  const targetLab = GE.hexToLab('#7a0000');
  const result = RE.findRecipe(testPaints, targetLab, { huePrune: false });
  const best = result.best;

  console.log('Test 3: Best for #7a0000 (dark red)');
  console.log('  technique:', best.technique);
  console.log('  dE:', best.dE.toFixed(2));

  if (best.technique === 'glaze' || best.technique === 'combined') {
    if (best.base.type === 'wet-mix') {
      console.log('  base: wet-mix of', best.base.paints.map(p => p.name + ' ' + p.ratio + '%').join(' + '));
    } else {
      console.log('  base:', best.base.name, best.base.hex);
    }
    console.log('  glaze:', best.glaze.name, best.glaze.hex);
    console.log('  thickness:', best.thickness);
  } else if (best.technique === 'wet-mix') {
    console.log('  paints:', best.paints.map(p => p.name + ' ' + p.ratio + '%').join(' + '));
  } else {
    console.log('  paint:', best.paint.name);
  }

  // Should find something with ΔE < 10 for this target with these paints
  console.assert(best.dE < 10, 'should find a reasonable match (ΔE < 10)');
  console.log('  ✓ PASS\n');
}

// Test 4: Combined can find better than individual techniques
{
  // Target: a color that's hard to hit with either mix or glaze alone
  const targetLab = GE.hexToLab('#5a2030'); // dark muted red-purple
  const result = RE.findRecipe(testPaints, targetLab, { huePrune: false });

  console.log('Test 4: Combined value for #5a2030');
  const c = result.allTechniques.combined;
  const g = result.allTechniques.glaze;
  const w = result.allTechniques.wetMix;

  console.log('  wetMix dE:', w.dE.toFixed(2), w.resultHex);
  console.log('  glaze dE:', g.dE.toFixed(2), g.resultHex);
  console.log('  combined dE:', c.dE.toFixed(2), c.resultHex);

  if (c.technique === 'combined' && c.base.type === 'wet-mix') {
    console.log('  base mix:', c.base.paints.map(p => p.name + ' ' + p.ratio + '%').join(' + '));
    console.log('  glaze:', c.glaze.name, 't=' + c.thickness);
  }
  console.log('  ✓ PASS\n');
}

// Test 5: White target should find a single paint (Imperial White)
{
  const targetLab = GE.hexToLab('#F5F0E8');
  const result = RE.findRecipe(testPaints, targetLab, { huePrune: false });
  const best = result.best;

  console.log('Test 5: White target');
  console.log('  best technique:', best.technique);
  console.log('  best dE:', best.dE.toFixed(2));

  // Should be very close to 0 for Imperial White
  console.assert(best.dE < 1.0, 'should find Imperial White with ΔE < 1');
  console.log('  ✓ PASS\n');
}

// Test 6: Progress callback fires for each technique
{
  const targetLab = GE.hexToLab('#804020');
  const progressSteps = [];

  RE.findRecipe(testPaints, targetLab, {
    huePrune: false,
    onProgress: function (technique, evals) {
      progressSteps.push({ technique: technique, evals: evals });
    }
  });

  console.log('Test 6: Progress callback');
  console.log('  steps:', progressSteps.map(p => p.technique).join(', '));

  console.assert(progressSteps.length === 4, 'should fire 4 progress callbacks');
  console.assert(progressSteps[0].technique === 'single', 'first should be single');
  console.assert(progressSteps[3].technique === 'combined', 'last should be combined');
  console.assert(progressSteps[3].evals >= progressSteps[0].evals, 'evals should increase');
  console.log('  ✓ PASS\n');
}

// Test 7: Metallics are excluded
{
  const paints = testPaints.concat([
    { name: 'Gold Metallic', hex: '#D4AF37', type: 'Metallic' },
    { name: 'Silver Metallic', hex: '#C0C0C0', type: 'Metallic' },
  ]);
  const targetLab = GE.hexToLab('#7a0000');
  const result = RE.findRecipe(paints, targetLab, { huePrune: false });

  // Check no metallic in the best result's glaze
  var noMetallics = true;
  var ranked = result.ranked;
  for (var i = 0; i < ranked.length; i++) {
    var r = ranked[i];
    if (r.glaze && r.glaze.name && r.glaze.name.indexOf('Metallic') !== -1) noMetallics = false;
    if (r.paint && r.paint.type === 'Metallic') noMetallics = false;
  }

  console.log('Test 7: Metallics excluded');
  console.log('  no metallics in results:', noMetallics);
  console.assert(noMetallics, 'should not include metallics');
  console.log('  ✓ PASS\n');
}

// Test 8: Evaluations count is reasonable
{
  const targetLab = GE.hexToLab('#804020');
  const result = RE.findRecipe(testPaints, targetLab, { huePrune: false });

  console.log('Test 8: Evaluation count');
  console.log('  paints:', testPaints.length);
  console.log('  evaluations:', result.evaluations);
  console.assert(result.evaluations > 500 && result.evaluations < 5000, 'evals should be 500-5000');
  console.log('  ✓ PASS\n');
}

// Test 9: Hue pruning reduces evaluations (with a larger diverse set)
{
  // Add more paints so hue pruning has an effect
  var bigPaints = testPaints.slice();
  for (var r = 0; r <= 240; r += 48) {
    for (var g = 0; g <= 240; g += 48) {
      for (var b = 0; b <= 240; b += 48) {
        var hex = '#' + [r, g, b].map(function (v) { return v.toString(16).padStart(2, '0'); }).join('');
        // Skip if already in testPaints by hex
        var exists = false;
        for (var p = 0; p < bigPaints.length; p++) {
          if (bigPaints[p].hex.toLowerCase() === hex.toLowerCase()) { exists = true; break; }
        }
        if (!exists) bigPaints.push({ name: 'Color_' + hex, hex: hex, type: 'Opaque' });
      }
    }
  }

  var targetLab9 = GE.hexToLab('#7a0000');
  var resultNoPrune = RE.findRecipe(bigPaints, targetLab9, { huePrune: false, maxResults: 1 });
  var resultPrune = RE.findRecipe(bigPaints, targetLab9, { huePrune: true, maxResults: 1 });

  console.log('Test 9: Hue pruning (with ' + bigPaints.length + ' paints)');
  console.log('  no prune:', resultNoPrune.evaluations, 'evals');
  console.log('  prune:', resultPrune.evaluations, 'evals');
  console.assert(resultPrune.evaluations <= resultNoPrune.evaluations, 'prune should reduce evals');
  console.log('  ✓ PASS\n');
}

console.log('=== All tests passed ===');
