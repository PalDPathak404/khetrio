# Khetrio Design System

## 1. Brand Identity & Aesthetic Direction

- **Character**: Grounded, dignified, high-craft agricultural commerce—built for sun-glare readability in Gujarat fields and clarity on desktop dashboards.
- **Anti-Patterns (Strictly Prohibited)**:
  - No generic AI-looking gradients, glassmorphism, or glowing neon accents.
  - No decorative animations or distracting micro-motion.
  - No emoji-based UI (use crisp custom/Lucide agricultural SVG icons paired with clear Gujarati/Hindi/English labels).
  - No stock-illustration bloat—use genuine machinery photography with clean 4:3 / 16:9 framing.

---

## 2. Color Palette

| Token | Hex | Usage | Contrast Notes |
|---|---|---|---|
| `--color-forest-900` | `#143326` | Primary headers, primary CTA background, active nav | ≥ 11:1 against Ivory |
| `--color-forest-700` | `#1B4332` | Brand primary, key interactive buttons, selected states | ≥ 9:1 against Ivory |
| `--color-ivory-50` | `#FBF9F4` | Primary page background (warm, reduces outdoor glare) | Base surface |
| `--color-ivory-100` | `#F4EFE6` | Secondary card surface, table headers, input backgrounds | Subtle surface separation |
| `--color-sage-200` | `#DCE5DD` | Borders, dividers, secondary chips | Structural calm |
| `--color-sage-600` | `#52725D` | Muted secondary text, metadata labels, inactive icons | ≥ 4.6:1 on Ivory-50 |
| `--color-gold-500` | `#C58B2A` | Restrained harvest gold: Reliability badges, highlights | Use with dark ink `#1C2420` |
| `--color-gold-100` | `#F8EED8` | Soft highlight background for KhetCluster / price savings | Pair with `#6E4A0B` text |
| `--color-ink-900` | `#1C2420` | Primary body text, headings | ≥ 13:1 on Ivory-50 |
| `--color-status-success` | `#1E6B43` | Available slot, confirmed booking, verified badge | Pair with `#E8F4ED` bg |
| `--color-status-warning` | `#9A630A` | Pending SLA, offline draft, cached data banner | Pair with `#FEF4E2` bg |
| `--color-status-danger` | `#A62B21` | Cancellation, slot conflict, rescue alert, error state | Pair with `#FDECEA` bg |

---

## 3. Typography

- **Latin Script**: `Plus Jakarta Sans` (headings/UI) + `Inter` (dense data/tables) with `font-variant-numeric: tabular-nums` for all ₹ prices, distances, and timers.
- **Indic Scripts**: `Noto Sans Gujarati` (`gu`) and `Noto Sans Devanagari` (`hi`) loaded cleanly with matched line-height (`1.5`–`1.6`) to prevent matra clipping.
- **Scale**:
  - Display / Page Title: `28px` (web) / `24px` (mobile), SemiBold (`600`)
  - Section Heading: `20px`, SemiBold (`600`)
  - Card Title: `18px`, SemiBold (`600`)
  - Body Primary: **`16px` minimum** (never smaller than `16px` for core farmer flows)
  - Metadata / Caption: `14px` minimum (`12px` strictly forbidden for actionable text)

---

## 4. Spacing, Layout & Responsive Rules

- **Base Grid**: `4px` / `8px` scale (`4, 8, 12, 16, 24, 32, 48`).
- **Mobile (Expo Android & Mobile Web)**:
  - Single-column card stack with `16px` horizontal screen padding and `12px`–`16px` card gaps.
  - Persistent bottom navigation bar (max 4 destinations: *Find*, *Bookings*, *Equipment/Manage*, *Profile*).
  - Sticky bottom primary action bar on booking/checkout screens.
- **Web (Next.js Desktop / Tablet)**:
  - Max content container `1200px` centered; 2-column split on Discovery (filters + results list on left, Leaflet/MapLibre map on right) and Owner Dashboard (calendar + incoming request queue).

---

## 5. Mobile Accessibility & Low-Literacy Standards

1. **Touch Targets**: Minimum **`48×48 dp`** on Android (`44×44 px` minimum on web) for every button, chip, date slot, and icon action.
2. **Contrast**: Minimum `4.5:1` for normal text and `3:1` for large text and UI borders (tested for outdoor sunlight legibility).
3. **Screen Readers**: Meaningful `accessibilityLabel` / `aria-label` in the active language (`gu`/`hi`/`en`) on all icon buttons, price breakdowns, and voice controls.
4. **Language & Icon Pairing**: Every operation category (*Rotavator*, *Plough*, *Thresher*, *Sprayer*) pairs a clear silhouette icon with a concise 1–2 word label.

---

## 6. Core Component Specifications

- **Equipment Discovery Card**:
  - Genuine 16:10 equipment photo (lazy-loaded with `#DCE5DD` placeholder) + Availability Pulse pill (*Available Today* / *Busy*).
  - Title, distance (`3.4 km`), Condition Grade (*Good*), and Reliability Ledger snippet (*94% completed · 4.7 ★*).
  - **All-In Estimate** prominently displayed in `tabular-nums` (`₹1,450 est. total`).
- **All-In Price Breakdown Sheet**:
  - Itemized rows: Base Rate, Mobilization (`km × rate`), Operator, Fuel Policy, and Total. No collapsed "fees" hidden behind info tooltips.
- **Voice Input Bar**:
  - High-contrast `#1B4332` microphone button (`56×56 dp`), clear visual waveform/listening state, live transcript preview, and instant visual operation chips below.
- **State Banners (Mandatory on Every Screen)**:
  - **Offline Banner**: Warm amber (`#FEF4E2` / `#9A630A`) pinned at top when offline, showing draft count and last sync time.
  - **Loading**: Layout-matched skeletons (no spinning full-screen blockers).
  - **Empty / Error**: Plain-language explanation + 1-tap recovery action (*Expand Radius*, *Retry*).
