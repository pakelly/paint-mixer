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

  // --- Modal Paint Picker ---
  // Click a button to open a full-screen modal with searchable grid of all paints.
  // Supports filtering by name or hex, hue-sorted, owned first.
  // Supports custom hex entry.

  function createPaintPicker(containerId, label, includePrimers, onSelect) {
    var container = document.getElementById(containerId);
    if (!container) return;

    // Unique IDs for this picker instance
    var uid = containerId;
    var modalId = uid + '-modal';
    var searchId = uid + '-search';
    var gridId = uid + '-grid';

    container.innerHTML = [
      '<label style="font-size:12px;display:block;margin-bottom:4px">' + label + '</label>',
      '<button id="' + uid + '-btn" type="button" style="display:flex;align-items:center;gap:8px;width:100%;padding:8px;background:var(--bg-input,#222);color:var(--text,#eee);border:1px solid #444;border-radius:4px;cursor:pointer;text-align:left">',
      '  <div id="' + uid + '-swatch" style="width:24px;height:24px;border-radius:4px;border:1px solid #555;flex-shrink:0;background-color:#FFFFFF"></div>',
      '  <span id="' + uid + '-label" style="flex:1;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">Click to select...</span>',
      '  <span style="color:#888;font-size:12px">▾</span>',
      '</button>'
    ].join('');

    var btn = document.getElementById(uid + '-btn');
    var swatch = document.getElementById(uid + '-swatch');
    var labelEl = document.getElementById(uid + '-label');
    var allOptions = [];
    var selectedHex = null;
    var selectedName = null;

    function buildOptions() {
      var paints = getPaints();
      allOptions = [];
      var collNames = (typeof COLLECTION_NAMES !== 'undefined') ? COLLECTION_NAMES : new Set();

      if (includePrimers) {
        allOptions.push({ name: 'White Primer', hex: '#FFFFFF', brand: 'Primer', owned: true, group: 'Primers' });
        allOptions.push({ name: 'Grey Primer', hex: '#808080', brand: 'Primer', owned: true, group: 'Primers' });
        allOptions.push({ name: 'Black Primer', hex: '#000000', brand: 'Primer', owned: true, group: 'Primers' });
      }

      function sortByHue(arr) {
        return arr.map(function (p) {
          var rgb = GlazeEngine.hexToRgb(p.hex);
          var hsv = GlazeEngine.rgbToHsv(rgb);
          return { paint: p, hue: hsv[0], sat: hsv[1], val: hsv[2] };
        }).sort(function (a, b) {
          if (Math.abs(a.hue - b.hue) > 10) return a.hue - b.hue;
          if (Math.abs(a.sat - b.sat) > 0.1) return b.sat - a.sat;
          return b.val - a.val;
        }).map(function (x) { return x.paint; });
      }

      var owned = [];
      var unowned = [];
      paints.forEach(function (p) {
        if (p.type === 'Metallic') return;
        if (collNames.has(p.name)) owned.push(p);
        else unowned.push(p);
      });

      sortByHue(owned).forEach(function (p) {
        allOptions.push({ name: p.name, hex: p.hex, brand: p.brand || '', owned: true, group: 'Owned' });
      });
      sortByHue(unowned).forEach(function (p) {
        allOptions.push({ name: p.name, hex: p.hex, brand: p.brand || '', owned: false, group: 'Not owned' });
      });
    }

    function filterOptions(query) {
      query = query.toLowerCase().trim();
      if (!query) return allOptions;
      return allOptions.filter(function (p) {
        return p.name.toLowerCase().indexOf(query) !== -1 ||
               p.hex.toLowerCase().indexOf(query) !== -1;
      });
    }

    function renderGrid(items) {
      var grid = document.getElementById(gridId);
      if (!grid) return;

      if (items.length === 0) {
        grid.innerHTML = '<div style="padding:20px;color:#888;font-size:14px;text-align:center">No matches found</div>';
        return;
      }

      var html = '';
      var lastGroup = null;
      for (var i = 0; i < items.length; i++) {
        var p = items[i];
        if (p.group !== lastGroup) {
          var count = 0;
          for (var j = 0; j < items.length; j++) { if (items[j].group === p.group) count++; }
          html += '<div style="padding:6px 4px 4px;font-size:11px;color:#888;text-transform:uppercase;letter-spacing:0.5px;grid-column:1/-1">' + p.group + ' (' + count + ')</div>';
          lastGroup = p.group;
        }
        var ownedMark = p.owned ? '<span style="color:#22c55e;font-size:9px;position:absolute;top:2px;right:2px">✓</span>' : '';
        html += '<div class="glaze-paint-cell" data-hex="' + p.hex + '" data-name="' + p.name + '" ' +
                'style="position:relative;padding:8px 4px;cursor:pointer;border-radius:4px;display:flex;flex-direction:column;align-items:center;gap:4px;transition:background 0.15s" ' +
                'onmouseover="this.style.background=\'rgba(59,130,246,0.2)\'" onmouseout="this.style.background=\'transparent\'">' +
                '<div style="width:32px;height:32px;border-radius:4px;border:1px solid #555;background-color:' + p.hex + '"></div>' +
                '<span style="font-size:10px;color:#ccc;text-align:center;line-height:1.2;max-width:70px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + p.name + '</span>' +
                ownedMark +
                '</div>';
      }

      grid.innerHTML = html;

      // Wire click events
      grid.querySelectorAll('[data-hex]').forEach(function (el) {
        el.addEventListener('click', function () {
          selectOption(el.getAttribute('data-hex'), el.getAttribute('data-name'));
          closeModal();
        });
      });
    }

    function selectOption(hex, name) {
      selectedHex = hex;
      selectedName = name;
      labelEl.textContent = name + ' (' + hex + ')';
      swatch.style.backgroundColor = hex;
      if (onSelect) onSelect(hex, name);
    }

    function openModal() {
      // Remove existing modal if any
      closeModal();

      buildOptions();

      var modal = document.createElement('div');
      modal.id = modalId;
      modal.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.7);z-index:10000;display:flex;align-items:center;justify-content:center;padding:20px;box-sizing:border-box';

      modal.innerHTML = [
        '<div style="background:var(--bg-panel,#1a1a2e);border:1px solid #444;border-radius:8px;width:100%;max-width:700px;max-height:85vh;display:flex;flex-direction:column;overflow:hidden">',
        '  <div style="padding:12px 16px;border-bottom:1px solid #333;display:flex;align-items:center;gap:8px">',
        '    <input type="text" id="' + searchId + '" placeholder="Search by name or hex..." ',
        '      style="flex:1;padding:8px 12px;font-size:14px;background:var(--bg-input,#222);color:var(--text,#eee);border:1px solid #444;border-radius:4px" ',
        '      autocomplete="off">',
        '    <button id="' + uid + '-close" style="padding:8px 12px;cursor:pointer;background:#444;color:#eee;border:none;border-radius:4px">✕</button>',
        '  </div>',
        '  <div id="' + gridId + '" style="flex:1;overflow-y:auto;padding:8px;display:grid;grid-template-columns:repeat(auto-fill,minmax(80px,1fr));gap:4px;align-content:start"></div>',
        '  <div style="padding:8px 16px;border-top:1px solid #333;font-size:11px;color:#666">',
        '    Type a hex like <span style="font-family:monospace">#FF0000</span> for custom color · Click any swatch to select · Esc to close',
        '  </div>',
        '</div>'
      ].join('');

      document.body.appendChild(modal);

      var searchInput = document.getElementById(searchId);
      var closeBtn = document.getElementById(uid + '-close');
      var grid = document.getElementById(gridId);

      // Initial render — show all
      renderGrid(filterOptions(''));

      // Don't auto-focus on mobile — let user tap search when ready
      // On desktop, focus is convenient but not required
      if (!('ontouchstart' in window)) {
        setTimeout(function () { searchInput.focus(); }, 50);
      }

      // Search filtering
      searchInput.addEventListener('input', function () {
        var val = searchInput.value.trim();
        if (/^#[0-9a-fA-F]{6}$/.test(val)) {
          // Custom hex — show it as the only result
          renderGrid([{ name: 'Custom ' + val, hex: val, brand: '', owned: false, group: 'Custom' }]);
        } else {
          renderGrid(filterOptions(val));
        }
      });

      searchInput.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
          closeModal();
        } else if (e.key === 'Enter') {
          // Select first result
          var first = grid.querySelector('[data-hex]');
          if (first) {
            selectOption(first.getAttribute('data-hex'), first.getAttribute('data-name'));
            closeModal();
          } else {
            // Try custom hex
            var val = searchInput.value.trim();
            if (/^#[0-9a-fA-F]{6}$/.test(val)) {
              selectOption(val, 'Custom ' + val);
              closeModal();
            }
          }
        }
      });

      closeBtn.addEventListener('click', closeModal);

      // Click outside modal to close
      modal.addEventListener('click', function (e) {
        if (e.target === modal) closeModal();
      });

      // Esc to close (global listener while modal is open)
      function escHandler(e) {
        if (e.key === 'Escape') {
          closeModal();
          document.removeEventListener('keydown', escHandler);
        }
      }
      document.addEventListener('keydown', escHandler);
    }

    function closeModal() {
      var modal = document.getElementById(modalId);
      if (modal) modal.remove();
    }

    btn.addEventListener('click', openModal);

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
      '<input type="range" id="glaze-thickness-slider" min="0" max="1" step="0.01" value="0.45" tabindex="-1" style="width:100%">',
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
      slider.addEventListener('input', function (e) {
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
      // Prevent mobile focus jump: blur slider after interaction
      slider.addEventListener('change', function () { slider.blur(); });
      slider.addEventListener('touchend', function (e) { setTimeout(function () { slider.blur(); }, 0); });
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
      var rgb = result.sRGB.map(function (v) { return Math.max(0, Math.min(255, Math.round(v))); });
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
      var wetRgb = wetMix.sRGB.map(function (v) { return Math.max(0, Math.min(255, Math.round(v))); });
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

    // Search only owned paints + primers (not the full catalog)
    var collNames = (typeof COLLECTION_NAMES !== 'undefined') ? COLLECTION_NAMES : new Set();
    var paints = getPaints().filter(function (p) { return collNames.has(p.name); });
    if (paints.length === 0) {
      if (status) status.textContent = 'No owned paints — add some in the My Paints tab';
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
