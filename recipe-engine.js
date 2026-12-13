/**
 * recipe-engine.js — Unified Recipe Search Engine for Paint Mixer
 *
 * Searches all available techniques (single paint, wet mix, glaze, wet-mix-then-glaze)
 * to find the best pipeline recipe toward a target color.
 *
 * Real-world model:
 *   Step 1: Base coat at 100% opacity (single paint or 2-paint wet mix)
 *   Step 2: Glaze on top (single paint at variable thickness)
 *
 * Dependencies: spectral.js (global `spectral`), glaze-engine.js (global `GlazeEngine`)
 * No dependencies on paint-mixer.html inline code.
 *
 * Architecture: standalone module, communicates via window.RecipeEngine.
 */

(function (global) {
  'use strict';

  // Thickness values to scan (covers thin → heavy glaze range)
  var THICKNESS_STEPS = [0.02, 0.043, 0.08, 0.15, 0.3];

  // Ratio grid for wet mixing (0.0 to 1.0 in steps of 1/grid)
  var RATIO_GRID = 15;

  // Max wet-mix candidates to carry forward into glaze search
  var TOP_MIXES = 15;

  // --- Color helpers (delegating to GlazeEngine where available) ---

  function hexToRgb(hex) {
    return GlazeEngine.hexToRgb(hex);
  }

  function rgbToHex(rgb) {
    // Clamp to 0-255 and convert to hex
    return '#' + rgb.map(function (v) {
      return Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
    }).join('');
  }

  function rgbToLab(rgb) {
    return GlazeEngine.rgbToLab(rgb);
  }

  function hexToLab(hex) {
    return GlazeEngine.hexToLab(hex);
  }

  function deltaE2000(lab1, lab2) {
    return GlazeEngine.deltaE2000(lab1, lab2);
  }

  // --- Spectral.js color cache (shared with GlazeEngine's internal cache) ---

  function spectralColor(hex) {
    return new global.spectral.Color(hex);
  }

  // --- Wet mix: compute Lab for a mix of paints at given ratios ---

  function wetMixLab(paints, ratios) {
    var args = [];
    for (var i = 0; i < paints.length; i++) {
      var r = ratios[i];
      if (r <= 0) continue;
      args.push([spectralColor(paints[i].hex), r]);
    }
    if (args.length === 0) return null;
    var mixed = global.spectral.mix.apply(global.spectral, args);
    var rgb = mixed.sRGB; // 0-255 range
    // rgbToLab expects 0-255 values (divides by 255 internally)
    return {
      lab: rgbToLab(rgb),
      hex: rgbToHex(rgb),
      spectralColor: mixed
    };
  }

  // --- Glaze: compute result color for glaze over base ---

  function glazeResult(baseHex, glazeHex, thickness) {
    var result = GlazeEngine.glaze(baseHex, glazeHex, thickness);
    var rgb = result.sRGB; // 0-255 range
    // rgbToLab expects 0-255 values (divides by 255 internally)
    return {
      lab: rgbToLab(rgb),
      hex: rgbToHex(rgb),
      spectralColor: result
    };
  }

  // --- HSV for hue pruning ---

  function rgbToHsv(rgb) {
    return GlazeEngine.rgbToHsv(rgb);
  }

  function hueDistance(h1, h2) {
    return GlazeEngine.hueDistance(h1, h2);
  }

  // --- Main search ---

  /**
   * Search all techniques for the best recipe toward a target color.
   *
   * @param {Array} paints - Array of paint objects {name, hex, type, ...} (owned only)
   * @param {number[]} targetLab - Target color in Lab
   * @param {Object} options - {maxResults, huePrune, onProgress}
   * @returns {Object} - {best, allTechniques, count}
   *   best = {technique, dE, resultHex, resultLab, ...details}
   *   allTechniques = {single, wetMix, glaze, combined} — best of each
   */
  function findRecipe(paints, targetLab, options) {
    options = options || {};
    var maxResults = options.maxResults || 5;
    var huePrune = options.huePrune !== undefined ? options.huePrune : true;
    var onProgress = options.onProgress || null;

    // Filter out metallics
    var usable = paints.filter(function (p) { return p.type !== 'Metallic'; });
    var n = usable.length;

    // Primers as additional bases
    var primers = [
      { name: 'White Primer', hex: '#FFFFFF', type: 'Primer' },
      { name: 'Grey Primer', hex: '#808080', type: 'Primer' },
      { name: 'Black Primer', hex: '#000000', type: 'Primer' }
    ];

    // Target hue for pruning
    var targetRgb = GlazeEngine.labToRgb ? GlazeEngine.labToRgb(targetLab) : [128, 128, 128];
    var targetHsv = rgbToHsv(targetRgb);

    function hueOK(hex) {
      if (!huePrune) return true;
      var hsv = rgbToHsv(hexToRgb(hex));
      if (targetHsv[1] < 0.10) return true; // target is near-grey, allow all
      if (hsv[1] < 0.10) return true; // near-grey paint, allow as base
      return hueDistance(hsv[0], targetHsv[0]) <= 120;
    }

    var results = [];
    var evaluated = 0;

    // --- Technique 1: Single paint ---
    var bestSingle = { dE: Infinity };
    for (var i = 0; i < n; i++) {
      var lab = hexToLab(usable[i].hex);
      var dE = deltaE2000(lab, targetLab);
      evaluated++;
      if (dE < bestSingle.dE) {
        bestSingle = {
          technique: 'single',
          dE: dE,
          resultHex: usable[i].hex,
          resultLab: lab,
          paint: usable[i]
        };
      }
    }
    results.push(bestSingle);
    if (onProgress) onProgress('single', evaluated);

    // --- Technique 2: 2-paint wet mix ---
    var bestMix = { dE: Infinity };
    var topMixes = []; // carry forward top N for combined search
    var grid = RATIO_GRID;

    for (var i = 0; i < n; i++) {
      if (!hueOK(usable[i].hex)) continue;
      for (var j = i; j < n; j++) {
        if (!hueOK(usable[j].hex)) continue;
        for (var k = 0; k <= grid; k++) {
          var w1 = k / grid, w2 = 1 - k;
          if (w1 === 0 && i !== j) continue;
          if (w2 === 0 && i !== j) continue;
          var mix = wetMixLab([usable[i], usable[j]], [w1, w2]);
          if (!mix) continue;
          var dE = deltaE2000(mix.lab, targetLab);
          evaluated++;

          if (dE < bestMix.dE) {
            bestMix = {
              technique: 'wet-mix',
              dE: dE,
              resultHex: mix.hex,
              resultLab: mix.lab,
              paints: [
                { name: usable[i].name, hex: usable[i].hex, ratio: Math.round(w1 * 100) },
                { name: usable[j].name, hex: usable[j].hex, ratio: Math.round(w2 * 100) }
              ].filter(function (p) { return p.ratio > 0; })
            };
          }

          // Track top N for combined search
          topMixes.push({
            dE: dE,
            hex: mix.hex,
            lab: mix.lab,
            paints: [
              { name: usable[i].name, hex: usable[i].hex, ratio: Math.round(w1 * 100) },
              { name: usable[j].name, hex: usable[j].hex, ratio: Math.round(w2 * 100) }
            ].filter(function (p) { return p.ratio > 0; })
          });
        }
      }
    }

    // Sort and keep top N mixes
    topMixes.sort(function (a, b) { return a.dE - b.dE; });
    topMixes = topMixes.slice(0, TOP_MIXES);

    results.push(bestMix);
    if (onProgress) onProgress('wet-mix', evaluated);

    // --- Technique 3: Glaze over single paint ---
    var bestGlaze = { dE: Infinity };
    var allBases = usable.concat(primers);

    for (var bi = 0; bi < allBases.length; bi++) {
      var base = allBases[bi];
      if (!hueOK(base.hex)) continue;
      for (var gi = 0; gi < n; gi++) {
        var glazePaint = usable[gi];
        if (glazePaint.type === 'Metallic') continue;
        if (base.hex === glazePaint.hex) continue;
        if (!hueOK(glazePaint.hex)) continue;

        for (var ti = 0; ti < THICKNESS_STEPS.length; ti++) {
          var thickness = THICKNESS_STEPS[ti];
          var result = glazeResult(base.hex, glazePaint.hex, thickness);
          var dE = deltaE2000(result.lab, targetLab);
          evaluated++;

          if (dE < bestGlaze.dE) {
            bestGlaze = {
              technique: 'glaze',
              dE: dE,
              resultHex: result.hex,
              resultLab: result.lab,
              base: { name: base.name, hex: base.hex },
              glaze: { name: glazePaint.name, hex: glazePaint.hex },
              thickness: thickness
            };
          }
        }
      }
    }

    results.push(bestGlaze);
    if (onProgress) onProgress('glaze', evaluated);

    // --- Technique 4: Glaze over wet mix (combined) ---
    // Base coat can be a single paint OR a 2-paint wet mix
    var bestCombined = { dE: Infinity };

    // Include single-paint bases alongside top wet mixes
    var allMixBases = [];

    // Add single paints as potential bases (with their hex and lab)
    for (var si = 0; si < n; si++) {
      if (!hueOK(usable[si].hex)) continue;
      var sLab = hexToLab(usable[si].hex);
      allMixBases.push({
        dE: deltaE2000(sLab, targetLab),
        hex: usable[si].hex,
        lab: sLab,
        paints: [{ name: usable[si].name, hex: usable[si].hex, ratio: 100 }]
      });
    }

    // Add primers as potential bases
    for (var pi = 0; pi < primers.length; pi++) {
      if (!hueOK(primers[pi].hex)) continue;
      var pLab = hexToLab(primers[pi].hex);
      allMixBases.push({
        dE: deltaE2000(pLab, targetLab),
        hex: primers[pi].hex,
        lab: pLab,
        paints: [{ name: primers[pi].name, hex: primers[pi].hex, ratio: 100 }]
      });
    }

    // Add top 2-paint wet mixes
    allMixBases = allMixBases.concat(topMixes);

    // Sort by ΔE but keep ALL bases — a base far from target can still
    // produce great results when glazed over. The search space is small enough
    // (~80 bases × ~70 glazes × 5 thicknesses = ~28k evals, runs in ~1s).
    // This guarantees combined is a true superset of the glaze search.
    allMixBases.sort(function (a, b) { return a.dE - b.dE; });

    for (var mi = 0; mi < allMixBases.length; mi++) {
      var mixBase = allMixBases[mi];
      var baseHex = mixBase.hex;

      for (var gi = 0; gi < n; gi++) {
        var glazePaint = usable[gi];
        if (glazePaint.type === 'Metallic') continue;
        if (!hueOK(glazePaint.hex)) continue;

        for (var ti = 0; ti < THICKNESS_STEPS.length; ti++) {
          var thickness = THICKNESS_STEPS[ti];
          var result = glazeResult(baseHex, glazePaint.hex, thickness);
          var dE = deltaE2000(result.lab, targetLab);
          evaluated++;

          if (dE < bestCombined.dE) {
            bestCombined = {
              technique: 'combined',
              dE: dE,
              resultHex: result.hex,
              resultLab: result.lab,
              base: {
                type: 'wet-mix',
                paints: mixBase.paints,
                mixHex: mixBase.hex,
                mixDE: mixBase.dE
              },
              glaze: { name: glazePaint.name, hex: glazePaint.hex },
              thickness: thickness
            };
          }
        }
      }
    }

    results.push(bestCombined);
    if (onProgress) onProgress('combined', evaluated);

    // --- Sort all by ΔE ---
    results.sort(function (a, b) { return a.dE - b.dE; });

    return {
      best: results[0],
      allTechniques: {
        single: bestSingle,
        wetMix: bestMix,
        glaze: bestGlaze,
        combined: bestCombined
      },
      ranked: results,
      evaluations: evaluated
    };
  }

  // --- Export ---

  global.RecipeEngine = {
    findRecipe: findRecipe,
    wetMixLab: wetMixLab,
    glazeResult: glazeResult,
    THICKNESS_STEPS: THICKNESS_STEPS,
    RATIO_GRID: RATIO_GRID
  };

})(typeof window !== 'undefined' ? window : typeof global !== 'undefined' ? global : this);
