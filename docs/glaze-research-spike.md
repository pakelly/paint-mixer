# Glaze Research Spike — K-M Layering for Paint Mixer

## Date
2026-12-12

## Summary
We can build the glazing feature using spectral.js's internal K/S data and the standard Kubelka-Munk finite-thickness film formula. The proof-of-concept works correctly, producing physically plausible results across substrates and thicknesses. **Feasibility: HIGH.**

---

## 1. The K-M Layering Formula

### Canonical Form (from Kubelka 1948)

For a film of finite thickness X, with absorption K and scattering S, over a substrate with reflectance R_g:

```
R = (1 - R_g * (a - b * coth(bSX))) / (a - R_g + b * coth(bSX))
```

Where:
- `a = 1 + K/S`  (for the single-constant K-M model)
- `b = sqrt(a² - 1) = sqrt((K/S)² + 2(K/S))`
- `coth(x) = cosh(x)/sinh(x) = 1/tanh(x)`
- `R_∞ = 1 + K/S - sqrt((K/S)² + 2K/S)` (reflectance at infinite thickness)

### Simplification for single-constant model (what spectral.js uses)

Spectral.js uses the single-constant K-M model where S is assumed constant (S=1). The K/S ratio is computed from reflectance as:

```
K/S = (1 - R)² / (2R)
```

And the inverse (K/S → R, used for mixing):

```
R = 1 + K/S - sqrt((K/S)² + 2K/S)
```

### Behavior at limits
- **Thickness → 0**: coth(bSX) → ∞, R → R_g (substrate shows through)
- **Thickness → ∞**: coth(bSX) → 1, R → R_∞ (film's masstone)

### Sources
- Wikipedia: [Kubelka–Munk theory](https://en.wikipedia.org/wiki/Kubelka%E2%80%93Munk_theory)
- Kubelka, P. (1948). New contributions to the optics of intensely light-scattering materials. *J. Opt. Soc. Am.* 38, 448-457.
- Cornell graphics: https://www.graphics.cornell.edu/~westin/pubs/kubelka.pdf

---

## 2. How artisttools.org Implements It

### Source code location
The glaze layer simulator's K-M code is in Next.js chunk `15561.a53ffbd3b51e628c.js`, loaded from `https://artisttools.org/_next/static/chunks/15561.a53ffbd3b51e628c.js`.

### The exact layering function

```javascript
// e = substrate R (38-band array)
// t = film KS (38-band array)
// r = thickness (scalar)
function u(e, t, r) {
  return r <= 0
    ? e.slice()
    : e.map((e, n) => {
        let a = 1 + Math.max(1e-9, t[n]),    // a = 1 + K/S
            l = Math.sqrt(a * a - 1),          // b = sqrt(a² - 1)
            o = 1 / Math.tanh(Math.min(50, l * r));  // coth(b * thickness), clamped
        return Math.min(1, Math.max(1e-6,
          (1 - e * (a - l * o)) / (a - e + l * o)   // the K-M formula
        ));
      });
}
```

This is exactly the canonical K-M layering formula with:
- `coth` computed as `1/tanh`, clamped to prevent overflow at `min(50, b*thickness)`
- Output clamped to `[1e-6, 1]` to avoid numerical issues
- K/S values floored at `1e-9` to avoid division by zero

### How they derive K/S from spectral.js Color objects

artistools.org imports spectral.js (bundled as chunk `84503.5142e9ff6f4f7117.js`) and accesses the `KS` getter directly:

```javascript
// s() — compute layered color as sRGB
function s(e, t, r) {
  let a = u(new n.Color([...e]).R, new n.Color(t).KS, r);
  let l = new n.Color(a).sRGB;
  return [h(l[0]), h(l[1]), h(l[2])];
}

// d() — pre-compute a 17×17×17 LUT for fast interpolation
function d(e, t, r = 17) {
  let a = new n.Color(e).KS;
  let l = new Float32Array(r * r * r * 3);
  // ... iterates over sRGB cube, computes kmLayer for each
}
```

- `new Color([...sRGB]).R` — gets the 38-band reflectance of the substrate
- `new Color(pigmentHex).KS` — gets the 38-band K/S values of the glaze paint
- The result R array is passed back into `new Color(R)` to get sRGB output

### Thickness parameter mapping

artisttools.org uses a non-linear slider → thickness mapping:

```javascript
// J$ is a clamp to [0, 1]
function d(e) { return e < 0 ? 0 : e > 1 ? 1 : e; }

// Slider value (0-1) → K-M thickness
function f(e) { return 0.005 * Math.pow(120, d(e)); }
```

| Slider | Thickness | Notes |
|--------|-----------|-------|
| 0.00 | 0.005 | Barely visible tint |
| 0.10 | 0.008 | Very thin glaze |
| 0.20 | 0.013 | Thin glaze |
| 0.30 | 0.021 | |
| **0.45** | **0.043** | **← Default glaze** |
| 0.50 | 0.055 | |
| 0.60 | 0.088 | Medium glaze |
| 0.70 | 0.143 | |
| 0.80 | 0.230 | Thick glaze |
| 0.90 | 0.372 | |
| 1.00 | 0.600 | Near masstone (opaque) |

### Pigment list (22 pigments)
artisttools.org uses its own pigment list (module 67907), not spectral.js's built-in colors. The 22 pigments include: Titanium White, Ivory Black, Cadmium Red Medium, Naphthol Red, Alizarin Crimson, Quinacridone Magenta, Cadmium Orange, Cadmium Yellow Medium, Hansa Yellow Light, Yellow Ochre, Raw Umber, Burnt Sienna, Burnt Umber, Ultramarine Blue, Cobalt Blue, Cerulean Blue, Phthalo Blue, Prussian Blue, Viridian, Phthalo Green, Sap Green, Dioxazine Purple.

### Scumble mode
For scumbling (broken/dry-brush layer), they generate a procedural noise mask and blend the glazed result with the substrate using coverage as a threshold. The K-M formula is the same; only the application mask differs.

### LUT optimization
They pre-compute a 17×17×17 trilinear interpolation LUT per layer for real-time performance. Direct calculation matched the LUT within ΔE00 1.5 on random colours, with thickness changes re-rendering in ~0.2 seconds.

---

## 3. How to Extract K/S from Spectral.js Color Objects

### Property: `Color.KS` (getter)

```javascript
// From spectral.js source:
get KS() {
  return (this._KS ??= this.R.map((r) => KS(r)));
}

// K/S conversion function:
const KS = (R) => {
  return (1 - R) ** 2 / (2 * R);
};
```

### Accessing internal data

| Property | Type | Description |
|----------|------|-------------|
| `color.R` | `number[38]` | 38-band spectral reflectance (380-780nm, 10nm steps, derived from sRGB) |
| `color.KS` | `number[38]` | K/S ratio per band (computed lazily from R) |
| `color.sRGB` | `number[3]` | sRGB values [0-255] |
| `color.lRGB` | `number[3]` | Linear RGB [0-1] |
| `color.XYZ` | `number[3]` | CIE XYZ |
| `color.OKLab` | `number[3]` | OKLab |
| `color.OKLCh` | `number[3]` | OKLCh |
| `color.luminance` | `number` | XYZ Y component (min Number.EPSILON) |
| `color.tintingStrength` | `number` | Default 1, settable |

### Constructing a Color from reflectance
```javascript
// From hex string
const c = new Color('#FF0000');

// From sRGB array [R, G, B] (0-255)
const c = new Color([255, 0, 0]);

// From 38-band reflectance array
const c = new Color([0.03, 0.03, 0.03, ... ]); // 38 values
```

### No existing layering function in spectral.js
Spectral.js only provides `mix()` for wet paint mixing (weighted K/S averaging). There is **no** built-in film/layer function. We must implement it ourselves (which is straightforward — see POC).

### Spectral reflectance generation
Spectral.js generates 38-band reflectance curves from sRGB using 7 primary basis spectra (W, C, M, Y, R, G, B) via the `lRGB_to_R()` function. The decomposition:

1. Extract white component `w = min(r, g, b)`
2. Extract CMY: `c = min(g, b)`, `m = min(r, b)`, `y = min(r, g)`
3. Extract RGB primaries from what remains
4. Weighted sum of 7 basis spectra → 38-band reflectance

This is an approximation (real pigments have different curves), but it's what spectral.js uses and what artisttools.org relies on.

---

## 4. Recommended Standard Glaze Thickness

### Value: **0.043** (slider 0.45 on artisttools.org's scale)

**Rationale:**
- This is artisttools.org's default — the value that loads when you first open the simulator
- At this thickness, a red glaze over white produces a rich but clearly transparent color (not yet approaching masstone)
- It represents a "standard artist's glaze" — thin enough to see the substrate clearly, thick enough to carry significant chroma
- The slider-to-thickness mapping is exponential, so 0.45 sits at a perceptually natural midpoint

### For our Paint Mixer app
We should use a **0-1 slider** with the same exponential mapping:
```javascript
function sliderToThickness(slider) {
  return 0.005 * Math.pow(120, Math.max(0, Math.min(1, slider)));
}
```

Default slider position: **0.45** → thickness 0.043.

---

## 5. Proof-of-Concept Results

### Red glaze (#FF0000) over White base (#FFFFFF)

| Thickness | Slider | Result Hex | Visual |
|-----------|--------|------------|--------|
| 0.005 | 0.00 | #FFB7DD | Pink — barely tinted |
| 0.010 | 0.14 | #FF8EC2 | Light pink |
| 0.025 | 0.34 | #FF5F86 | Medium pink |
| **0.043** | **0.45** | **#FF5262** | **Standard glaze — rich red-pink** |
| 0.050 | 0.48 | #FF4C4B | Red with slight pink |
| 0.100 | 0.63 | #FF3D06 | Nearly red |
| 0.200 | 0.77 | #FF2D00 | Red, approaching masstone |
| 0.600 | 1.00 | #FF1900 | Near masstone (slight shift) |

### Red glaze over Black base (#000000)
- At all thicknesses, the result stays dark — the glaze barely shows over black
- At thickness 0.6: #B02019 — finally approaching the red masstone
- This matches the physical expectation: glazes filter reflected light, and black reflects nothing

### Red glaze over Gray base (#808080)
- Smooth transition from gray-tinted-pink to red as thickness increases
- Demonstrates the formula works correctly across different substrates

### Multi-layer: Yellow over Red over White
- Base: #FFFFFF → After red glaze: #FF5262 → After yellow glaze: #FF6532
- The yellow-over-red produces a warm orange — correct optical mixing

### Wet mix vs glaze comparison
- Wet mixing and glazing produce **different** results at equivalent ratios
- Wet mix is a simple weighted average of K/S values
- Glazing is directional: the substrate's reflectance is filtered through the film
- This confirms we need the layering formula — we cannot approximate glazing with wet mix

---

## 6. Feasibility Assessment

### ✅ Can we build this?
**Yes, with high confidence.** The proof-of-concept demonstrates:
1. K/S extraction from spectral.js Color objects works via the `.KS` getter
2. The K-M layering formula is straightforward to implement (15 lines of code)
3. Results are physically correct across substrates and thicknesses
4. Multi-layer stacking works by chaining the function
5. No modifications to spectral.js are needed

### Implementation plan for Paint Mixer
1. Add a "Glaze" mode toggle alongside the existing mix mode
2. When glazing: user selects a base color + glaze color + thickness slider
3. Compute: `kmLayer(baseColor.R, glazeColor.KS, thickness)` → new Color from result R
4. Support multi-layer stacking (apply layers sequentially)
5. Use the same slider-to-thickness mapping as artisttools.org for consistency

### Gotchas & Limitations

1. **Black substrate edge case**: `KS(0) = (1-0)²/(2*0) = Infinity`. Spectral.js floors R at `Number.EPSILON` (~2.2e-16), so KS for black is ~2.3e15. The layering formula still works (the `Math.max(1e-9, KS)` clamp handles it), but results over pure black are naturally dark.

2. **Reflectance > 1**: Spectral.js's W (white) basis spectrum has values slightly >1.0 (up to 1.00116). This is normal — it represents the illuminant weighting. The K-M formula and clamping handle this correctly.

3. **spectral.js reflectance curves are estimated, not measured**: The 7-primary decomposition from sRGB is an approximation. Real paint pigments have different spectral curves. This is the same limitation artisttools.org acknowledges ("masstone approximations, real glazes depend on pigment load, medium and brand").

4. **No alpha/scatter distinction**: The single-constant K-M model assumes S=1 for all paints. In reality, different pigments scatter differently. This means our glazing results won't perfectly match real paint, but they'll be directionally correct and match what artisttools.org produces.

5. **spectral.js is UMD, not ESM**: Must use `createRequire()` to import in `.mjs` files, or use CommonJS `.js` files.

6. **Performance**: Direct calculation is fast (38 bands × simple math per pixel). For a full canvas, artisttools.org uses a 17³ LUT. For Paint Mixer (showing a few swatches), direct calculation is fine.

7. **Color construction from R array**: `new Color(R_array)` works when the array length equals 38 (SIZE). The constructor checks `args[0].length === SIZE` and treats it as reflectance. This is the correct way to convert a layered R array back to a Color.

---

## 7. File References

- **Proof of concept**: `paint-mixer/scripts/glaze-spike.mjs`
- **spectral.js source**: `/tmp/node_modules/spectral.js/spectral.js`
- **artisttools.org glaze chunk**: `https://artisttools.org/_next/static/chunks/15561.a53ffbd3b51e628c.js`
- **artisttools.org spectral.js bundle**: `https://artisttools.org/_next/static/chunks/84503.5142e9ff6f4f7117.js`
- **Wikipedia K-M theory**: https://en.wikipedia.org/wiki/Kubelka%E2%80%93Munk_theory
