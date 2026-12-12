# 12-Paint Starter Collection Analysis

**Date:** 2026-12-11
**Paints evaluated:** 253 (non-metallic only, Army Painter + Pro Acryl)
**Targets:** 360 colors (24 hues × 5 saturations × 3 values)
**Coverage threshold:** ΔE < 5.0 (CIEDE2000)
**Mixing:** Spectral.js (Kubelka-Munk spectral mixing)
**Search:** 3-paint exhaustive, grid resolution 5 (6 ratio steps)

## Summary Table

| Collection | Paints | Coverage % | Covered | Avg ΔE |
|---|---|---|---|---|
| RBY Split-12 (no B/W) | 12 | 51.9% | 187/360 | 5.64 |
| RBY Split-12 + B/W | 12 | 50.0% | 180/360 | 6.24 |
| CMY Split-12 (no B/W) | 12 | 40.6% | 146/360 | 6.90 |
| CMY Split-12 + B/W | 12 | 41.4% | 149/360 | 7.32 |
| Greedy Exhaustive 12 | 12 | 71.4% | 257/360 | 4.05 |

## RBY Split-12 (no B/W)

### Paints (12)

| # | Name | Hex | Brand | Hue | Sat | Val |
|---|---|---|---|---|---|---|
| 1 | Barbarian Flesh | #F69B7F | Army Painter | 14.1° | 48.4% | 96.5% |
| 2 | Dark Crimson | #3E1714 | Pro Acryl | 4.3° | 67.7% | 24.3% |
| 3 | Bold Pyrrole Red | #d9001b | Pro Acryl | 352.5° | 100.0% | 85.1% |
| 4 | Oak Brown | #39262A | Army Painter | 347.4° | 33.3% | 22.4% |
| 5 | Plum | #792fd6 | Pro Acryl | 266.6° | 78.0% | 83.9% |
| 6 | Royal Purple | #3B3053 | Pro Acryl | 258.9° | 42.2% | 32.5% |
| 7 | Sky Blue | #31a5fe | Pro Acryl | 206.0° | 80.7% | 99.6% |
| 8 | Dark Sea Ben | #09202E | Pro Acryl | 202.7° | 80.4% | 18.0% |
| 9 | Daemonic Yellow | #FECE2A | Army Painter | 46.4° | 83.5% | 99.6% |
| 10 | Desert Yellow | #856D45 | Army Painter | 37.5° | 48.1% | 52.2% |
| 11 | Afterglow | #E4EA8D | Army Painter | 63.9° | 39.7% | 91.8% |
| 12 | Dark Yellow Green | #6A7546 | Pro Acryl | 74.0° | 40.2% | 45.9% |

### Coverage

- **Covered:** 187/360 (51.9%)
- **Average ΔE:** 5.64

### Worst 10 Targets

| Hue | Saturation | Lightness | ΔE |
|---|---|---|---|
| 300° | 100% | 50% | 19.45 |
| 300° | 100% | 67% | 18.94 |
| 315° | 100% | 50% | 16.79 |
| 285° | 100% | 67% | 16.74 |
| 315° | 100% | 67% | 16.30 |
| 300° | 80% | 67% | 16.27 |
| 180° | 100% | 67% | 15.65 |
| 180° | 100% | 50% | 15.59 |
| 300° | 80% | 50% | 15.44 |
| 285° | 80% | 67% | 14.83 |

### Coverage by Hue Segment

| Segment | Covered | Total | % | Avg ΔE |
|---|---|---|---|---|
| R | 25 | 30 | 83.3% | 3.23 |
| O | 48 | 60 | 80.0% | 3.45 |
| Y | 28 | 60 | 46.7% | 5.70 |
| G | 31 | 60 | 51.7% | 6.23 |
| B | 27 | 60 | 45.0% | 5.60 |
| V | 28 | 90 | 31.1% | 7.50 |


## RBY Split-12 + B/W

### Paints (12)

| # | Name | Hex | Brand | Hue | Sat | Val |
|---|---|---|---|---|---|---|
| 1 | Barbarian Flesh | #F69B7F | Army Painter | 14.1° | 48.4% | 96.5% |
| 2 | Dark Crimson | #3E1714 | Pro Acryl | 4.3° | 67.7% | 24.3% |
| 3 | Bold Pyrrole Red | #d9001b | Pro Acryl | 352.5° | 100.0% | 85.1% |
| 4 | Oak Brown | #39262A | Army Painter | 347.4° | 33.3% | 22.4% |
| 5 | Royal Purple | #3B3053 | Pro Acryl | 258.9° | 42.2% | 32.5% |
| 6 | Sky Blue | #31a5fe | Pro Acryl | 206.0° | 80.7% | 99.6% |
| 7 | Daemonic Yellow | #FECE2A | Army Painter | 46.4° | 83.5% | 99.6% |
| 8 | Desert Yellow | #856D45 | Army Painter | 37.5° | 48.1% | 52.2% |
| 9 | Afterglow | #E4EA8D | Army Painter | 63.9° | 39.7% | 91.8% |
| 10 | Dark Yellow Green | #6A7546 | Pro Acryl | 74.0° | 40.2% | 45.9% |
| 11 | Matt Black | #000000 | Army Painter | 0.0° | 0.0% | 0.0% |
| 12 | Matt White | #FFFFFF | Army Painter | 0.0° | 0.0% | 100.0% |

### Coverage

- **Covered:** 180/360 (50.0%)
- **Average ΔE:** 6.24

### Worst 10 Targets

| Hue | Saturation | Lightness | ΔE |
|---|---|---|---|
| 300° | 100% | 50% | 18.41 |
| 240° | 100% | 33% | 18.13 |
| 255° | 100% | 33% | 17.55 |
| 285° | 100% | 50% | 17.54 |
| 300° | 80% | 50% | 17.44 |
| 240° | 80% | 33% | 16.90 |
| 270° | 100% | 67% | 16.51 |
| 300° | 100% | 67% | 16.39 |
| 285° | 80% | 50% | 16.18 |
| 255° | 80% | 33% | 16.13 |

### Coverage by Hue Segment

| Segment | Covered | Total | % | Avg ΔE |
|---|---|---|---|---|
| R | 26 | 30 | 86.7% | 3.18 |
| O | 48 | 60 | 80.0% | 3.38 |
| Y | 27 | 60 | 45.0% | 6.13 |
| G | 31 | 60 | 51.7% | 5.57 |
| B | 26 | 60 | 43.3% | 6.72 |
| V | 22 | 90 | 24.4% | 9.35 |


## CMY Split-12 (no B/W)

### Paints (12)

| # | Name | Hex | Brand | Hue | Sat | Val |
|---|---|---|---|---|---|---|
| 1 | Aegis Aqua | #32B3D5 | Army Painter | 192.5° | 76.5% | 83.5% |
| 2 | Dark Warm Grey | #36454a | Pro Acryl | 195.0° | 27.0% | 29.0% |
| 3 | Turquoise | #34d5b6 | Pro Acryl | 168.4° | 75.6% | 83.5% |
| 4 | Dark Emerald | #194245 | Pro Acryl | 184.1° | 63.8% | 27.1% |
| 5 | Impish Rouge | #D957A0 | Army Painter | 326.3° | 59.9% | 85.1% |
| 6 | Burgundy | #5e2744 | Pro Acryl | 328.4° | 58.5% | 36.9% |
| 7 | Pink | #fb8ad6 | Pro Acryl | 319.6° | 45.0% | 98.4% |
| 8 | Spellbound Fuchsia | #AD4DA0 | Army Painter | 308.1° | 55.5% | 67.8% |
| 9 | Space Dust | #FFE388 | Army Painter | 45.9° | 46.7% | 100.0% |
| 10 | Burnt Turf | #BE9859 | Army Painter | 37.4° | 53.2% | 74.5% |
| 11 | Pale Yellow | #ece98f | Pro Acryl | 58.1° | 39.4% | 92.5% |
| 12 | Dark Yellow Green | #6A7546 | Pro Acryl | 74.0° | 40.2% | 45.9% |

### Coverage

- **Covered:** 146/360 (40.6%)
- **Average ΔE:** 6.90

### Worst 10 Targets

| Hue | Saturation | Lightness | ΔE |
|---|---|---|---|
| 0° | 100% | 33% | 19.07 |
| 0° | 100% | 50% | 18.26 |
| 15° | 100% | 33% | 17.45 |
| 0° | 80% | 33% | 16.99 |
| 0° | 80% | 50% | 16.69 |
| 15° | 100% | 50% | 16.10 |
| 15° | 80% | 33% | 16.09 |
| 120° | 100% | 50% | 14.73 |
| 30° | 100% | 33% | 14.47 |
| 270° | 100% | 50% | 14.46 |

### Coverage by Hue Segment

| Segment | Covered | Total | % | Avg ΔE |
|---|---|---|---|---|
| R | 12 | 30 | 40.0% | 8.44 |
| O | 21 | 60 | 35.0% | 7.42 |
| Y | 20 | 60 | 33.3% | 7.74 |
| G | 31 | 60 | 51.7% | 5.29 |
| B | 26 | 60 | 43.3% | 6.51 |
| V | 36 | 90 | 40.0% | 6.82 |


## CMY Split-12 + B/W

### Paints (12)

| # | Name | Hex | Brand | Hue | Sat | Val |
|---|---|---|---|---|---|---|
| 1 | Aegis Aqua | #32B3D5 | Army Painter | 192.5° | 76.5% | 83.5% |
| 2 | Dark Warm Grey | #36454a | Pro Acryl | 195.0° | 27.0% | 29.0% |
| 3 | Turquoise | #34d5b6 | Pro Acryl | 168.4° | 75.6% | 83.5% |
| 4 | Dark Emerald | #194245 | Pro Acryl | 184.1° | 63.8% | 27.1% |
| 5 | Impish Rouge | #D957A0 | Army Painter | 326.3° | 59.9% | 85.1% |
| 6 | Pink | #fb8ad6 | Pro Acryl | 319.6° | 45.0% | 98.4% |
| 7 | Spellbound Fuchsia | #AD4DA0 | Army Painter | 308.1° | 55.5% | 67.8% |
| 8 | Space Dust | #FFE388 | Army Painter | 45.9° | 46.7% | 100.0% |
| 9 | Burnt Turf | #BE9859 | Army Painter | 37.4° | 53.2% | 74.5% |
| 10 | Pale Yellow | #ece98f | Pro Acryl | 58.1° | 39.4% | 92.5% |
| 11 | Matt Black | #000000 | Army Painter | 0.0° | 0.0% | 0.0% |
| 12 | Matt White | #FFFFFF | Army Painter | 0.0° | 0.0% | 100.0% |

### Coverage

- **Covered:** 149/360 (41.4%)
- **Average ΔE:** 7.32

### Worst 10 Targets

| Hue | Saturation | Lightness | ΔE |
|---|---|---|---|
| 0° | 100% | 33% | 22.74 |
| 0° | 80% | 33% | 22.57 |
| 0° | 60% | 33% | 21.54 |
| 15° | 100% | 33% | 20.66 |
| 345° | 100% | 33% | 20.57 |
| 15° | 80% | 33% | 19.80 |
| 345° | 80% | 33% | 19.16 |
| 0° | 100% | 50% | 18.37 |
| 15° | 60% | 33% | 18.36 |
| 0° | 80% | 50% | 17.12 |

### Coverage by Hue Segment

| Segment | Covered | Total | % | Avg ΔE |
|---|---|---|---|---|
| R | 8 | 30 | 26.7% | 10.90 |
| O | 20 | 60 | 33.3% | 8.25 |
| Y | 17 | 60 | 28.3% | 8.34 |
| G | 36 | 60 | 60.0% | 4.74 |
| B | 34 | 60 | 56.7% | 6.01 |
| V | 34 | 90 | 37.8% | 7.42 |


## Greedy Exhaustive 12

### Paints (12)

| # | Name | Hex | Brand | Hue | Sat | Val |
|---|---|---|---|---|---|---|
| 1 | Matt Black | #000000 | Army Painter | 0.0° | 0.0% | 0.0% |
| 2 | Matt White | #FFFFFF | Army Painter | 0.0° | 0.0% | 100.0% |
| 3 | Turquoise Siren | #29B3B9 | Army Painter | 182.5° | 77.8% | 72.5% |
| 4 | Plum | #792fd6 | Pro Acryl | 266.6° | 78.0% | 83.9% |
| 5 | Green | #19ac0e | Pro Acryl | 115.8° | 91.9% | 67.5% |
| 6 | Wicked Pink | #CE0886 | Army Painter | 321.8° | 96.1% | 80.8% |
| 7 | Pharaoh Guard | #0C7C61 | Army Painter | 165.5° | 90.3% | 48.6% |
| 8 | Afterglow | #E4EA8D | Army Painter | 63.9° | 39.7% | 91.8% |
| 9 | Bright Neutral Grey | #9fb4ae | Pro Acryl | 162.9° | 11.7% | 70.6% |
| 10 | Yellow Ochre | #ce992b | Pro Acryl | 40.5° | 79.1% | 80.8% |
| 11 | Baron Blue | #7C95CC | Army Painter | 221.3° | 39.2% | 80.0% |
| 12 | Pixie Pink | #D96FAE | Army Painter | 324.3° | 48.8% | 85.1% |

### Coverage

- **Covered:** 257/360 (71.4%)
- **Average ΔE:** 4.05

### Worst 10 Targets

| Hue | Saturation | Lightness | ΔE |
|---|---|---|---|
| 60° | 100% | 50% | 12.79 |
| 0° | 100% | 33% | 12.62 |
| 0° | 80% | 33% | 12.45 |
| 240° | 100% | 33% | 12.07 |
| 15° | 100% | 33% | 11.79 |
| 75° | 100% | 50% | 11.24 |
| 240° | 80% | 33% | 11.15 |
| 0° | 60% | 33% | 11.07 |
| 255° | 100% | 33% | 10.65 |
| 30° | 100% | 33% | 10.34 |

### Coverage by Hue Segment

| Segment | Covered | Total | % | Avg ΔE |
|---|---|---|---|---|
| R | 16 | 30 | 53.3% | 5.50 |
| O | 36 | 60 | 60.0% | 4.87 |
| Y | 47 | 60 | 78.3% | 3.42 |
| G | 47 | 60 | 78.3% | 3.39 |
| B | 39 | 60 | 65.0% | 4.48 |
| V | 72 | 90 | 80.0% | 3.60 |

