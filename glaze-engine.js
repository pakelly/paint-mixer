/**
 * glaze-engine.js — K-M Layering Engine for Paint Mixer
 *
 * Standalone module implementing Kubelka-Munk finite-thickness film
 * layering over a substrate. Uses spectral.js for K/S data extraction.
 *
 * Dependencies: spectral.js (global `spectral` object, loaded via CDN)
 * No dependencies on paint-mixer.html inline code.
 *
 * Formula (from Kubelka 1948, validated against artisttools.org):
 *   For each wavelength band i:
 *     a = 1 + max(1e-9, KS_film[i])
 *     b = sqrt(a² - 1)
 *     coth = 1 / tanh(min(50, b * thickness))
 *     R_result[i] = clamp((1 - R_sub[i] * (a - b * coth)) / (a - R_sub[i] + b * coth), 1e-6, 1)
 */

(function (global) {
  'use strict';

  // --- Constants ---
  const SIZE = 38; // spectral.js uses 38 bands (380-780nm, 10nm steps)

  // --- Color cache (avoids repeated spectral.Color construction) ---
  const _colorCache = {};
  function _color(hex) {
    if (!_colorCache[hex]) _colorCache[hex] = new global.spectral.Color(hex);
    return _colorCache[hex];
  }

  // --- Core K-M Layering Formula ---

  /**
   * Computes reflectance of a finite-thickness K-M film over a substrate.
   * @param {number[]} R_sub - Substrate reflectance (38-band array)
   * @param {number[]} KS_film - K/S values of the film paint (38-band array)
   * @param {number} thickness - Film thickness (dimensionless K-M units)
   * @returns {number[]} - Resulting 38-band reflectance
   */
  // Cap K/S at 100 — spectral.js gives #000000 infinite K/S (R=0 → (1-R)²/2R = ∞)
  // Real Matt Black paint has ~2-5% reflectance. Darkest real paints (Dark Crimson #3E1714) have KS~60.
  // Cap of 100 keeps black as strongest absorber but allows visible glazing gradient.
  var KS_CAP = 100;

  function kmLayer(R_sub, KS_film, thickness) {
    if (thickness <= 0) return R_sub.slice();

    return R_sub.map(function (Rg, i) {
      var ks = Math.min(KS_CAP, Math.max(1e-9, KS_film[i]));
      var a = 1 + ks;
      var b = Math.sqrt(a * a - 1);
      var coth = 1 / Math.tanh(Math.min(50, b * thickness));
      var R = (1 - Rg * (a - b * coth)) / (a - Rg + b * coth);
      return Math.min(1, Math.max(1e-6, R));
    });
  }

  /**
   * Glaze a paint over a base color at a given thickness.
   * @param {string|spectral.Color} base - Base color (hex string or Color object)
   * @param {string|spectral.Color} glaze - Glaze paint (hex string or Color object)
   * @param {number} thickness - Film thickness (K-M units, default 0.043)
   * @returns {spectral.Color} - Resulting color
   */
  function glaze(base, glazePaint, thickness) {
    if (thickness === undefined) thickness = 0.043;
    var baseColor = typeof base === 'string' ? _color(base) : base;
    var glazeColor = typeof glazePaint === 'string' ? _color(glazePaint) : glazePaint;
    var resultR = kmLayer(baseColor.R, glazeColor.KS, thickness);
    return new global.spectral.Color(resultR);
  }

  /**
   * Multi-layer stacking: apply layers sequentially over a base.
   * @param {string|spectral.Color} base - Base color
   * @param {Array} layers - [{color: hex|Color, thickness: number}, ...]
   * @returns {spectral.Color} - Final resulting color
   */
  function glazeStack(base, layers) {
    var currentR = (typeof base === 'string' ? _color(base) : base).R.slice();
    for (var i = 0; i < layers.length; i++) {
      var layerColor = typeof layers[i].color === 'string' ? _color(layers[i].color) : layers[i].color;
      currentR = kmLayer(currentR, layerColor.KS, layers[i].thickness);
    }
    return new global.spectral.Color(currentR);
  }

  // --- Thickness mapping ---

  /**
   * Converts slider value (0-1) to K-M thickness.
   * Exponential mapping from artisttools.org: 0.005 * 120^slider
   * Default glaze: slider 0.45 → thickness 0.043
   */
  function sliderToThickness(slider) {
    var clamped = Math.max(0, Math.min(1, slider));
    return 0.005 * Math.pow(120, clamped);
  }

  // --- Color space utilities (self-contained, not shared with main app) ---

  function hexToRgb(hex) {
    hex = hex.replace('#', '');
    return [
      parseInt(hex.substr(0, 2), 16),
      parseInt(hex.substr(2, 2), 16),
      parseInt(hex.substr(4, 2), 16)
    ];
  }

  function srgbToLinear(c) {
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }

  function rgbToXyz(rgb) {
    var r = srgbToLinear(rgb[0] / 255);
    var g = srgbToLinear(rgb[1] / 255);
    var b = srgbToLinear(rgb[2] / 255);
    return [
      r * 0.4124564 + g * 0.3575761 + b * 0.1804375,
      r * 0.2126729 + g * 0.7151522 + b * 0.0721750,
      r * 0.0193339 + g * 0.1191920 + b * 0.9503041
    ];
  }

  function xyzToLab(x, y, z) {
    var Xn = 0.95047, Yn = 1.0, Zn = 1.08883;
    function f(t) { return t > 0.008856 ? Math.cbrt(t) : (7.787 * t + 16 / 116); }
    var fx = f(x / Xn), fy = f(y / Yn), fz = f(z / Zn);
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
  }

  function rgbToLab(rgb) {
    var xyz = rgbToXyz(rgb);
    return xyzToLab(xyz[0], xyz[1], xyz[2]);
  }

  function hexToLab(hex) {
    return rgbToLab(hexToRgb(hex));
  }

  function colorToLab(color) {
    var rgb = color.sRGB.map(function (v) { return Math.max(0, Math.min(255, Math.round(v))); });
    return rgbToLab([rgb[0] / 255 * 255, rgb[1] / 255 * 255, rgb[2] / 255 * 255]);
  }

  // --- CIEDE2000 ---

  function deltaE2000(lab1, lab2) {
    var L1 = lab1[0], a1 = lab1[1], b1 = lab1[2];
    var L2 = lab2[0], a2 = lab2[1], b2 = lab2[2];
    var kL = 1, kC = 1, kH = 1;

    var C1 = Math.sqrt(a1 * a1 + b1 * b1);
    var C2 = Math.sqrt(a2 * a2 + b2 * b2);
    var Cbar = (C1 + C2) / 2;
    var Cbar7 = Math.pow(Cbar, 7);
    var G = 0.5 * (1 - Math.sqrt(Cbar7 / (Cbar7 + Math.pow(25, 7))));
    var a1p = (1 + G) * a1;
    var a2p = (1 + G) * a2;
    var C1p = Math.sqrt(a1p * a1p + b1 * b1);
    var C2p = Math.sqrt(a2p * a2p + b2 * b2);
    var h1p = (a1p === 0 && b1 === 0) ? 0 : (Math.atan2(b1, a1p) * 180 / Math.PI + 360) % 360;
    var h2p = (a2p === 0 && b2 === 0) ? 0 : (Math.atan2(b2, a2p) * 180 / Math.PI + 360) % 360;

    var dLp = L2 - L1;
    var dCp = C2p - C1p;
    var dhp;
    if (C1p * C2p === 0) {
      dhp = 0;
    } else {
      var diff = h2p - h1p;
      if (Math.abs(diff) > 180) diff += diff > 0 ? -360 : 360;
      dhp = diff;
    }
    var dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin(dhp * Math.PI / 360);

    var Lbarp = (L1 + L2) / 2;
    var Cbarp = (C1p + C2p) / 2;
    var hbarp;
    if (C1p * C2p === 0) {
      hbarp = h1p + h2p;
    } else {
      var absDiff = Math.abs(h1p - h2p);
      hbarp = absDiff > 180 ? (h1p + h2p + 360) / 2 : (h1p + h2p) / 2;
    }

    var T = 1 - 0.17 * Math.cos((hbarp - 30) * Math.PI / 180)
          + 0.24 * Math.cos((2 * hbarp) * Math.PI / 180)
          + 0.32 * Math.cos((3 * hbarp + 6) * Math.PI / 180)
          - 0.20 * Math.cos((4 * hbarp - 63) * Math.PI / 180);

    var dTheta = 30 * Math.exp(-Math.pow((hbarp - 275) / 25, 2));
    var RC = 2 * Math.sqrt(Math.pow(Cbarp, 7) / (Math.pow(Cbarp, 7) + Math.pow(25, 7)));
    var SL = 1 + (0.015 * Math.pow(Lbarp - 50, 2)) / Math.sqrt(20 + Math.pow(Lbarp - 50, 2));
    var SC = 1 + 0.045 * Cbarp;
    var SH = 1 + 0.015 * Cbarp * T;
    var RT = -Math.sin(2 * dTheta * Math.PI / 180) * RC;

    return Math.sqrt(
      Math.pow(dLp / (kL * SL), 2) +
      Math.pow(dCp / (kC * SC), 2) +
      Math.pow(dHp / (kH * SH), 2) +
      RT * (dCp / (kC * SC)) * (dHp / (kH * SH))
    );
  }

  // --- HSV utilities for hue pruning ---

  function rgbToHsv(rgb) {
    var r = rgb[0] / 255, g = rgb[1] / 255, b = rgb[2] / 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b);
    var d = max - min;
    var h = 0;
    if (d !== 0) {
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
      if (h < 0) h += 360;
    }
    var s = max === 0 ? 0 : d / max;
    var v = max;
    return [h, s, v];
  }

  function hueDistance(h1, h2) {
    var diff = Math.abs(h1 - h2);
    return diff > 180 ? 360 - diff : diff;
  }

  // --- Search: find best (base, glaze) pair for target ---

  /**
   * Search all (base, glaze) pairs for best match to target color.
   * @param {Array} paints - Array of paint objects {name, hex, ...}
   * @param {number[]} targetLab - Target color in Lab
   * @param {Object} options - {thickness, maxResults, huePrune, extraBases}
   * @returns {Array} - Ranked results [{base, glaze, resultHex, dE, resultLab}, ...]
   */
  function findGlaze(paints, targetLab, options) {
    options = options || {};
    var thickness = options.thickness !== undefined ? options.thickness : 0.043;
    var maxResults = options.maxResults || 5;
    var huePrune = options.huePrune !== undefined ? options.huePrune : true;
    var extraBases = options.extraBases || [];

    // Standard primers as extra bases
    var primers = [
      { name: 'White Primer', hex: '#FFFFFF' },
      { name: 'Grey Primer', hex: '#808080' },
      { name: 'Black Primer', hex: '#000000' }
    ];
    var allBases = extraBases.concat(primers);

    // Compute target hue for pruning
    var targetHsv = rgbToHsv([
      Math.round((targetLab[0] + 16) * 255 / 116), // rough L→V for pruning only
      128, 128
    ]);
    // Better: use the target RGB directly if available
    // We'll compute hue from Lab via XYZ→RGB
    var targetRgb = labToRgb(targetLab);
    targetHsv = rgbToHsv(targetRgb);

    var results = [];

    function evaluate(basePaint, glazePaint) {
      var resultColor = glaze(basePaint.hex, glazePaint.hex, thickness);
      var resultRgb = resultColor.sRGB.map(function (v) { return Math.max(0, Math.min(255, Math.round(v))); });
      var resultLab = rgbToLab(resultRgb);
      var dE = deltaE2000(resultLab, targetLab);
      results.push({
        base: basePaint,
        glaze: glazePaint,
        thickness: thickness,
        resultHex: '#' + resultRgb.map(function (v) {
          return v.toString(16).padStart(2, '0');
        }).join(''),
        resultLab: resultLab,
        dE: dE
      });
    }

    // Search: bases (user paints + primers) × glazes (user paints)
    for (var bi = 0; bi < allBases.length; bi++) {
      var base = allBases[bi];
      if (huePrune) {
        var baseHsv = rgbToHsv(hexToRgb(base.hex));
        if (hueDistance(baseHsv[0], targetHsv[0]) > 120 && targetHsv[1] > 0.15) continue;
      }
      for (var gi = 0; gi < paints.length; gi++) {
        var glazePaint = paints[gi];
        // Skip metallics for glazing
        if (glazePaint.type === 'Metallic') continue;
        // Don't glaze a paint over itself
        if (base.hex === glazePaint.hex) continue;
        if (huePrune) {
          var glazeHsv = rgbToHsv(hexToRgb(glazePaint.hex));
          if (hueDistance(glazeHsv[0], targetHsv[0]) > 120 && targetHsv[1] > 0.15) continue;
        }
        evaluate(base, glazePaint);
      }
    }

    // Also search user paints as bases (not just primers)
    for (var bi2 = 0; bi2 < paints.length; bi2++) {
      var base2 = paints[bi2];
      if (huePrune) {
        var baseHsv2 = rgbToHsv(hexToRgb(base2.hex));
        if (hueDistance(baseHsv2[0], targetHsv[0]) > 120 && targetHsv[1] > 0.15) continue;
      }
      for (var gi2 = 0; gi2 < paints.length; gi2++) {
        var glazePaint2 = paints[gi2];
        if (glazePaint2.type === 'Metallic') continue;
        if (base2.hex === glazePaint2.hex) continue;
        if (huePrune) {
          var glazeHsv2 = rgbToHsv(hexToRgb(glazePaint2.hex));
          if (hueDistance(glazeHsv2[0], targetHsv[0]) > 120 && targetHsv[1] > 0.15) continue;
        }
        evaluate(base2, glazePaint2);
      }
    }

    // Sort by ΔE ascending, return top N
    results.sort(function (a, b) { return a.dE - b.dE; });

    // Deduplicate (same base+glaze pair might appear from both loops)
    var seen = {};
    var deduped = [];
    for (var i = 0; i < results.length; i++) {
      var key = results[i].base.hex + '|' + results[i].glaze.hex;
      if (!seen[key]) {
        seen[key] = true;
        deduped.push(results[i]);
      }
    }

    return deduped.slice(0, maxResults);
  }

  // Lab → RGB (for hue pruning)
  function labToRgb(lab) {
    var L = lab[0], a = lab[1], b = lab[2];
    var Y = (L + 16) / 116;
    var X = a / 500 + Y;
    var Z = Y - b / 200;
    var Xn = 0.95047, Yn = 1.0, Zn = 1.08883;
    X *= Xn; Y *= Yn; Z *= Zn;
    function fInv(t) { return t > 0.206893 ? t * t * t : (t - 16 / 116) / 7.787; }
    X = fInv(X); Y = fInv(Y); Z = fInv(Z);
    var r = X * 3.2406 + Y * (-1.5372) + Z * (-0.4986);
    var g = X * (-0.9689) + Y * 1.8758 + Z * 0.0415;
    var b_ = X * 0.0557 + Y * (-0.2040) + Z * 1.0570;
    function linearToSrgb(c) { return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055; }
    r = linearToSrgb(r); g = linearToSrgb(g); b_ = linearToSrgb(b_);
    return [
      Math.max(0, Math.min(255, Math.round(r * 255))),
      Math.max(0, Math.min(255, Math.round(g * 255))),
      Math.max(0, Math.min(255, Math.round(b_ * 255)))
    ];
  }

  // --- Export ---

  global.GlazeEngine = {
    kmLayer: kmLayer,
    glaze: glaze,
    glazeStack: glazeStack,
    findGlaze: findGlaze,
    sliderToThickness: sliderToThickness,
    deltaE2000: deltaE2000,
    rgbToLab: rgbToLab,
    hexToLab: hexToLab,
    hexToRgb: hexToRgb,
    rgbToHsv: rgbToHsv,
    hueDistance: hueDistance,
    clearCache: function () { for (var k in _colorCache) delete _colorCache[k]; }
  };

})(typeof window !== 'undefined' ? window : typeof global !== 'undefined' ? global : this);
