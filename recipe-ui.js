/**
 * recipe-ui.js — UI for Unified Recipe Search
 *
 * Adds a "Recipe" tab to Paint Mixer that searches all techniques
 * (single, wet mix, glaze, wet-mix-then-glaze) and shows the best
 * pipeline recipe toward a target color.
 *
 * Dependencies: recipe-engine.js (global `RecipeEngine`), glaze-engine.js
 * No dependencies on paint-mixer.html inline code.
 *
 * Architecture: standalone module, communicates via window.RecipeUI.
 */

(function (global) {
  'use strict';

  var state = {
    targetHex: '#7a0000',
    searching: false
  };

  function getOwnedPaints() {
    if (typeof ALL_PAINTS === 'undefined') return [];
    var collNames = (typeof COLLECTION_NAMES !== 'undefined') ? COLLECTION_NAMES : new Set();
    var owned = [];
    for (var i = 0; i < ALL_PAINTS.length; i++) {
      var p = ALL_PAINTS[i];
      if (p.type === 'Metallic') continue;
      if (collNames.has(p.name)) owned.push(p);
    }
    return owned;
  }

  // --- dE color helpers (duplicated from glaze-ui for independence) ---
  function dEColor(dE) {
    if (dE < 2) return '#4caf50';
    if (dE < 5) return '#8bc34a';
    if (dE < 10) return '#ff9800';
    return '#f44336';
  }

  function dELabel(dE) {
    if (dE < 2) return 'Excellent';
    if (dE < 5) return 'Good';
    if (dE < 10) return 'Fair';
    if (dE < 20) return 'Poor';
    return 'Very Poor';
  }

  function esc(s) {
    var d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
  }

  function swatch(hex, size) {
    size = size || 18;
    return '<div style="width:' + size + 'px;height:' + size + 'px;border-radius:3px;border:1px solid #444;background-color:' + hex + ';display:inline-block;flex-shrink:0"></div>';
  }

  // --- Build HTML ---

  function buildHTML() {
    return [
      '<div style="max-width:800px;margin:0 auto;padding:12px">',

      '<h3 style="margin:0 0 8px">Recipe Search</h3>',
      '<p style="font-size:13px;color:#888;margin:0 0 12px">',
      'Enter a target color. Searches all available techniques — single paint, wet mix, glaze, and wet-mix-then-glaze — to find the closest recipe using your collection.',
      '</p>',

      '<div style="display:flex;gap:12px;align-items:center;margin-bottom:16px;flex-wrap:wrap">',
      '<input type="color" id="recipe-target-picker" value="#7a0000" style="width:48px;height:36px;border:none;background:none;cursor:pointer">',
      '<input type="text" id="recipe-target-hex" value="#7a0000" style="padding:6px;width:120px;font-family:monospace" placeholder="#RRGGBB">',
      '<button id="recipe-search-btn" style="padding:8px 16px;cursor:pointer;background:#3b82f6;color:#fff;border:none;border-radius:6px">Search</button>',
      '<span id="recipe-status" style="font-size:13px;color:#888"></span>',
      '</div>',

      '<div id="recipe-progress" style="display:none;margin-bottom:12px">',
      '<div style="background:#333;border-radius:4px;height:8px;overflow:hidden">',
      '<div id="recipe-progress-bar" style="background:#3b82f6;height:100%;width:0%;transition:width 0.3s"></div>',
      '</div>',
      '<div id="recipe-progress-text" style="font-size:11px;color:#888;margin-top:4px"></div>',
      '</div>',

      '<div id="recipe-results"></div>',

      '</div>'
    ].join('');
  }

  // --- Render results ---

  function renderResults(result, targetHex) {
    var div = document.getElementById('recipe-results');
    if (!div) return;

    var html = '';

    // Best recipe
    var best = result.best;
    if (!best || best.dE === Infinity) {
      div.innerHTML = '<p style="color:#888">No matches found. Add paints to your collection first.</p>';
      return;
    }

    // Comparison table
    html += '<div style="margin-bottom:24px">';
    html += '<h4 style="margin:0 0 8px;color:#ccc">Technique Comparison</h4>';
    html += '<table style="width:100%;border-collapse:collapse;font-size:13px">';
    html += '<thead><tr style="border-bottom:1px solid #333;text-align:left">';
    html += '<th style="padding:6px">Technique</th>';
    html += '<th style="padding:6px">Result</th>';
    html += '<th style="padding:6px">ΔE</th>';
    html += '<th style="padding:6px">Quality</th>';
    html += '</tr></thead><tbody>';

    var techniques = [
      { key: 'single', label: 'Single paint', data: result.allTechniques.single },
      { key: 'wetMix', label: 'Wet mix (2 paints)', data: result.allTechniques.wetMix },
      { key: 'glaze', label: 'Glaze over paint', data: result.allTechniques.glaze },
      { key: 'combined', label: 'Mix + Glaze', data: result.allTechniques.combined }
    ];

    techniques.forEach(function (t) {
      var d = t.data;
      if (!d || d.dE === Infinity) return;
      var isBest = (best.technique === t.key) || (best === d);
      var rowStyle = isBest ? 'background:rgba(59,130,246,0.15);' : '';
      html += '<tr style="border-bottom:1px solid #222;' + rowStyle + '">';
      html += '<td style="padding:6px">' + (isBest ? '★ ' : '') + t.label + '</td>';
      html += '<td style="padding:6px"><div style="display:flex;align-items:center;gap:6px">' +
        swatch(d.resultHex) + '<span style="font-family:monospace">' + d.resultHex + '</span></div></td>';
      html += '<td style="padding:6px;color:' + dEColor(d.dE) + '">' + d.dE.toFixed(1) + '</td>';
      html += '<td style="padding:6px;color:' + dEColor(d.dE) + '">' + dELabel(d.dE) + '</td>';
      html += '</tr>';
    });

    html += '</tbody></table>';
    html += '</div>';

    // Best recipe details
    html += '<div style="margin-bottom:24px">';
    html += '<h4 style="margin:0 0 8px;color:#ccc">Best Recipe — ΔE ' + best.dE.toFixed(1) + ' (' + dELabel(best.dE) + ')</h4>';

    // Target swatch
    html += '<div style="display:flex;gap:12px;align-items:center;margin-bottom:12px">';
    html += '<div style="text-align:center"><div style="font-size:11px;color:#888;margin-bottom:4px">Target</div>' + swatch(targetHex, 32) + '<div style="font-family:monospace;font-size:12px;margin-top:4px">' + targetHex + '</div></div>';
    html += '<div style="font-size:20px;color:#666">→</div>';
    html += '<div style="text-align:center"><div style="font-size:11px;color:#888;margin-bottom:4px">Result</div>' + swatch(best.resultHex, 32) + '<div style="font-family:monospace;font-size:12px;margin-top:4px">' + best.resultHex + '</div></div>';
    html += '</div>';

    // Recipe steps
    html += '<div style="background:#1a1a2a;border-radius:8px;padding:12px;border:1px solid #333">';

    if (best.technique === 'single') {
      html += '<div style="font-size:14px">';
      html += '<div style="color:#888;font-size:11px;margin-bottom:4px">Step 1: Apply at 100% opacity</div>';
      html += '<div style="display:flex;align-items:center;gap:8px">' + swatch(best.paint.hex) + '<span>' + esc(best.paint.name) + '</span></div>';
      html += '</div>';
    } else if (best.technique === 'wet-mix') {
      html += '<div style="font-size:14px">';
      html += '<div style="color:#888;font-size:11px;margin-bottom:4px">Step 1: Wet mix at 100% opacity</div>';
      best.paints.forEach(function (p) {
        html += '<div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">' + swatch(p.hex) + '<span>' + esc(p.name) + ' — ' + p.ratio + '%</span></div>';
      });
      html += '<div style="margin-top:8px;font-size:12px;color:#888">Mix result: <span style="font-family:monospace">' + best.resultHex + '</span></div>';
      html += '</div>';
    } else if (best.technique === 'glaze') {
      html += '<div style="font-size:14px">';
      html += '<div style="color:#888;font-size:11px;margin-bottom:4px">Step 1: Base coat at 100% opacity</div>';
      html += '<div style="display:flex;align-items:center;gap:8px;margin-bottom:12px">' + swatch(best.base.hex) + '<span>' + esc(best.base.name) + '</span></div>';
      html += '<div style="color:#888;font-size:11px;margin-bottom:4px">Step 2: Glaze</div>';
      html += '<div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">' + swatch(best.glaze.hex) + '<span>' + esc(best.glaze.name) + ' @ t=' + best.thickness + '</span></div>';
      html += '<div style="margin-top:8px;font-size:12px;color:#888">Result: <span style="font-family:monospace">' + best.resultHex + '</span></div>';
      html += '</div>';
    } else if (best.technique === 'combined') {
      html += '<div style="font-size:14px">';
      html += '<div style="color:#888;font-size:11px;margin-bottom:4px">Step 1: Base coat — wet mix at 100% opacity</div>';
      if (best.base.type === 'wet-mix') {
        best.base.paints.forEach(function (p) {
          html += '<div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">' + swatch(p.hex) + '<span>' + esc(p.name) + ' — ' + p.ratio + '%</span></div>';
        });
        html += '<div style="margin-top:4px;font-size:12px;color:#888">Mix base: <span style="font-family:monospace">' + best.base.mixHex + '</span></div>';
      } else {
        html += '<div style="display:flex;align-items:center;gap:8px;margin-bottom:12px">' + swatch(best.base.hex || best.base.mixHex) + '<span>' + esc(best.base.name || best.base.paints[0].name) + '</span></div>';
      }
      html += '<div style="color:#888;font-size:11px;margin-bottom:4px;margin-top:12px">Step 2: Glaze</div>';
      html += '<div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">' + swatch(best.glaze.hex) + '<span>' + esc(best.glaze.name) + ' @ t=' + best.thickness + '</span></div>';
      html += '<div style="margin-top:8px;font-size:12px;color:#888">Result: <span style="font-family:monospace">' + best.resultHex + '</span></div>';
      html += '</div>';
    }

    html += '</div>'; // end recipe box
    html += '</div>'; // end best recipe section

    // Search stats
    html += '<div style="font-size:11px;color:#666;margin-top:8px">';
    html += result.evaluations + ' evaluations across ' + getOwnedPaints().length + ' owned paints';
    html += '</div>';

    div.innerHTML = html;
  }

  // --- Search ---

  function runSearch() {
    var status = document.getElementById('recipe-status');
    var searchBtn = document.getElementById('recipe-search-btn');
    var progressDiv = document.getElementById('recipe-progress');
    var progressBar = document.getElementById('recipe-progress-bar');
    var progressText = document.getElementById('recipe-progress-text');

    if (typeof RecipeEngine === 'undefined') {
      if (status) status.textContent = 'Recipe engine not loaded';
      return;
    }

    var targetHex = state.targetHex;
    if (!/^#[0-9a-fA-F]{6}$/.test(targetHex)) {
      if (status) status.textContent = 'Invalid hex color';
      return;
    }

    var paints = getOwnedPaints();
    if (paints.length === 0) {
      if (status) status.textContent = 'No owned paints — add some in the My Paints tab';
      return;
    }

    state.searching = true;
    if (searchBtn) searchBtn.disabled = true;
    if (status) status.textContent = 'Searching...';
    if (progressDiv) progressDiv.style.display = '';

    var steps = ['single', 'wet-mix', 'glaze', 'combined'];
    var stepIndex = 0;

    var targetLab = GlazeEngine.hexToLab(targetHex);

    // Run async to allow UI updates
    setTimeout(function () {
      try {
        var result = RecipeEngine.findRecipe(paints, targetLab, {
          huePrune: true,
          maxResults: 8,
          onProgress: function (technique, evals) {
            stepIndex++;
            var pct = (stepIndex / 4) * 100;
            if (progressBar) progressBar.style.width = pct + '%';
            if (progressText) progressText.textContent = 'Completed: ' + technique + ' (' + evals + ' evals)';
          }
        });

        state.searching = false;
        if (searchBtn) searchBtn.disabled = false;
        if (status) status.textContent = 'Done — ' + result.evaluations + ' evaluations';
        if (progressBar) progressBar.style.width = '100%';
        if (progressText) progressText.textContent = 'Search complete';

        // Hide progress after a moment
        setTimeout(function () {
          if (progressDiv) progressDiv.style.display = 'none';
        }, 1000);

        renderResults(result, targetHex);
      } catch (err) {
        state.searching = false;
        if (searchBtn) searchBtn.disabled = false;
        if (status) status.textContent = 'Error: ' + err.message;
        if (progressDiv) progressDiv.style.display = 'none';
      }
    }, 50);
  }

  // --- Wire up events ---

  function wireSearch() {
    var picker = document.getElementById('recipe-target-picker');
    var hexInput = document.getElementById('recipe-target-hex');
    var searchBtn = document.getElementById('recipe-search-btn');

    if (!picker || !hexInput || !searchBtn) return;

    picker.addEventListener('input', function () {
      hexInput.value = picker.value;
      state.targetHex = picker.value;
    });

    hexInput.addEventListener('input', function () {
      var val = hexInput.value.trim();
      if (/^#[0-9a-fA-F]{6}$/.test(val)) {
        picker.value = val;
        state.targetHex = val;
      }
    });

    searchBtn.addEventListener('click', runSearch);
    hexInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') runSearch();
    });
  }

  // --- Build tab ---

  function buildRecipeTab() {
    var tabContainer = document.querySelector('.tabs');
    if (!tabContainer) return;

    // Add tab button (before Glaze tab if it exists, otherwise at end)
    var tabBtn = document.createElement('button');
    tabBtn.className = 'tab';
    tabBtn.setAttribute('data-tab', 'recipe');
    tabBtn.textContent = 'Recipe';
    tabContainer.appendChild(tabBtn);

    // Add tab content
    var content = document.createElement('div');
    content.id = 'tab-recipe';
    content.className = 'tab-content';
    content.style.display = 'none';
    content.innerHTML = buildHTML();
    tabContainer.parentNode.insertBefore(content, tabContainer.nextSibling);

    // Hook into tab switching
    tabBtn.addEventListener('click', function () {
      document.querySelectorAll('.tab').forEach(function (t) { t.classList.remove('active'); });
      document.querySelectorAll('.tab-content').forEach(function (c) { c.style.display = 'none'; });
      tabBtn.classList.add('active');
      content.style.display = '';
    });

    wireSearch();
  }

  // --- Initialize on DOM ready ---

  function init() {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () {
        buildRecipeTab();
      });
    } else {
      buildRecipeTab();
    }
  }

  init();

})(typeof window !== 'undefined' ? window : typeof global !== 'undefined' ? global : this);
