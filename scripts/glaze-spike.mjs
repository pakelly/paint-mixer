/**
 * Glaze Layering Proof-of-Concept
 *
 * Implements the Kubelka-Munk finite-thickness film-over-substrate formula
 * using spectral.js's internal K/S data.
 *
 * Formula (from artisttools.org + canonical K-M theory):
 *   For each wavelength band i:
 *     a = 1 + KS_film[i]          (where KS_film = K/S ratio of the glaze paint)
 *     b = sqrt(a² - 1)
 *     R_layer = (1 - R_sub[i] * (a - b * coth(b * thickness))) /
 *               (a - R_sub[i] + b * coth(b * thickness))
 *
 *   When thickness → ∞, coth → 1, and R_layer → R_∞ (masstone of the film)
 *   When thickness → 0, coth → ∞, and R_layer → R_sub (substrate shows through)
 *
 * Thickness mapping (from artisttools.org):
 *   slider value e ∈ [0, 1] → physical thickness = 0.005 * 120^e
 *   Default glaze: slider 0.45 → thickness ≈ 0.0385
 *   Range: 0.005 (very thin) to 0.6 (thick/opaque)
 */

import { createRequire } from 'module';
const require = createRequire('/tmp/node_modules/');
const spectral = require('spectral.js');
const { Color, mix } = spectral;

// --- K-M Layering Formula ---

/**
 * Computes the reflectance of a finite-thickness K-M film over a substrate.
 *
 * @param {number[]} R_sub - Substrate reflectance (38-band array)
 * @param {number[]} KS_film - K/S values of the film paint (38-band array)
 * @param {number} thickness - Film thickness (dimensionless K-M units)
 * @returns {number[]} - Resulting 38-band reflectance
 */
function kmLayer(R_sub, KS_film, thickness) {
  if (thickness <= 0) return R_sub.slice();

  return R_sub.map((Rg, i) => {
    const a = 1 + Math.max(1e-9, KS_film[i]);
    const b = Math.sqrt(a * a - 1);
    // coth(x) = 1/tanh(x), clamped to prevent overflow
    const coth = 1 / Math.tanh(Math.min(50, b * thickness));

    const R = (1 - Rg * (a - b * coth)) / (a - Rg + b * coth);
    return Math.min(1, Math.max(1e-6, R));
  });
}

/**
 * Converts artisttools.org slider value (0-1) to K-M thickness.
 * thickness = 0.005 * 120^slider
 */
function sliderToThickness(slider) {
  const clamped = Math.max(0, Math.min(1, slider));
  return 0.005 * Math.pow(120, clamped);
}

// --- Test Cases ---

console.log('=== Glaze Layering Proof of Concept ===\n');
console.log('Using spectral.js with 38-band reflectance curves\n');

// Create colors
const whiteBase = new Color('#FFFFFF');
const redGlaze = new Color('#FF0000');
const blackBase = new Color('#000000');
const grayBase = new Color('#808080');

console.log('Colors:');
console.log(`  White base:  R[0]=${whiteBase.R[0].toFixed(6)}, KS[0]=${whiteBase.KS[0].toFixed(6)}`);
console.log(`  Red glaze:   R[0]=${redGlaze.R[0].toFixed(6)}, KS[0]=${redGlaze.KS[0].toFixed(6)}`);
console.log(`  Black base:  R[0]=${blackBase.R[0].toFixed(6)}, KS[0]=${blackBase.KS[0].toFixed(6)}`);
console.log(`  Gray base:   R[0]=${grayBase.R[0].toFixed(6)}, KS[0]=${grayBase.KS[0].toFixed(6)}`);
console.log();

// Test thickness values (raw K-M units, not slider values)
const thicknesses = [0.005, 0.01, 0.025, 0.0385, 0.05, 0.1, 0.2, 0.6];

console.log('=== Red Glaze (#FF0000) over White Base (#FFFFFF) ===\n');
console.log('Thickness  | Slider  | Result Hex | Description');
console.log('-'.repeat(65));

for (const t of thicknesses) {
  // Convert thickness back to slider value for display
  const slider = Math.log(t / 0.005) / Math.log(120);
  const result_R = kmLayer(whiteBase.R, redGlaze.KS, t);
  const resultColor = new Color(result_R);
  const hex = resultColor.toString({ format: 'hex', method: 'clip' });
  const desc = t < 0.01 ? 'very thin glaze' :
               t < 0.03 ? 'thin glaze' :
               t < 0.06 ? 'standard glaze' :
               t < 0.15 ? 'thick glaze' :
               t < 0.4 ? 'heavy glaze' : 'near masstone';
  console.log(`  ${t.toFixed(5).padStart(7)} | ${slider.toFixed(2).padStart(6)} | ${hex}     | ${desc}`);
}

console.log();
console.log('=== Red Glaze (#FF0000) over Black Base (#000000) ===\n');
console.log('Thickness  | Slider  | Result Hex | Description');
console.log('-'.repeat(65));

for (const t of thicknesses) {
  const slider = Math.log(t / 0.005) / Math.log(120);
  const result_R = kmLayer(blackBase.R, redGlaze.KS, t);
  const resultColor = new Color(result_R);
  const hex = resultColor.toString({ format: 'hex', method: 'clip' });
  console.log(`  ${t.toFixed(5).padStart(7)} | ${slider.toFixed(2).padStart(6)} | ${hex}     | ${t < 0.03 ? 'thin' : t < 0.1 ? 'medium' : 'thick'}`);
}

console.log();
console.log('=== Red Glaze (#FF0000) over Gray Base (#808080) ===\n');
console.log('Thickness  | Slider  | Result Hex');
console.log('-'.repeat(45));

for (const t of thicknesses) {
  const slider = Math.log(t / 0.005) / Math.log(120);
  const result_R = kmLayer(grayBase.R, redGlaze.KS, t);
  const resultColor = new Color(result_R);
  const hex = resultColor.toString({ format: 'hex', method: 'clip' });
  console.log(`  ${t.toFixed(5).padStart(7)} | ${slider.toFixed(2).padStart(6)} | ${hex}`);
}

// --- Comparison with wet mixing ---
console.log('\n=== Comparison: Wet Mix vs Glaze Layering ===\n');
console.log('Red + White at various ratios vs Red glazed over White\n');

const mixRatios = [
  [0.1, 0.9],
  [0.25, 0.75],
  [0.5, 0.5],
  [0.75, 0.25],
  [0.9, 0.1],
];

console.log('Wet Mix (red:white) | Mix Hex   | Glaze Thickness | Glaze Hex');
console.log('-'.repeat(75));

const glazeThicknessesForComparison = [0.01, 0.0385, 0.1, 0.2, 0.6];

for (let i = 0; i < mixRatios.length; i++) {
  const [rRatio, wRatio] = mixRatios[i];
  const mixedColor = mix([redGlaze, rRatio], [whiteBase, wRatio]);
  const mixHex = mixedColor.toString({ format: 'hex', method: 'clip' });

  const t = glazeThicknessesForComparison[i];
  const result_R = kmLayer(whiteBase.R, redGlaze.KS, t);
  const glazeColor = new Color(result_R);
  const glazeHex = glazeColor.toString({ format: 'hex', method: 'clip' });

  console.log(`  ${rRatio.toFixed(2)}:${wRatio.toFixed(2)}          | ${mixHex}   | ${t.toFixed(5).padStart(7)}       | ${glazeHex}`);
}

// --- Multi-layer test ---
console.log('\n=== Multi-Layer: Yellow over Red over White ===\n');

const yellowGlaze = new Color('#FFFF00');
let currentR = whiteBase.R;

const layers = [
  { color: redGlaze, thickness: 0.0385, name: 'Red #FF0000' },
  { color: yellowGlaze, thickness: 0.0385, name: 'Yellow #FFFF00' },
];

console.log('Layer | Color          | Thickness | Result Hex');
console.log('-'.repeat(55));
console.log(`Base  | White #FFFFFF  |     —     | ${new Color(currentR).toString({ format: 'hex', method: 'clip' })}`);

for (const layer of layers) {
  currentR = kmLayer(currentR, layer.color.KS, layer.thickness);
  const hex = new Color(currentR).toString({ format: 'hex', method: 'clip' });
  console.log(`${(layers.indexOf(layer) + 1).toString().padStart(5)} | ${layer.name.padEnd(14)} | ${layer.thickness.toFixed(5)}   | ${hex}`);
}

console.log('\n=== Slider → Thickness Mapping (artisttools.org formula) ===\n');
console.log('Slider | Thickness   | Notes');
console.log('-'.repeat(50));
const sliders = [0, 0.1, 0.2, 0.3, 0.45, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0];
for (const s of sliders) {
  const t = sliderToThickness(s);
  const note = s === 0.45 ? '← default glaze' : s === 0 ? 'barely visible' : s === 1 ? 'near masstone' : '';
  console.log(`  ${s.toFixed(2)} | ${t.toFixed(6)}  | ${note}`);
}

console.log('\n=== Done ===');
