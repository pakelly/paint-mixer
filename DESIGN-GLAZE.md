# Paint Mixer — Glaze Feature Design Document

**Created:** 2026-12-12
**Status:** Proposed (awaiting approval)
**Supersedes:** None (new feature)

## Overview

Add a glazing mode to Paint Mixer that uses the Kubelka-Munk finite-thickness film formula to predict how a transparent layer of paint appears over a base color. This enables "glaze towards color" (target → recipe search) and a custom glaze calculator.

**Key architectural decision:** Glaze logic lives in standalone modules (`glaze-engine.js` + `glaze-worker.js`) that are loaded independently. The existing wet-mixing code in `paint-mixer.html` is not modified. The glaze UI is a separate tab/section that calls into the glaze engine.

## Formula

From the research spike (`docs/glaze-research-spike.md`), the K-M layering formula for a film of finite thickness over a substrate:

```
For each wavelength band i (38 bands, 380-780nm):
  a = 1 + max(1e-9, KS_film[i])       // K/S ratio of glaze paint
  b = sqrt(a² - 1)
  coth = 1 / tanh(min(50, b * thickness))   // clamped coth
  R_result[i] = clamp((1 - R_sub[i] * (a - b * coth)) / (a - R_sub[i] + b * coth), 1e-6, 1)
```

Where:
- `R_sub` = 38-band reflectance of the substrate (base color)
- `KS_film` = 38-band K/S ratio of the glaze paint
- `thickness` = scalar film thickness (dimensionless K-M units)

**Thickness mapping** (from artisttools.org, validated):
```javascript
function sliderToThickness(slider) {
  return 0.005 * Math.pow(120, Math.max(0, Math.min(1, slider)));
}
// Default glaze: slider 0.45 → thickness 0.043
```

**Limits:**
- thickness → 0: result = substrate (glaze invisible)
- thickness → ∞: result = glaze masstone (substrate hidden)

## Architecture — Standalone Modules

### File structure
```
paint-mixer/
├── paint-mixer.html          (existing — NOT modified for glaze)
├── glaze-engine.js           (NEW — core K-M layering math, shared)
├── glaze-worker.js           (NEW — Web Worker for search computation)
├── glaze-ui.js               (NEW — UI rendering, tab management, event handling)
├── test/
│   ├── mix.test.mjs          (existing — wet mixing tests)
│   └── glaze.test.mjs        (NEW — glaze layering tests)
├── docs/
│   └── glaze-research-spike.md  (existing — research findings)
└── scripts/
    ├── glaze-spike.mjs       (existing — proof of concept)
    └── deploy.sh             (existing — needs glaze file deployment added)
```

### Module responsibilities

#### `glaze-engine.js` (~80 lines)
Pure math module. No DOM, no Spectral.js dependency at load time.

```javascript
// Public API:
const GlazeEngine = {
  // Core layering formula
  kmLayer(R_sub, KS_film, thickness) → number[38]

  // Convenience: layer glaze paint over base paint
  // Uses spectral.js Color objects (passed in or created from hex)
  glaze(baseColor, glazeColor, thickness) → Color

  // Multi-layer stacking (apply layers sequentially)
  glazeStack(baseColor, layers) → Color
  // layers = [{color, thickness}, ...]

  // Search: find best (base, glaze) pair for target
  // Returns ranked results
  findGlaze(paints, targetLab, options) → SearchResult[]
  // options = { thickness, maxResults, huePrune }

  // Slider → thickness mapping
  sliderToThickness(slider) → number

  // CIEDE2000 ΔE (shared with main app, duplicated for isolation)
  deltaE2000(lab1, lab2) → number
};
```

**Spectral.js dependency:** The engine needs `spectral.Color` for constructing colors from hex/reflectance. It accesses the global `spectral` object (loaded via CDN in the HTML). For Node tests, it uses `createRequire` to load spectral.js from `test/spectral.js`.

**Isolation guarantee:** `glaze-engine.js` does NOT import or reference any function from `paint-mixer.html`'s inline code. It only depends on `spectral.js`. The main app's `simulateMix`, `findMix`, `rgbToLab`, etc. are never called.

#### `glaze-worker.js` (~60 lines)
Web Worker for "glaze towards color" search. Loads `glaze-engine.js` via `importScripts`. Receives paint list + target, returns ranked results. Prevents UI freeze during O(n²) search.

#### `glaze-ui.js` (~200 lines)
UI module injected into the page. Renders:
- Glaze tab/section in the existing tab container
- Custom glaze calculator (base picker, glaze picker, thickness slider, result swatch)
- "Glaze towards color" search (target color input, search button, ranked results list)
- Recipe display (base paint + glaze paint + thickness → result hex + ΔE)

**Integration with main app:** Minimal. The glaze UI reads `ALL_PAINTS` and `userCollection` from the global scope (same data the main app uses) but does not modify them. It adds a new tab to the existing tab container via DOM manipulation on load.

### Data flow

```
User picks target color
  → glaze-ui.js sends {paints, targetHex, thickness} to glaze-worker.js
    → worker loads glaze-engine.js + spectral.js via importScripts
    → for each (base, glaze) pair:
        → GlazeEngine.glaze(baseColor, glazeColor, thickness)
        → convert result to Lab
        → GlazeEngine.deltaE2000(resultLab, targetLab)
    → sort by ΔE, return top N
  → glaze-ui.js renders ranked recipe list
```

### What does NOT change
- `paint-mixer.html` inline code: zero modifications to wet-mixing functions
- `test/mix.test.mjs`: existing wet-mixing tests untouched
- `ALL_PAINTS`, `SEED_COLLECTION`, `userCollection`: read-only access from glaze UI
- Coverage wheel, mix finder, analysis tab: no changes
- Spectral.js CDN load: shared (glaze engine uses same global `spectral` object)

## Features

### Feature 1: Custom Glaze Calculator
**UI:** Two paint selectors (base + glaze), thickness slider (0-1, default 0.45), result swatch.

**Behavior:** User selects base and glaze from their collection (or standard primers: white/grey/black). Slider adjusts thickness in real-time. Result swatch updates live. Shows result hex, ΔE between result and each input, and a comparison with the wet-mix of the same two paints (to illustrate the difference).

**Purpose:** Validates the math against real swatches. Educational — shows how glazing differs from wet mixing.

### Feature 2: Glaze Towards Color
**UI:** Target color input (hex picker or text), search button, ranked results list.

**Behavior:** User enters target color. App searches all (base, glaze) pairs from the user's collection at standard thickness (0.043). Returns top 5 results ranked by ΔE. Each result shows: base paint name, glaze paint name, predicted result hex, ΔE to target.

**Search space:** O(n²) where n = collection size. For 12 paints: 144 pairs. For full 253-paint line: ~64k pairs. Both instant.

**Hue pruning:** Before K-M computation, skip pairs where both base and glaze are >90° hue from target. Cuts search space ~50-70%.

**Base options:** Collection paints + standard primers (Matt White #FFFFFF, Matt Black #000000, neutral grey #808080). Primers are the most common real-world base.

## Test Plan

### `test/glaze.test.mjs` — Contract tests

1. **Identity:** Glazing a paint over itself at high thickness → approaches the paint's own color
2. **Transparency limit:** Glazing at thickness → 0 → result = substrate color
3. **White base brightens:** Red glaze over white → brighter/more saturated than red wet-mixed with white
4. **Black base darkens:** Red glaze over black → dark, low-chroma result
5. **Multi-layer stacking:** Yellow over Red over White → warm orange (not achievable by wet mixing)
6. **Glaze ≠ wet mix:** Same pair produces different results via glazing vs wet mixing
7. **Thickness monotonicity:** Increasing thickness monotonically shifts result from substrate toward glaze masstone
8. **Search finds exact match:** When target = a known glaze result, search returns that pair with ΔE ≈ 0

### Test setup
- Uses `createRequire` to load spectral.js from `test/spectral.js`
- Imports `glaze-engine.js` (CommonJS-compatible export for Node)
- Same pattern as existing `test/mix.test.mjs`

## Build Order

1. **`glaze-engine.js`** — core math module + CIEDE2000
2. **`test/glaze.test.mjs`** — contract tests, verify all 8 pass
3. **`glaze-worker.js`** — worker wrapper for search
4. **`glaze-ui.js`** — UI rendering + tab integration
5. **Integration into `paint-mixer.html`** — add `<script>` tags for the three new files, add glaze tab to tab container
6. **Deploy to test** — push to `main`, deploy `gh-pages`, verify live
7. **Patrick validation** — real paint swatch test (same as we did for wet mixing)

## Version Plan

- `APP_VERSION = 'v3.0'` — major version bump (new feature category)
- `DEPLOY_TIME` — stamped by deploy script

## Known Limitations

1. **Estimated spectral curves:** Spectral.js generates 38-band reflectance from sRGB via 7-primary decomposition. Real pigments have different curves. Same limitation as wet mixing.
2. **Single-constant K-M model:** S (scattering) assumed constant for all paints. No per-pigment opacity distinction. Same limitation as wet mixing.
3. **Fixed thickness for search:** "Glaze towards color" uses standard thickness 0.043. Can't search across opacity levels in v1. Custom calculator has a slider.
4. **No multi-layer search:** Search only considers single glaze layer over base. Multi-layer recipes are manual (custom calculator only).
5. **Black substrate edge case:** K/S for black is near-infinite. Formula clamps to 1e-9 minimum, results are dark (physically correct).
6. **Module loading in Worker:** `importScripts` for spectral.js CDN + glaze-engine.js. If CDN fails, worker fails gracefully with error message.

## Open Questions

- **Tab placement:** New "Glaze" tab alongside Mix/Analysis, or sub-mode within Mix tab? (Recommend: separate tab — different mental model)
- **Primer defaults:** Should we hardcode white/grey/black primers, or let users add custom primers? (Recommend: hardcode 3 standard primers for v1)
- **Result export:** Should glaze recipes be saveable/sharable? (Recommend: defer to v2)
