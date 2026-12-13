# Paint Mixer — Future Iteration Design Notes

**Created:** 2026-12-13
**Status:** Brainstorming (not approved for implementation)

## Idea 1: Gamut Boundary Visualization

### Concept
Show the user the theoretical limits of what their collection can achieve, so they know when a target is physically unreachable.

### Two slices of the gamut envelope
1. **Max chroma at each lightness level** — "At L=24, the most saturated red achievable is C=53.2"
2. **Lightness range at each chroma level** — "At C=58, you can reach L=33 to L=55"

Together these define the 3D gamut boundary in Lab space — the envelope of what's physically achievable with the user's paint collection via glazing.

### Implementation sketch
- For each L value (10, 20, 30, ... 90): search all (base, glaze, thickness) combos, find max chroma
- ~9 lightness levels × 12 bases × 12 glazes × ~20 thickness steps = ~26k evaluations per L
- Total: ~234k evaluations — similar to wet-mix coverage analysis, runs in seconds
- Render as a gamut boundary curve in Lab space (2D plot: L on Y, C on X)
- Overlay the user's target color as a point — if it's outside the boundary, show "not achievable"

### UX
- When user enters a target in "Glaze Towards Color," show a small gamut indicator:
  - Green: target is inside achievable gamut
  - Yellow: target is near the boundary (best match will be a compromise)
  - Red: target is outside gamut (show "This color may not be achievable — best approximation shown")
- Optional: clickable to expand into full gamut boundary visualization

### Open questions
- Should this include wet-mix gamut too? (Would show where glazing extends beyond mixing)
- Precompute on collection change, or compute on demand?
- 2D (L vs C) or 3D (L, a, b) visualization?

---

## Idea 2: Cross-Tab Workflow Connectivity

### Concept
Let the user step through a workflow: mix towards a color → send result to glaze → see if glazing can tighten it up.

### Shared color clipboard
Simple in-memory state object shared between tab modules:

```javascript
window.PaintClipboard = {
  color: '#991c24',
  source: 'mix-finder',
  label: 'Best wet mix: Pure Red + Burnt Orange (2:1) → #991c24, ΔE 8.6',
  target: '#7a0000'  // optional: the original target the user was aiming for
}
```

### Workflow
1. **Mix tab:** User runs "Mix Towards Color" for target #7a0000
   - Best wet mix: Pure Red + Burnt Orange → #991c24, ΔE 8.6
   - "Send to Glaze →" button writes mix result to clipboard
2. **Glaze tab:** "Receive from Mix ←" indicator shows clipboard data
   - User clicks "Use as base" → mix result becomes the base for glaze search
   - Glaze search: "What glaze over #991c24 gets closest to #7a0000?"
   - Result: Dark Crimson at t=0.06 → #790e0f, ΔE 2.5
   - Or: "Use as target" → searches for glaze recipes that produce the mix color
3. **Glaze tab:** Result can be sent back to mix tab as a new starting color

### Architecture
- Clipboard pattern preserves module isolation — modules don't call each other's functions
- Each tab gets a "Send to →" dropdown (send as base / send as target) and a "Receive from ←" button
- No persistence — in-memory only, clears on page reload
- Main app's mix finder needs minimal changes: add "Send to Glaze" button to results
- Glaze UI gets "Receive from clipboard" button

### Open questions
- Should clipboard store multiple entries (history)?
- Should this also work with the custom glaze calculator (send result back to mix)?
- UI: dropdown menu, buttons, or drag-and-drop?

### Dependencies
- Multi-thickness search (should be implemented first — otherwise glaze-over-mix results will be poor for dark targets)
- Gamut boundary (nice to have — would show user whether the workflow can actually reach their target before they start)
