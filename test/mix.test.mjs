import { test, describe } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

// Load Spectral.js (CommonJS module)
const __dirname = dirname(fileURLToPath(import.meta.url));
const spectralSrc = readFileSync(join(__dirname, 'spectral.js'), 'utf-8');
const spectralModule = { exports: {} };
// Evaluate in a function scope to capture exports
new Function('module', 'exports', spectralSrc)(spectralModule, spectralModule.exports);
const spectral = spectralModule.exports;

// Helper: hex string → [r, g, b]
function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [
    parseInt(h.substring(0, 2), 16),
    parseInt(h.substring(2, 4), 16),
    parseInt(h.substring(4, 6), 16),
  ];
}

// Helper: mix paints via spectral.js, return hex string
function spectralMix(paintHexes, ratios) {
  const colors = paintHexes.map(h => new spectral.Color(h));
  const args = colors.map((c, i) => [c, ratios[i]]);
  return spectral.mix(...args).toString();
}

// Helper: ΔE between two hex colors (simple RGB distance for test purposes)
function rgbDistance(hex1, hex2) {
  const [r1, g1, b1] = hexToRgb(hex1);
  const [r2, g2, b2] = hexToRgb(hex2);
  return Math.sqrt((r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2);
}

describe('Spectral.js mixing — physical accuracy contracts', () => {

  // === CONTRACT 1: Blue + Yellow should produce green (subtractive mixing) ===
  // This is the fundamental test that distinguishes KM from arithmetic mean.
  test('Blue + Yellow 50/50 produces green, not gray', () => {
    const result = spectralMix(['#0000ff', '#ffff00'], [0.5, 0.5]);
    const [r, g, b] = hexToRgb(result);
    // Green channel should be the dominant or near-dominant channel
    assert.ok(g > r && g > b,
      `Expected green dominant, got ${result} (r=${r}, g=${g}, b=${b})`);
    // Should not be gray (all channels roughly equal)
    const channelSpread = Math.max(r, g, b) - Math.min(r, g, b);
    assert.ok(channelSpread > 20,
      `Expected non-gray result, got ${result} with channel spread ${channelSpread}`);
  });

  // === CONTRACT 2: Black + White should produce mid-gray ===
  // This is the fundamental test that distinguishes KM from geometric mean.
  test('Black + White 50/50 produces mid-gray, not black', () => {
    const result = spectralMix(['#000000', '#ffffff'], [0.5, 0.5]);
    const [r, g, b] = hexToRgb(result);
    // Should be roughly equal channels (gray)
    const channelSpread = Math.max(r, g, b) - Math.min(r, g, b);
    assert.ok(channelSpread < 15,
      `Expected gray, got ${result} with channel spread ${channelSpread}`);
    // Should be in the mid-range, not near-black
    assert.ok(r > 80 && r < 200,
      `Expected mid-gray (80-200), got ${result} (r=${r})`);
  });

  // === CONTRACT 3: Identity mix — single paint returns its own color ===
  test('Single paint at 100% returns its own color', () => {
    const result = spectralMix(['#ff0000'], [1.0]);
    const dist = rgbDistance(result.toLowerCase(), '#ff0000');
    assert.ok(dist < 15,
      `Expected close to #ff0000, got ${result} (distance ${dist})`);
  });

  // === CONTRACT 4: Complementary colors produce muted/muddy tones, not pure gray ===
  // Red + Green should produce a muddy brown/olive, not gray
  test('Red + Green 50/50 produces muddy tone, not pure gray', () => {
    const result = spectralMix(['#ff0000', '#00ff00'], [0.5, 0.5]);
    const [r, g, b] = hexToRgb(result);
    // Should not be bright/saturated — both channels should be moderate
    assert.ok(r < 200 && g < 200,
      `Expected muted result, got ${result} (r=${r}, g=${g})`);
    // Should have some warmth (red/green-ish, not blue)
    assert.ok(b < r || b < g,
      `Expected warm/muddy tone, got ${result} (b=${b} >= both r=${r} and g=${g})`);
  });

  // === CONTRACT 5: Same-color mix is identity ===
  test('Two identical colors 50/50 returns same color', () => {
    const result = spectralMix(['#3366aa', '#3366aa'], [0.5, 0.5]);
    const dist = rgbDistance(result.toLowerCase(), '#3366aa');
    assert.ok(dist < 15,
      `Expected close to #3366aa, got ${result} (distance ${dist})`);
  });

  // === CONTRACT 6: 3-paint mix works and produces valid color ===
  test('Three-paint mix produces valid hex color', () => {
    const result = spectralMix(['#ff0000', '#00ff00', '#0000ff'], [1, 1, 1]);
    // Should be a valid hex string
    assert.match(result, /^#[0-9a-f]{6}$/i);
    const [r, g, b] = hexToRgb(result);
    // Equal parts R+G+B should produce a dark/muted color (not white, not pure black)
    assert.ok(r < 200 || g < 200 || b < 200,
      `Expected muted result from primary mix, got ${result}`);
  });

  // === CONTRACT 7: Gradual black-to-white gradient ===
  test('Black-to-white gradient is monotonic and smooth', () => {
    const stops = [0.0, 0.25, 0.5, 0.75, 1.0];
    const results = stops.map(w => {
      const hex = spectralMix(['#000000', '#ffffff'], [w, 1 - w]);
      return hexToRgb(hex)[0]; // R channel as proxy for luminance
    });
    // Should be monotonically decreasing (more black = lower value)
    for (let i = 1; i < results.length; i++) {
      assert.ok(results[i] <= results[i - 1] + 5,
        `Gradient not monotonic at step ${i}: ${results[i - 1]} → ${results[i]}`);
    }
    // Endpoints should be far apart
    assert.ok(Math.abs(results[0] - results[4]) > 100,
      `Gradient range too narrow: ${results[0]} to ${results[4]}`);
  });

  // === CONTRACT 8: Adding white lightens, adding black darkens ===
  test('Adding white lightens a color, adding black darkens it', () => {
    const base = '#cc4422';
    const lightened = spectralMix([base, '#ffffff'], [0.7, 0.3]);
    const darkened = spectralMix([base, '#000000'], [0.7, 0.3]);
    const baseL = hexToRgb(base)[0];
    const lightL = hexToRgb(lightened)[0];
    const darkL = hexToRgb(darkened)[0];
    assert.ok(lightL > baseL,
      `Adding white should lighten: base=${baseL}, mixed=${lightL}`);
    assert.ok(darkL < baseL,
      `Adding black should darken: base=${baseL}, mixed=${darkL}`);
  });
});
