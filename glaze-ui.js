/**
 * glaze-ui.js — UI module for glaze feature
 *
 * Adds a "Glaze" tab to Paint Mixer. Provides:
 * 1. Custom glaze calculator (base + glaze + thickness → result)
 * 2. Glaze towards color (target → ranked recipes)
 *
 * Reads ALL_PAINTS and COLLECTION_NAMES from the global scope.
 * Does NOT modify any existing app code.
 *
 * Dependencies: GlazeEngine (from glaze-engine.js), loaded via <script> tag
 */

(function () {
  'use strict';

  // --- State ---
  var glazeState = {
    baseHex: '#FFFFFF',
    baseName: 'White Primer',
    glazeHex: '#FF0000',
    glazeName: 'Pure Red',
    thickness: 0.043,
    sliderValue: 0.45,
    targetHex: '#804020',
    searching: false
  };

  // --- Helpers ---
  function getPaints() {
    // Return all paints, with owned ones first
    if (typeof ALL_PAINTS === 'undefined') return [];
    var owned = [];
    var unowned = [];
    var collNames = (typeof COLLECTION_NAMES !== 'undefined') ? COLLECTION_NAMES : new Set();
    for (var i = 0; i < ALL_PAINTS.length; i++) {
      var p = ALL_PAINTS[i];
      if (p.type === 'Metallic') continue;
      if (collNames.has(p.name)) {
        owned.push(p);
      } else {
        unowned.push(p);
      }
    }
    return owned.concat(unowned);
  }

  function dELabel(dE) {
    if (dE < 1.0) return 'Excellent';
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

  function setSwatchColor(elId, hex) {
    var el = document.getElementById(elId);
    if (el) el.style.backgroundColor = hex;
  }

  // --- Searchable Paint Picker ---
  // Creates a text input with dropdown autocomplete for paint selection.
  // Supports filtering by name or hex. Includes color swatch preview.

  function createPaintPicker(containerId, label, includePrimers, onSelect) {
    var container = document.getElementById(containerId);
    if (!container) return;

    container.innerHTML = [
      '<label style="font-size:12px;display:block;margin-bottom:4px">' + label + '</label>',
      '<div style="position:relative" id="' + containerId + '-wrapper">',
      '  <div style="display:flex;align-items:center;gap:6px">',
      '    <div id="' + containerId + '-swatch" style="width:28px;height:28px;border-radius:4px;border:1px solid #444;flex-shrink:0;background:#FFFFFF"></div>',
      '    <input type="text" id="' + containerId + '-input" placeholder="Type paint name or hex..." ',
      '      style="flex:1;padding:6px 8px;font-size:13px;background:var(--bg-input,#222);color:var(--text,#eee);border:1px solid #444;border-radius:4px" ',
      '      autocomplete="off">',
      '  </div>',
      '  <div id="' + containerId + '-dropdown" style="display:none;position:absolute;top:100%;left:0;right:0;max-height:240px;overflow-y:auto;background:var(--bg-panel,#1a1a2e);border:1px solid #444;border-radius:0 0 4px 4px;z-index:1000;box-shadow:0 4px 8px rgba(0,0,0,0.4)"></div>',
      '</div>'
    ].join('');

    var input = document.getElementById(containerId + '-input');
    var dropdown = document.getElementById(containerId + '-dropdown');
    var swatch = document.getElementById(containerId + '-swatch');
    var allOptions = [];
    var selectedHex = null;
    var selectedName = null;
    var isFocused = false;
    var highlightIdx = -1;

    function buildOptions() {
      var paints = getPaints();
      allOptions = [];
      var collNames = (typeof COLLECTION_NAMES !== 'undefined') ? COLLECTION_NAMES : new Set();

      if (includePrimers) {
        allOptions.push({ name: 'White Primer', hex: '#FFFFFF', brand: 'Primer', owned: true, group: 'Primers' });
        allOptions.push({ name: 'Grey Primer', hex: '#808080', brand: 'Primer', owned: true, group: 'Primers' });
        allOptions.push({ name: 'Black Primer', hex: '#000000', brand: 'Primer', owned: true, group: 'Primers' });
      }

      // Helper: sort paints by hue (red → yellow → green → cyan → blue → magenta → red)
      function sortByHue(arr) {
        return arr.map(function (p) {
          var rgb = GlazeEngine.hexToRgb(p.hex);
          var hsv = GlazeEngine.rgbToHsv(rgb);
          return { paint: p, hue: hsv[0], sat: hsv[1], val: hsv[2] };
        }).sort(function (a, b) {
          // Sort by hue, then by saturation (desc), then by value (desc)
          if (Math.abs(a.hue - b.hue) > 10) return a.hue - b.hue;
          if (Math.abs(a.sat - b.sat) > 0.1) return b.sat - a.sat;
          return b.val - a.val;
        }).map(function (x) { return x.paint; });
      }

      // Owned paints first, sorted by hue
      var owned = [];
      var unowned = [];
      paints.forEach(function (p) {
        if (p.type === 'Metallic') return;
        if (collNames.has(p.name)) {
          owned.push(p);
        } else {
          unowned.push(p);
        }
      });

      sortByHue(owned).forEach(function (p) {
        allOptions.push({ name: p.name, hex: p.hex, brand: p.brand || '', owned: true, group: 'Owned' });
      });

      // Then unowned, sorted by hue
      sortByHue(unowned).forEach(function (p) {
        allOptions.push({ name: p.name, hex: p.hex, brand: p.brand || '', owned: false, group: 'Not owned' });
      });
    }

    function filterOptions(query) {
      query = query.toLowerCase().trim();
      if (!query) return allOptions.slice(0, 50);
      return allOptions.filter(function (p) {
        return p.name.toLowerCase().indexOf(query) !== -1 ||
               p.hex.toLowerCase().indexOf(query) !== -1;
      }).slice(0, 50);
    }

    function renderDropdown(items) {
      if (items.length === 0) {
        dropdown.innerHTML = '<div style="padding:8px;color:#888;font-size:13px">No matches found</div>';
        dropdown.style.display = 'block';
        return;
      }

      var html = '';
      var lastGroup = null;
      for (var i = 0; i < items.length; i++) {
        var p = items[i];
        if (p.group !== lastGroup) {
          var count = 0;
          for (var j = 0; j < items.length; j++) { if (items[j].group === p.group) count++; }
          html += '<div style="padding:4px 10px;font-size:11px;color:#666;text-transform:uppercase;letter-spacing:0.5px;border-top:1px solid #333;background:rgba(255,255,255,0.02)">' + p.group + ' (' + count + ')</div>';
          lastGroup = p.group;
        }
        var cls = i === highlightIdx ? ' style="background:rgba(59,130,246,0.3);padding:6px 10px;cursor:pointer;display:flex;align-items:center;gap:8px;font-size:13px"' :
                                        ' style="padding:6px 10px;cursor:pointer;display:flex;align-items:center;gap:8px;font-size:13px"';
        var ownedMark = p.owned ? '<span style="color:#22c55e;font-size:10px">✓</span>' : '<span style="color:#555;font-size:10px">○</span>';
        html += '<div' + cls + ' data-hex="' + p.hex + '" data-name="' + p.name + '" data-idx="' + i + '">' +
               '<div style="width:16px;height:16px;border-radius:3px;border:1px solid #555;background-color:' + p.hex + ';flex-shrink:0"></div>' +
               '<span>' + p.name + '</span>' +
               ownedMark +
               '<span style="color:#666;font-family:monospace;font-size:11px;margin-left:auto">' + p.hex + '</span>' +
               '</div>';
      }

      dropdown.innerHTML = html;
      dropdown.style.display = 'block';

      // Wire click events
      dropdown.querySelectorAll('[data-hex]').forEach(function (el) {
        el.addEventListener('mousedown', function (e) {
          e.preventDefault();
          selectOption(el.getAttribute('data-hex'), el.getAttribute('data-name'));
        });
      });
    }

    function selectOption(hex, name) {
      selectedHex = hex;
      selectedName = name;
      input.value = name + ' (' + hex + ')';
      swatch.style.backgroundColor = hex;
      dropdown.style.display = 'none';
      highlightIdx = -1;
      if (onSelect) onSelect(hex, name);
    }

    input.addEventListener('focus', function () {
      isFocused = true;
      // Select all text so user can immediately type to replace
      input.select();
      buildOptions();
      // Show top options (empty query shows all, sorted by hue)
      renderDropdown(filterOptions(''));
    });

    input.addEventListener('blur', function () {
      // Delay to allow mousedown on dropdown items
      setTimeout(function () {
        isFocused = false;
        dropdown.style.display = 'none';
        // If nothing selected, restore previous selection
        if (selectedHex && input.value !== selectedName + ' (' + selectedHex + ')') {
          // Check if the typed text matches a hex
          var typed = input.value.trim();
          if (/^#[0-9a-fA-F]{6}$/.test(typed)) {
            // Allow custom hex entry
            selectedHex = typed;
            selectedName = 'Custom ' + typed;
            swatch.style.backgroundColor = typed;
            if (onSelect) onSelect(typed, selectedName);
          } else {
            // Restore previous
            input.value = selectedName + ' (' + selectedHex + ')';
            swatch.style.backgroundColor = selectedHex;
          }
        }
      }, 150);
    });

    input.addEventListener('input', function () {
      if (!isFocused) return;
      var val = input.value.trim();
      // Check if user typed a raw hex
      if (/^#[0-9a-fA-F]{6}$/.test(val)) {
        selectOption(val, 'Custom ' + val);
        return;
      }
      highlightIdx = -1;
      // When user clears the field, show all options
      if (!val) {
        renderDropdown(filterOptions(''));
      } else {
        renderDropdown(filterOptions(val));
      }
    });

    input.addEventListener('keydown', function (e) {
      if (dropdown.style.display === 'none') return;
      var items = filterOptions(input.value);

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        highlightIdx = Math.min(highlightIdx + 1, items.length - 1);
        renderDropdown(items);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        highlightIdx = Math.max(highlightIdx - 1, 0);
        renderDropdown(items);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (highlightIdx >= 0 && highlightIdx < items.length) {
          var p = items[highlightIdx];
          selectOption(p.hex, p.name);
        } else if (items.length > 0) {
          selectOption(items[0].hex, items[0].name);
        }
      } else if (e.key === 'Escape') {
        dropdown.style.display = 'none';
        if (selectedHex) input.value = selectedName + ' (' + selectedHex + ')';
      }
    });

    // Initialize with default selection
    buildOptions();
    var defaultPaint = includePrimers ? allOptions[0] : (allOptions.length > 0 ? allOptions[0] : null);
    if (defaultPaint) {
      selectOption(defaultPaint.hex, defaultPaint.name);
    }

    return {
      getHex: function () { return selectedHex; },
      getName: function () { return selectedName; },
      setSelection: function (hex, name) {
        buildOptions();
        selectOption(hex, name || hex);
      },
      refresh: function () {
        buildOptions();
        if (selectedHex) {
          swatch.style.backgroundColor = selectedHex;
        }
      }
    };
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
    tabContainer.parentNode.insertBefore(content, tabContainer.nextSibling);

    // Hook into tab switching
    tabBtn.addEventListener('click', function () {
      document.querySelectorAll('.tab').forEach(function (t) { t.classList.remove('active'); });
      document.querySelectorAll('.tab-content').forEach(function (c) { c.style.display = 'none'; });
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

      // Base picker
      '<div style="flex:1;min-width:240px">',
      '<div id="glaze-base-picker"></div>',
      '</div>',

      // Glaze picker
      '<div style="flex:1;min-width:240px">',
      '<div id="glaze-glaze-picker"></div>',
      '</div>',

      // Result
      '<div style="flex:1;min-width:200px">',
      '<label style="font-size:12px;display:block;margin-bottom:4px">Result</label>',
      '<div id="glaze-result-hex" style="font-size:13px;margin-bottom:8px;font-family:monospace">—</div>',
      '<div id="glaze-result-swatch" style="width:100%;height:40px;border-radius:6px;border:1px solid #444;background-color:#000"></div>',
      '</div>',

      '</div>', // end flex row

      // Invert + thickness
      '<div style="display:flex;gap:12px;align-items:center;margin-bottom:16px;flex-wrap:wrap">',
      '<button id="glaze-invert-btn" style="padding:6px 12px;cursor:pointer;background:#444;color:#eee;border:1px solid #666;border-radius:4px;font-size:13px">⇄ Invert base & glaze</button>',
      '<div style="flex:1;min-width:200px">',
      '<label style="font-size:12px;display:block;margin-bottom:4px">Glaze thickness</label>',
      '<input type="range" id="glaze-thickness-slider" min="0" max="1" step="0.01" value="0.45" style="width:100%">',
      '<div style="display:flex;justify-content:space-between;font-size:11px;color:#888">',
      '<span>Barely visible</span>',
      '<span id="glaze-thickness-label">Standard glaze (0.043)</span>',
      '<span>Near masstone</span>',
      '</div>',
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

  var basePicker = null;
  var glazePicker = null;

  function wireCalculator() {
    // Create searchable pickers
    basePicker = createPaintPicker('glaze-base-picker', 'Base (substrate)', true, function (hex, name) {
      glazeState.baseHex = hex;
      glazeState.baseName = name;
      updateCalculation();
    });

    glazePicker = createPaintPicker('glaze-glaze-picker', 'Glaze paint', false, function (hex, name) {
      glazeState.glazeHex = hex;
      glazeState.glazeName = name;
      updateCalculation();
    });

    var slider = document.getElementById('glaze-thickness-slider');
    var invertBtn = document.getElementById('glaze-invert-btn');
    if (slider) {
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
    }

    if (invertBtn) {
      invertBtn.addEventListener('click', function () {
        // Swap base and glaze
        var tmpHex = glazeState.baseHex;
        var tmpName = glazeState.baseName;
        glazeState.baseHex = glazeState.glazeHex;
        glazeState.baseName = glazeState.glazeName;
        glazeState.glazeHex = tmpHex;
        glazeState.glazeName = tmpName;
        // Update pickers
        if (basePicker) basePicker.setSelection(glazeState.baseHex, glazeState.baseName);
        if (glazePicker) glazePicker.setSelection(glazeState.glazeHex, glazeState.glazeName);
        updateCalculation();
      });
    }

    // Initial calculation after pickers initialize
    setTimeout(updateCalculation, 200);
  }

  function updateCalculation() {
    if (typeof GlazeEngine === 'undefined' || typeof spectral === 'undefined') return;
    if (!glazeState.baseHex || !glazeState.glazeHex) return;

    try {
      var result = GlazeEngine.glaze(glazeState.baseHex, glazeState.glazeHex, glazeState.thickness);
      var rgb = result.sRGB.map(function (v) { return Math.round(v); });
      var hex = '#' + rgb.map(function (v) { return v.toString(16).padStart(2, '0'); }).join('');

      // Use textContent for text, backgroundColor for swatches
      var hexEl = document.getElementById('glaze-result-hex');
      if (hexEl) hexEl.textContent = hex;
      setSwatchColor('glaze-result-swatch', hex);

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
          '<div style="width:24px;height:24px;border-radius:4px;border:1px solid #444;background-color:' + hex + '"></div>' +
          '<span style="font-family:monospace">' + hex + '</span></div></div>' +
          '<div><div style="font-size:11px;color:#888">Wet mix (50/50)</div>' +
          '<div style="display:flex;align-items:center;gap:6px">' +
          '<div style="width:24px;height:24px;border-radius:4px;border:1px solid #444;background-color:' + wetHex + '"></div>' +
          '<span style="font-family:monospace">' + wetHex + '</span></div></div>' +
          '<div><div style="font-size:11px;color:#888">Difference</div>' +
          '<span style="color:' + dEColor(dE) + '">ΔE ' + dE.toFixed(1) + '</span></div>' +
          '</div>';
      }
    } catch (err) {
      // Silently fail on initialization race conditions
      if (typeof console !== 'undefined') console.warn('Glaze calc error:', err.message);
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
      html += '<div style="width:18px;height:18px;border-radius:3px;border:1px solid #444;background-color:' + r.base.hex + '"></div>';
      html += '<span>' + r.base.name + '</span>';
      html += '</div></td>';

      html += '<td style="padding:6px">';
      html += '<div style="display:flex;align-items:center;gap:6px">';
      html += '<div style="width:18px;height:18px;border-radius:3px;border:1px solid #444;background-color:' + r.glaze.hex + '"></div>';
      html += '<span>' + r.glaze.name + '</span>';
      html += '</div></td>';

      html += '<td style="padding:6px">';
      html += '<div style="display:flex;align-items:center;gap:6px">';
      html += '<div style="width:18px;height:18px;border-radius:3px;border:1px solid #444;background-color:' + r.resultHex + '"></div>';
      html += '<span style="font-family:monospace">' + r.resultHex + '</span>';
      html += '</div></td>';

      html += '<td style="padding:6px;color:' + dEColor(r.dE) + '">' + r.dE.toFixed(1) + '</td>';
      html += '<td style="padding:6px;color:' + dEColor(r.dE) + '">' + dELabel(r.dE) + '</td>';
      html += '</tr>';
    });

    html += '</tbody></table>';

    html += '<div style="margin-top:12px;font-size:12px;color:#888">Target: ' +
      '<div style="display:inline-flex;align-items:center;gap:4px">' +
      '<div style="width:14px;height:14px;border-radius:3px;border:1px solid #444;background-color:' + targetHex + '"></div>' +
      '<span style="font-family:monospace">' + targetHex + '</span></div></div>';

    div.innerHTML = html;
  }

  // --- Initialize on DOM ready ---
  function init() {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () {
        buildGlazeTab();
      });
    } else {
      buildGlazeTab();
    }
  }

  window.GlazeUI = {
    refresh: function () {
      if (basePicker) basePicker.refresh();
      if (glazePicker) glazePicker.refresh();
    },
    search: runSearch
  };

  init();
})();
