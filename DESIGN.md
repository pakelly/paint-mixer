# Paint Mixer — Design Document

**Created:** 2026-12-11
**Status:** Active

## Overview

A single-page web app for miniature painters. Given a target color (hex) and a pool of owned paints, finds the best mix of 1-3 paints to approximate the target. Evaluates with CIEDE2000 ΔE. Deployed to GitHub Pages.

**Repo:** `pakelly/paint-mixer`
**URL:** https://pakelly.github.io/paint-mixer/
**Tech:** Single HTML file, no backend, no build step.

## Architecture

- `paint-mixer.html` — entire app (HTML + CSS + JS inline)
  - `simulateMix(paints, ratios)` — core mixing function. Given paint objects and weight ratios, returns Lab color of predicted mix.
  - `findMix(paints, targetLab, maxPaints, grid)` — exhaustive search. Tries all combinations of 1-3 paints at grid resolution, returns best ΔE.
  - `findMixHue(paintSet, targetLab, targetHue)` — 2-paint hue search used by coverage wheel and analysis.
  - `mix2rgbLin(a, b, r)` — pairwise mix helper used in `findMixHue`.
  - Analysis worker (inline string) — runs gamut coverage, gap detection, practical gaps. Has its own copy of `simulateMix` and `mix2rgbLin`.
  - Coverage wheel — renders reachability as colored pips on an HSL wheel.

### Call sites for mixing functions (27 total)

**Main code:**
- `findMix` calls `simulateMix` for 1-paint (line 776), 2-paint (688), 3-paint (727) evaluations
- Custom mix slider calls `simulateMix` directly (line 2409)
- Analysis calls `findMix` for gap detection (lines 1622, 1651, 1667, 1697)

**Analysis worker (inline string, lines 1303-1304):**
- Has its own copy of `simulateMix` (line 1303) and `mix2rgbLin` (line 1304)
- Worker's `findMix` calls `simulateMix` (lines 1333, 1350, 1387)
- Worker's `findMixHue` calls `mix2rgbLin` (lines 1406-1407)
- Worker calls `findMixHue` for coverage (lines 1440, 1456, 1604)

**Critical:** There are TWO copies of `simulateMix` and `mix2rgbLin` — one in main code, one in the analysis worker string. Any change must update both.

## Decision #1: Color Mixing Model

**Date:** 2026-12-11
**Status:** Proposed (awaiting approval)

### Problem

The current mixing model uses **weighted geometric mean in linear RGB** — log-sum-exp of linearized RGB channels. This is fundamentally broken for low-saturation colors:

- `geometric_mean(0, x) = 0`, so any paint with a near-zero channel (e.g., Matt Black rgb(0,0,0)) crushes the mix toward black
- 50/50 Matt Black + Matt White produces rgb(3,3,3) instead of correct ~rgb(188,188,188)
- Coverage wheel shows dead zone at center — all grays, browns, muted tones unreachable
- User reported this as "basically all super low saturation colors are impossible to reach"

### Use Case Context

- Users are **physically mixing acrylic paints** on a wet palette for miniature painting
- Target colors are typically **mid-high saturation** (poppy figurines) with **large value deltas** (high contrast highlights/shadows)
- The tool must predict what happens when real paints are mixed, not just produce a plausible-looking hex value
- Paint data is hex values eyedropped from marketing swatches — no spectral reflectance data available

### Options Analyzed

#### A. Geometric Mean in Linear RGB (current)
- Weighted log-sum-exp of linearized RGB channels
- **Blue + Yellow:** Produces a teal/green-ish result (accidentally close to subtractive)
- **Low saturation:** Catastrophically broken. `geo_mean(0,x)=0` crushes all near-black channels
- **50/50 Black+White:** rgb(3,3,3) — wrong
- **Verdict:** Unusable. The low-saturation failure is a showstopper.

#### B. Arithmetic Mean in Linear RGB
- Weighted sum of linearized RGB channels
- **Blue + Yellow:** Produces gray (wrong — subtractive mixing of blue+yellow should yield green/brown)
- **Low saturation:** Correct luminance. 50/50 Black+White = rgb(188,188,188) ✓
- **Verdict:** Handles value correctly but fundamentally wrong for subtractive color mixing. Complementary colors neutralize to gray instead of producing proper muddy/brownish results.

#### C. Real Kubelka-Munk Theory
- Models absorption (K) and scattering (S) per wavelength across visible spectrum (380-750nm, 31 bands)
- Gold standard for paint formulation
- **Requires spectral reflectance data** for each paint — we only have hex values
- **Verdict:** Correct physics, impossible to implement with available data.

#### D. Spectral.js (Synthesized Kubelka-Munk)
- Synthesizes a spectral reflectance curve from RGB using 7 primary basis curves (W/C/M/Y/R/G/B)
- Runs KM math (K/S weighted sums) on the synthesized curves across 31 spectral bands
- Converts resulting spectral curve back to RGB
- **Blue + Yellow:** Correctly yields green ✓
- **Low saturation:** Handles grays and browns correctly ✓ (KM theory handles neutrals fine)
- **50/50 Black+White:** Correct mid-gray ✓
- **Accuracy:** Still an approximation — synthesized spectral curve ≠ real pigment curve. Two paints with identical hex values but different actual pigments will produce different real mixes, and the tool can't distinguish them. This is an inherent limitation of hex-based input.
- **Performance:** 31 spectral bands per paint per mix evaluation vs. 3 channels for arithmetic/geometric. ~10x more compute per `simulateMix` call. May affect exhaustive search (thousands of combos) and coverage wheel (360 hue × value sweep).
- **Library:** MIT licensed, available via CDN or npm, ~15KB minified
- **Verdict:** Best available predictor of physical paint behavior given hex-only input data.

### Recommendation

**Option D — Spectral.js.** It's the only option that correctly models subtractive color mixing across the entire search space. Options A-C are all wrong in different ways; there's no region where A or B is more accurate than D. The piecewise approach (using different models for different saturation ranges) doesn't help because D dominates everywhere — piecewise would only add complexity without improving accuracy.

**Performance mitigation:** Spectral.js memoizes spectral curves per paint, so the 31-band conversion happens once per paint, not once per mix. The per-mix cost is 31 weighted sums + one spectral-to-RGB conversion — more than arithmetic's 3 sums, but not catastrophic. If the exhaustive search or coverage wheel becomes too slow, we can optimize the search loop (early termination, coarser grid, sampling) without changing the mixing model.

### Implementation Plan (proposed, not started)

1. Add Spectral.js via CDN `<script>` tag
2. Replace `simulateMix` in main code — use `spectral.mix()` with paint hex values and ratios
3. Replace `simulateMix` in analysis worker string — same change
4. Replace `mix2rgbLin` in both locations — use Spectral.js for pairwise mixing
5. Create test suite (first ever for this project):
   - `package.json` with Node test runner
   - `test/mix.test.mjs` — verify mixing behavior:
     - Blue + Yellow → green-ish (not gray)
     - Black + White 50/50 → mid-gray (not black)
     - Red + Red → Red (identity)
     - Single paint mix → that paint's color
     - Known complementary pairs → muddy/brownish, not gray
6. Deploy to test, verify coverage wheel center is no longer dead
7. Patrick approves, deploy to prod

### Known Limitations (inherent, not fixable)

- **Hex input ≠ pigment data.** Two paints with the same hex but different pigments (e.g., a PB15 ultramarine vs a PB27 chrome) will be treated identically. Real mixes may differ.
- **No tinting strength data.** Some pigments are much stronger than others (e.g., Phthalo Blue dominates any mix). Spectral.js can't model this from hex alone.
- **No opacity/transparency.** All paints treated as fully opaque. Real acrylics vary in covering power.
- **Marketing swatch accuracy.** Hex values are eyedropped from manufacturer swatches, which may not match the actual paint in the bottle.
