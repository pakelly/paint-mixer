/**
 * glaze-ui.js — UI module for glaze feature
 *
 * Adds a "Glaze" tab to Paint Mixer. Provides:
 * 1. Custom glaze calculator (base + glaze + thickness → result)
 * 2. Glaze towards color (target → ranked recipes)
 *
 * Reads ALL_PAINTS and getUserCollection() from the global scope.
 * Does NOT modify any existing app code.
 *
 * Dependencies: GlazeEngine (from glaze-engine.js), loaded via <script> tag
 */

(function () {
  'use strict';

  // --- State ---
  var glazeState = {
    baseHex: '#FFFFFF',
    glazeHex: '#FF0000',
    thickness: 0.043,
    sliderValue: 0.45,
    targetHex: '#804020',
    searching: false
  };

  // --- Helpers ---
  function getPaints() {
    // Use user's collection if available, otherwise fall back to ALL_PAINTS
    if (typeof getUserCollection === 'function') {
      return getUserCollection();
    }
    return (typeof ALL_PAINTS !== 'undefined') ? ALL_PAINTS : [];
  }

  function dELabel(dE) {
    if (dE < 1.0) return 'Excellent match';
    if (dE < 2.0) return 'Very close';
    if (dE < 5.0) return 'Close';
    if (dE < 10.0) return 'Fair';
    return 'Poor';
  }

  function dEColor(dE) {
    if (dE < 2.0) return '#22c55e';
    if (dE < 5.0) return '#eab308';
    if (dE < 10.0) return '#f97316';
    return '#ef4444';
  }

  // --- Build UI ---

  function buildGlazeTab() {
    var tabContainer = document.querySelector('.tabs');
    if (!tabContainer) return;

    // Add tab button
    var tabBtn = document.createElement('button');
    tabBtn.className = 'tab';
    tabBtn.setAttribute('data-tab', 'glaze');
    tabBtn.textContent = 'Glaze';
    tabContainer.appendChild(tabBtn);

    // Add tab content
    var content = document.createElement('div');
    content.id = 'tab-glaze';
    content.className = 'tab-content';
    content.style.display = 'none';
    content.innerHTML = buildHTML();
    document.querySelector('.tabs').parentNode.insertBefore(content, document.querySelector('.tabs').nextSibling);

    // Hook into tab switching
    tabBtn.addEventListener('click', function () {
      // Deactivate all tabs
      document.querySelectorAll('.tab').forEach(function (t) { t.classList.remove('active'); });
      document.querySelectorAll('.tab-content').forEach(function (c) { c.style.display = 'none'; });
      // Activate this tab
      tabBtn.classList.add('active');
      content.style.display = '';
    });

    // Wire up events
    wireCalculator();
    wireSearch();
  }

  function buildHTML() {
    return [
      '<div style="max-width:800px;margin:0 auto;padding:12px">',

      // --- Custom Glaze Calculator ---
      '<h3 style="margin:0 0 8px">Custom Glaze Calculator</h3>',
      '<p style="font-size:13px;color:#888;margin:0 0 12px">',
      'Select a base color and glaze paint. Adjust thickness to see how the glaze filters the base.',
      '</p>',

      '<div style="display:flex;gap:16px;flex-wrap:wrap;align-items:flex-start;margin-bottom:16px">',

      // Base selector
      '<div style="flex:1;min-width:200px">',
      '<label style="font-size:12px;display:block;margin-bottom:4px">Base (substrate)</label>',
      '<select id="glaze-base-select" style="width:100%;padding:6px;margin-bottom:8px"></select>',
      '<div id="glaze-base-swatch" style="width:100%;height:40px;border-radius:6px;border:1px solid #444"></div>',
      '</div>',

      // Glaze selector
      '<div style="flex:1;min-width:200px">',
      '<label style="font-size:12px;display:block;margin-bottom:4px">Glaze paint</label>',
      '<select id="glaze-paint-select" style="width:100%;padding:6px;margin-bottom:8px"></select>',
      '<div id="glaze-paint-swatch" style="width:100%;height:40px;border-radius:6px;border:1px solid #444"></div>',
      '</div>',

      // Result
      '<div style="flex:1;min-width:200px">',
      '<label style="font-size:12px;display:block;margin-bottom:4px">Result</label>',
      '<div id="glaze-result-hex" style="font-size:13px;margin-bottom:8px">—</div>',
      '<div id="glaze-result-swatch" style="width:100%;height:40px;border-radius:6px;border:1px solid #444"></div>',
      '</div>',

      '</div>', // end flex row

      // Thickness slider
      '<div style="margin-bottom:16px">',
      '<label style="font-size:12px;display:block;margin-bottom:4px">Glaze thickness</label>',
      '<input type="range" id="glaze-thickness-slider" min="0" max="1" step="0.01" value="0.45" style="width:100%">',
      '<div style="display:flex;justify-content:space-between;font-size:11px;color:#888">',
      '<span>Barely visible</span>',
      '<span id="glaze-thickness-label">Standard glaze (0.043)</span>',
      '<span>Near masstone</span>',
      '</div>',
      '</div>',

      // Comparison with wet mix
      '<div id="glaze-comparison" style="margin-bottom:24px;font-size:13px"></div>',

      '<hr style="border:0;border-top:1px solid #333;margin:24px 0">',

      // --- Glaze Towards Color ---
      '<h3 style="margin:0 0 8px">Glaze Towards Color</h3>',
      '<p style="font-size:13px;color:#888;margin:0 0 12px">',
      'Enter a target color. Finds the best base + glaze recipe from your collection.',
      '</p>',

      '<div style="display:flex;gap:12px;align-items:center;margin-bottom:16px;flex-wrap:wrap">',
      '<input type="color" id="glaze-target-picker" value="#804020" style="width:48px;height:36px;border:none;background:none;cursor:pointer">',
      '<input type="text" id="glaze-target-hex" value="#804020" style="padding:6px;width:120px;font-family:monospace" placeholder="#RRGGBB">',
      '<button id="glaze-search-btn" style="padding:8px 16px;cursor:pointer;background:#3b82f6;color:#fff;border:none;border-radius:6px">Search</button>',
      '<span id="glaze-search-status" style="font-size:13px;color:#888"></span>',
      '</div>',

      // Results
      '<div id="glaze-search-results"></div>',

      '</div>' // end container
    ].join('');
  }

  function populateSelects() {
    var paints = getPaints();
    var primers = [
      { name: 'White Primer', hex: '#FFFFFF' },
      { name: 'Grey Primer', hex: '#808080' },
      { name: 'Black Primer', hex: '#000000' }
    ];

    var baseSelect = document.getElementById('glaze-base-select');
    var glazeSelect = document.getElementById('glaze-paint-select');

    if (!baseSelect || !glazeSelect) return;

    // Base: primers + user paints
    baseSelect.innerHTML = '';
    var baseGroup = document.createElement('optgroup');
    baseGroup.label = 'Primers';
    primers.forEach(function (p, i) {
      var opt = document.createElement('option');
      opt.value = p.hex;
      opt.textContent = p.name + ' (' + p.hex + ')';
      baseGroup.appendChild(opt);
    });
    baseSelect.appendChild(baseGroup);

    var paintGroup = document.createElement('optgroup');
    paintGroup.label = 'Paints';
    paints.forEach(function (p) {
      if (p.type === 'Metallic') return;
      var opt = document.createElement('option');
      opt.value = p.hex;
      opt.textContent = p.name + ' (' + p.hex + ')';
      paintGroup.appendChild(opt);
    });
    baseSelect.appendChild(paintGroup);
    baseSelect.value = '#FFFFFF';

    // Glaze: user paints only (no primers — you don't glaze with white)
    glazeSelect.innerHTML = '';
    paints.forEach(function (p) {
      if (p.type === 'Metallic') return;
      var opt = document.createElement('option');
      opt.value = p.hex;
      opt.textContent = p.name + ' (' + p.hex + ')';
      glazeSelect.appendChild(opt);
    });
    glazeSelect.value = paints[0] ? paints[0].hex : '#FF0000';
  }

  function wireCalculator() {
    var baseSelect = document.getElementById('glaze-base-select');
    var glazeSelect = document.getElementById('glaze-paint-select');
    var slider = document.getElementById('glaze-thickness-slider');

    if (!baseSelect || !glazeSelect || !slider) return;

    baseSelect.addEventListener('change', function () {
      glazeState.baseHex = baseSelect.value;
      document.getElementById('glaze-base-swatch').style.background = baseSelect.value;
      updateCalculation();
    });

    glazeSelect.addEventListener('change', function () {
      glazeState.glazeHex = glazeSelect.value;
      document.getElementById('glaze-paint-swatch').style.background = glazeSelect.value;
      updateCalculation();
    });

    slider.addEventListener('input', function () {
      glazeState.sliderValue = parseFloat(slider.value);
      glazeState.thickness = GlazeEngine.sliderToThickness(glazeState.sliderValue);
      var label = document.getElementById('glaze-thickness-label');
      var desc = glazeState.sliderValue < 0.2 ? 'Very thin' :
                 glazeState.sliderValue < 0.4 ? 'Thin' :
                 glazeState.sliderValue < 0.55 ? 'Standard glaze' :
                 glazeState.sliderValue < 0.75 ? 'Thick glaze' : 'Heavy';
      label.textContent = desc + ' (' + glazeState.thickness.toFixed(4) + ')';
      updateCalculation();
    });

    // Initial swatches
    document.getElementById('glaze-base-swatch').style.background = glazeState.baseHex;
    document.getElementById('glaze-paint-swatch').style.background = glazeState.glazeHex;

    // Initial calculation
    setTimeout(updateCalculation, 100);
  }

  function updateCalculation() {
    if (typeof GlazeEngine === 'undefined' || typeof spectral === 'undefined') return;

    var result = GlazeEngine.glaze(glazeState.baseHex, glazeState.glazeHex, glazeState.thickness);
    var rgb = result.sRGB.map(function (v) { return Math.round(v); });
    var hex = '#' + rgb.map(function (v) { return v.toString(16).padStart(2, '0'); }).join('');

    document.getElementById('glaze-result-hex').textContent = hex;
    document.getElementById('glaze-result-swatch').style.background = hex;

    // Comparison with wet mix
    var wetMix = spectral.mix(
      [new spectral.Color(glazeState.baseHex), 0.5],
      [new spectral.Color(glazeState.glazeHex), 0.5]
    );
    var wetRgb = wetMix.sRGB.map(function (v) { return Math.round(v); });
    var wetHex = '#' + wetRgb.map(function (v) { return v.toString(16).padStart(2, '0'); }).join('');

    var resultLab = GlazeEngine.rgbToLab(rgb);
    var wetLab = GlazeEngine.rgbToLab(wetRgb);
    var dE = GlazeEngine.deltaE2000(resultLab, wetLab);

    var compDiv = document.getElementById('glaze-comparison');
    if (compDiv) {
      compDiv.innerHTML =
        '<div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap">' +
        '<div><div style="font-size:11px;color:#888">Glaze result</div>' +
        '<div style="display:flex;align-items:center;gap:6px">' +
        '<div style="width:24px;height:24px;border-radius:4px;border:1px solid #444;background:' + hex + '"></div>' +
        '<span style="font-family:monospace">' + hex + '</span></div></div>' +
        '<div><div style="font-size:11px;color:#888">Wet mix (50/50)</div>' +
        '<div style="display:flex;align-items:center;gap:6px">' +
        '<div style="width:24px;height:24px;border-radius:4px;border:1px solid #444;background:' + wetHex + '"></div>' +
        '<span style="font-family:monospace">' + wetHex + '</span></div></div>' +
        '<div><div style="font-size:11px;color:#888">Difference</div>' +
        '<span style="color:' + dEColor(dE) + '">ΔE ' + dE.toFixed(1) + '</span></div>' +
        '</div>';
    }
  }

  function wireSearch() {
    var picker = document.getElementById('glaze-target-picker');
    var hexInput = document.getElementById('glaze-target-hex');
    var searchBtn = document.getElementById('glaze-search-btn');

    if (!picker || !hexInput || !searchBtn) return;

    picker.addEventListener('input', function () {
      hexInput.value = picker.value;
      glazeState.targetHex = picker.value;
    });

    hexInput.addEventListener('input', function () {
      var val = hexInput.value.trim();
      if (/^#[0-9a-fA-F]{6}$/.test(val)) {
        picker.value = val;
        glazeState.targetHex = val;
      }
    });

    searchBtn.addEventListener('click', runSearch);
    hexInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') runSearch();
    });
  }

  function runSearch() {
    var status = document.getElementById('glaze-search-status');
    var resultsDiv = document.getElementById('glaze-search-results');
    var searchBtn = document.getElementById('glaze-search-btn');

    if (typeof GlazeEngine === 'undefined') {
      if (status) status.textContent = 'Glaze engine not loaded';
      return;
    }

    var targetHex = glazeState.targetHex;
    if (!/^#[0-9a-fA-F]{6}$/.test(targetHex)) {
      if (status) status.textContent = 'Invalid hex color';
      return;
    }

    var paints = getPaints();
    if (paints.length === 0) {
      if (status) status.textContent = 'No paints in collection';
      return;
    }

    glazeState.searching = true;
    if (status) status.textContent = 'Searching...';
    if (searchBtn) searchBtn.disabled = true;

    // Use setTimeout to allow UI to update before computation
    setTimeout(function () {
      try {
        var targetLab = GlazeEngine.hexToLab(targetHex);
        var results = GlazeEngine.findGlaze(paints, targetLab, {
          thickness: glazeState.thickness,
          maxResults: 8,
          huePrune: true
        });

        glazeState.searching = false;
        if (searchBtn) searchBtn.disabled = false;
        if (status) status.textContent = results.length + ' recipes found';

        renderResults(results, targetHex);
      } catch (err) {
        glazeState.searching = false;
        if (searchBtn) searchBtn.disabled = false;
        if (status) status.textContent = 'Error: ' + err.message;
      }
    }, 50);
  }

  function renderResults(results, targetHex) {
    var div = document.getElementById('glaze-search-results');
    if (!div) return;

    if (results.length === 0) {
      div.innerHTML = '<p style="color:#888">No good matches found. Try adjusting your collection or target color.</p>';
      return;
    }

    var html = '<table style="width:100%;border-collapse:collapse;font-size:13px">';
    html += '<thead><tr style="border-bottom:1px solid #333;text-align:left">';
    html += '<th style="padding:6px">Base</th>';
    html += '<th style="padding:6px">Glaze</th>';
    html += '<th style="padding:6px">Result</th>';
    html += '<th style="padding:6px">ΔE</th>';
    html += '<th style="padding:6px">Quality</th>';
    html += '</tr></thead><tbody>';

    results.forEach(function (r) {
      html += '<tr style="border-bottom:1px solid #222">';
      html += '<td style="padding:6px">';
      html += '<div style="display:flex;align-items:center;gap:6px">';
      html += '<div style="width:18px;height:18px;border-radius:3px;border:1px solid #444;background:' + r.base.hex + '"></div>';
      html += '<span>' + r.base.name + '</span>';
      html += '</div></td>';

      html += '<td style="padding:6px">';
      html += '<div style="display:flex;align-items:center;gap:6px">';
      html += '<div style="width:18px;height:18px;border-radius:3px;border:1px solid #444;background:' + r.glaze.hex + '"></div>';
      html += '<span>' + r.glaze.name + '</span>';
      html += '</div></td>';

      html += '<td style="padding:6px">';
      html += '<div style="display:flex;align-items:center;gap:6px">';
      html += '<div style="width:18px;height:18px;border-radius:3px;border:1px solid #444;background:' + r.resultHex + '"></div>';
      html += '<span style="font-family:monospace">' + r.resultHex + '</span>';
      html += '</div></td>';

      html += '<td style="padding:6px;color:' + dEColor(r.dE) + '">' + r.dE.toFixed(1) + '</td>';
      html += '<td style="padding:6px;color:' + dEColor(r.dE) + '">' + dELabel(r.dE) + '</td>';
      html += '</tr>';
    });

    html += '</tbody></table>';

    // Target color reference
    html += '<div style="margin-top:12px;font-size:12px;color:#888">Target: ' +
      '<div style="display:inline-flex;align-items:center;gap:4px">' +
      '<div style="width:14px;height:14px;border-radius:3px;border:1px solid #444;background:' + targetHex + '"></div>' +
      '<span style="font-family:monospace">' + targetHex + '</span></div></div>';

    div.innerHTML = html;
  }

  // --- Initialize on DOM ready ---
  function init() {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () {
        buildGlazeTab();
        populateSelects();
      });
    } else {
      buildGlazeTab();
      // Populate after a tick to ensure ALL_PAINTS is loaded
      setTimeout(populateSelects, 100);
    }
  }

  // Expose for manual refresh if collection changes
  window.GlazeUI = {
    refresh: populateSelects,
    search: runSearch
  };

  init();
})();
