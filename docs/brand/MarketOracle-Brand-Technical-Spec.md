# MarketOracle: Brand Technical Specification

**Source:** *Oraken* brand board, designed by Ismet Gadirov (28.02.2026)
**Purpose:** Turn the Oraken branding rules into tokens, components and rules that developers can use to build the MarketOracle app.
**Status:** v1.0, 2026-12-01

> **Key to labels:** **[BRAND]** means the value comes straight from the brand board.
> **[DERIVED]** means it was measured from the board's images or extended from it so that it works in an app. Check [DERIVED] values with the designer before launch.

---

## 1. Brand at a glance

| Element | Rule |
|---|---|
| Wordmark | **Oraken**: a heavy geometric "O" with two tilted orbit rings, followed by "raken" |
| Typeface | **Albert Sans** [BRAND] |
| Core palette | `#3386FF`, `#3351FF`, `#000B14`, `#FFFFFF` [BRAND] |
| Mood | Dark, deep blue, glowing gradients, precise and analytical, "3D made" |
| Signature motifs | Orbit rings · triangle pattern · rising line chart with chevrons · soft radial glows |
| Shapes | Large rounded cards, pill buttons and tags |

**Naming:** The brand is *Oraken* and the product is *MarketOracle*. Use "MarketOracle" in product UI (app name, page titles). Use the Oraken mark as the logo and app icon unless the designer provides a MarketOracle lockup. Suggested lockup: the `Oraken` mark, with "MarketOracle" set in Albert Sans Medium as the product name. **[DERIVED]**

---

## 2. Color system

### 2.1 Core palette [BRAND]

| Token | Hex | RGB | Role |
|---|---|---|---|
| `brand-sky` | `#3386FF` | 51, 134, 255 | Secondary accent, the lighter orbit ring, highlights, "up" state |
| `brand-electric` | `#3351FF` | 51, 81, 255 | **Primary** accent, CTAs, the main orbit ring, active states |
| `brand-ink` | `#000B14` | 0, 11, 20 | Primary dark background and primary text on light surfaces |
| `brand-white` | `#FFFFFF` | 255, 255, 255 | Text on dark surfaces, light surfaces |

### 2.2 Supporting neutrals and tints [DERIVED]
Measured from the board's light logo background and chart card.

| Token | Hex | Use |
|---|---|---|
| `surface-mist` | `#F4F8FF` | Light-mode page background (the logo background) |
| `surface-ice` | `#DCE8FF` | Light tinted cards, the swatch card background |
| `surface-ink-2` | `#0A1622` | Raised card on a dark background |
| `surface-ink-3` | `#12212F` | Hover or second-level card on a dark background |
| `border-dark` | `rgba(255,255,255,0.10)` | Card borders on dark |
| `border-light` | `rgba(0,11,20,0.08)` | Card borders on light |
| `text-muted-dark` | `rgba(255,255,255,0.64)` | Secondary text on dark |
| `text-muted-light` | `rgba(0,11,20,0.60)` | Secondary text on light |

### 2.3 Contrast rules (WCAG 2.2)

| Pair | Ratio | Allowed for |
|---|---|---|
| `#FFFFFF` on `#000B14` | ~20:1 | All text |
| `#000B14` on `#FFFFFF` / `#F4F8FF` | ~19:1 | All text |
| `#3351FF` on `#FFFFFF` | ~5.6:1 | All text, links, buttons ✅ |
| `#FFFFFF` on `#3351FF` | ~5.6:1 | Button labels ✅ |
| `#3386FF` on `#000B14` | ~5.6:1 | All text on dark ✅ |
| `#3386FF` on `#FFFFFF` | ~3.5:1 | **Large text (≥24px) or icons only.** Don't use for body text. |
| `#3351FF` on `#000B14` | ~3.5:1 | **Large text, icons and borders only.** On dark, use `#3386FF` for links. |

**Rule:** On light surfaces, links and accent text use `brand-electric`. On dark surfaces, they use `brand-sky`.

### 2.4 Market semantics (up and down)

The brand board shows price movement with **chevrons**: a blue ⌃ (or a double ⌃⌃ for a strong rise) for up and a dark ⌄ for down. There is no red or green in the brand.

- **Default (brand-pure):**
  - Up: `brand-sky` + ▲ chevron
  - Strong up: `brand-sky` + ⏶⏶ double chevron
  - Down: neutral (ink on light, `text-muted-dark` on dark) + ▼ chevron
- **Optional finance extension [DERIVED, needs designer approval]:** Traders expect green and red, so you can add `market-up: #1FC98A` and `market-down: #FF4D6A`. Use them **only** for numbers and deltas. Don't use them for surfaces or CTAs.
- **Always** pair color with a chevron or a +/− sign, so colorblind users can read the direction.

### 2.5 Gradients [DERIVED from imagery]

The hero cards use soft radial "glows" of electric blue on ink.

```css
--gradient-hero:
  radial-gradient(60% 60% at 70% 30%, rgba(51,81,255,0.85) 0%, rgba(51,81,255,0) 70%),
  radial-gradient(50% 50% at 20% 90%, rgba(51,134,255,0.55) 0%, rgba(51,134,255,0) 70%),
  #000B14;
--gradient-type: linear-gradient(180deg, #3386FF 0%, #3351FF 100%); /* the "Aa" type card */
--gradient-orbit: linear-gradient(135deg, #3386FF 0%, #3351FF 100%); /* orbit rings */
--gradient-chart-fill: linear-gradient(180deg, rgba(51,81,255,0.25) 0%, rgba(51,81,255,0) 100%);
```

---

## 3. Typography

### 3.1 Typeface [BRAND]
**Albert Sans** is free on Google Fonts and is variable (weights 100–900).
The board's tagline, *"Ə hərfi bizim üçün önəmli"* ("The letter Ə matters to us"), means **Azerbaijani support is required**. Albert Sans includes `Ə ə Ğ ğ Ş ş Ç ç Ö ö Ü ü I ı İ`. Always load the `latin-ext` subset.

```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Albert+Sans:wght@400;500;600;700;800&display=swap&subset=latin,latin-ext" rel="stylesheet">
```

For Next.js:
```ts
import { Albert_Sans } from "next/font/google";
export const albertSans = Albert_Sans({ subsets: ["latin", "latin-ext"], weight: ["400","500","600","700","800"], variable: "--font-sans" });
```

### 3.2 Type scale [DERIVED]

| Token | Size / line height | Weight | Tracking | Use |
|---|---|---|---|---|
| `display` | 56 / 60 | 800 | -0.02em | Marketing hero |
| `h1` | 40 / 48 | 700 | -0.02em | Page title |
| `h2` | 28 / 36 | 700 | -0.01em | Section title ("Pattern" label style) |
| `h3` | 20 / 28 | 600 | -0.01em | Card title |
| `body-lg` | 18 / 28 | 400 | 0 | Lead paragraphs |
| `body` | 16 / 24 | 400 | 0 | Default text |
| `body-sm` | 14 / 20 | 400 | 0 | Secondary text |
| `caption` | 12 / 16 | 500 | 0.01em | Labels, axis ticks |
| `data-lg` | 32 / 36 | 700 | -0.01em | Prices, key figures (`tabular-nums`) |
| `data` | 14 / 20 | 500 | 0 | Table numbers (`tabular-nums`) |

**Rules:**
- All prices, percentages and table numbers use `font-variant-numeric: tabular-nums;`.
- Headings are bold and tightly tracked, matching the heavy, geometric wordmark.
- Use sentence case. Don't set headings in all caps.

---

## 4. Logo

### 4.1 Construction [BRAND]
- **Wordmark:** "Oraken" in a heavy geometric sans, with a single-story "a".
- **Symbol:** A thick "O" ring with **two elliptical orbit rings** behind it, to the lower left:
  - The inner ring is `#3351FF`.
  - The outer ring is `#3386FF`.
- **3D variant ("3D made"):** The board gives the rotation of the two rings:
  - Ring 1: `X 135°, Y 140°, Z 180°`
  - Ring 2: `X 115°, Y 135°, Z 180°`

  Use these values for 3D renders, for example a Three.js splash screen or an animated loader.

### 4.2 Variants

| Variant | Background | O and wordmark | Rings |
|---|---|---|---|
| Primary (light) | `#F4F8FF` / `#FFFFFF` | `#000B14` | `#3351FF` + `#3386FF` |
| Reversed (dark) | `#000B14` or hero gradient | `#FFFFFF` | `#3351FF` + `#3386FF` |
| Symbol only (app icon, favicon) | `#000B14` | `#FFFFFF` "O" | Both rings |

### 4.3 Usage rules [DERIVED, standard practice]
- **Clear space:** Keep a margin of at least the height of the "O"'s stroke × 2 on every side.
- **Minimum size:**
  - Full wordmark: 96px wide on screen
  - Symbol only: 24px
  - Below 24px, drop the outer ring.
- **Don'ts:**
  - Don't recolor the rings.
  - Don't put the logo on mid-blue backgrounds without the white version.
  - Don't stretch, outline or drop-shadow the logo. The 3D render is the only exception.
  - Don't rebuild the wordmark from Albert Sans. Always use the supplied vector files.
- **Files to request from the designer:**
  - `logo-light.svg`, `logo-dark.svg`, `symbol.svg`
  - The app icon set (iOS 1024, Android adaptive, `favicon.svg`, `apple-touch-icon.png`)

---

## 5. Brand pattern [BRAND]

The pattern is a repeating grid of **right-angled triangles** in `#3386FF` and `#3351FF` on `#000B14`. It is arranged in diagonal steps and forms a houndstooth-like rhythm.

**Where to use it:**
- Hero backgrounds, onboarding, empty states, paywall or upgrade screens
- Card backs (the business card) and splash screens

Don't use it behind data, charts or dense text.

**Implementation:** Use an SVG tile, so it stays sharp and stays light.

```svg
<!-- pattern-tile.svg: 48×48 tile; repeat with background-size: 48px -->
<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">
  <rect width="48" height="48" fill="#000B14"/>
  <path d="M0 0 L12 12 L0 12 Z" fill="#3351FF"/>
  <path d="M12 0 L24 12 L12 12 Z" fill="#3386FF"/>
  <path d="M24 24 L36 36 L24 36 Z" fill="#3351FF"/>
  <path d="M36 24 L48 36 L36 36 Z" fill="#3386FF"/>
</svg>
```
```css
.bg-pattern { background: url("/brand/pattern-tile.svg") repeat; background-size: 48px 48px; }
.bg-pattern--subtle { opacity: .25; }  /* behind text, use with an ink overlay */
```
> The tile above is an approximation. Ask the designer for the exact pattern tile before production.

---

## 6. Data visualization (core to MarketOracle)

The chart card on the board defines the house chart style:

| Element | Spec |
|---|---|
| Line | 2px, `brand-electric`, straight segments (not smoothed), round joins |
| Area fill | `--gradient-chart-fill` under the line, fading to transparent |
| Data points | Filled circles, 8–10px. Highlighted points are `brand-electric`. The starting or reference point is `brand-ink`. The latest or peak point is `brand-sky`. |
| Drop lines | 1px **dashed** vertical lines from each key point to the x-axis, `rgba(0,11,20,0.35)` on light |
| Direction markers | Chevrons under points: ⌃ up (`brand-sky`), ⌃⌃ strong up, ⌄ down (`brand-ink` or muted) |
| Backdrop | Optional large soft circle in `surface-ice` behind the chart (the "oracle orb") |
| Gridlines | None or very faint. The board shows no horizontal grid. |
| Axis labels | `caption` style, muted |
| Tooltip | Ink card, 12px radius, white `data` text, delta with chevron |

**Recharts example:**
```tsx
<AreaChart data={data}>
  <defs>
    <linearGradient id="mo-fill" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#3351FF" stopOpacity={0.25}/>
      <stop offset="100%" stopColor="#3351FF" stopOpacity={0}/>
    </linearGradient>
  </defs>
  <Area type="linear" dataKey="price" stroke="#3351FF" strokeWidth={2}
        fill="url(#mo-fill)" dot={{ r: 4, fill: "#3351FF", strokeWidth: 0 }}
        activeDot={{ r: 6, fill: "#3386FF" }} />
</AreaChart>
```

**Multi-series colors (in order):**
1. `#3351FF`
2. `#3386FF`
3. `#000B14` on light, or `#FFFFFF` on dark
4. `#8FB4FF` [DERIVED]
5. `#1A2B8C` [DERIVED]

---

## 7. Layout, shape and elevation [DERIVED from board]

| Token | Value | Use |
|---|---|---|
| `radius-sm` | 8px | Inputs, chips, small badges |
| `radius-md` | 16px | Buttons (non-pill), tooltips |
| `radius-lg` | 24px | **Cards**, the board's standard tile |
| `radius-pill` | 9999px | Primary CTAs, tags ("Pattern" label, "Click for more") |
| Spacing scale | 4, 8, 12, 16, 24, 32, 48, 64 | 8-pt grid |
| Card padding | 24px (mobile 16px) | |
| Gutter | 16px between cards (the board uses a tight bento grid) | |
| Shadow (light) | `0 8px 24px rgba(0,11,20,0.08)` | Raised cards |
| Glow (dark) | `0 0 48px rgba(51,81,255,0.35)` | Focus and hero accents only |

**Layout style:** Use **bento grids**: rounded tiles of mixed sizes with tight gutters. Dashboards should use this mosaic rather than one long list.

---

## 8. Components

### Buttons
| Variant | Background | Text | Shape | Notes |
|---|---|---|---|---|
| Primary | `#3351FF` | `#FFFFFF` | pill | Hover: `#2A44E0`. Active: `#2238C2`. [DERIVED] |
| Secondary (dark) | `rgba(255,255,255,0.08)` | `#FFFFFF` | pill | 1px `border-dark` |
| Secondary (light) | `#FFFFFF` | `#000B14` | pill | 1px `border-light` |
| Ghost / link | transparent | `brand-electric` (light) or `brand-sky` (dark) | — | |

- Heights: 40px (default), 48px (large / CTA), 32px (compact)
- Font: 600 weight
- Focus ring: `0 0 0 3px rgba(51,134,255,0.5)`

### Tag / label
Pill, `brand-sky` background, white 700 text. This matches the board's "Pattern" label, which sits on the top-left corner of a card.

### Cards
- **Dark:** `surface-ink-2`, 24px radius, `border-dark`, optional hero gradient
- **Light:** white or `surface-ice`, 24px radius

### Price ticker or quote row
`Symbol (600)` · `Price (data, tabular)` · `Δ% with chevron` · sparkline in brand line style.

### Inputs
- 44px height, 8px radius
- Dark: `surface-ink-3` fill. Light: white fill.
- Focus: 1px `brand-electric` border + focus ring.

---

## 9. Motion [DERIVED]
- **Brand motion:** The orbit rings rotate slowly around the "O" (8–12s loop). Use this for the loader and splash screen.
- **UI transitions:** 150–250ms, `cubic-bezier(0.2, 0.8, 0.2, 1)`.
- **Chart draw-in:** The line draws left to right in 600ms. Points fade in with a 30ms stagger.
- **Price changes:** Briefly flash the background (sky at 15% opacity), then fade out over 600ms.
- Respect `prefers-reduced-motion`: turn off the ring rotation and the draw-in.

---

## 10. Imagery and voice
- **Imagery:** Use deep-blue, low-key photography: glass architecture, night scenes, cool tones (see the signage and business card mockups). Avoid warm or bright stock photos.
- **Voice:** Calm, precise and confident, like an oracle that shows its evidence. Use short sentences and data first.
  - Use: "BTC is up 4.2% this week."
  - Avoid: "🚀 BTC is MOONING!!!"
- **Localization:** Ship English and Azerbaijani (az) from day one. Test every string with `Ə ə İ ı Ğ ğ`.

---

## 11. Design tokens: ready to paste

### 11.1 CSS variables
```css
:root {
  /* Brand */
  --brand-sky: #3386FF;
  --brand-electric: #3351FF;
  --brand-ink: #000B14;
  --brand-white: #FFFFFF;

  /* Light theme (default) */
  --bg: #F4F8FF;
  --surface: #FFFFFF;
  --surface-tint: #DCE8FF;
  --text: #000B14;
  --text-muted: rgba(0,11,20,0.60);
  --border: rgba(0,11,20,0.08);
  --accent: #3351FF;
  --accent-text: #3351FF;
  --up: #3386FF;
  --down: #000B14;

  /* Type */
  --font-sans: "Albert Sans", system-ui, -apple-system, "Segoe UI", sans-serif;

  /* Shape */
  --radius-sm: 8px;  --radius-md: 16px;  --radius-lg: 24px;  --radius-pill: 9999px;

  /* Effects */
  --shadow-card: 0 8px 24px rgba(0,11,20,0.08);
  --focus-ring: 0 0 0 3px rgba(51,134,255,0.5);
  --ease: cubic-bezier(0.2, 0.8, 0.2, 1);
}

[data-theme="dark"] {
  --bg: #000B14;
  --surface: #0A1622;
  --surface-tint: #12212F;
  --text: #FFFFFF;
  --text-muted: rgba(255,255,255,0.64);
  --border: rgba(255,255,255,0.10);
  --accent: #3351FF;
  --accent-text: #3386FF;   /* better contrast on ink */
  --up: #3386FF;
  --down: rgba(255,255,255,0.64);
  --shadow-card: 0 0 0 1px rgba(255,255,255,0.06);
}

body { font-family: var(--font-sans); background: var(--bg); color: var(--text); }
.num { font-variant-numeric: tabular-nums; }
```

**Default theme:** The brand board is mostly dark. Make **dark the default for the app** and light the alternative. Marketing pages can use either.

### 11.2 Tailwind config (v3, or map into `@theme` for v4)
```js
// tailwind.config.js
module.exports = {
  darkMode: ["class", '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        brand: { sky: "#3386FF", electric: "#3351FF", ink: "#000B14", white: "#FFFFFF" },
        mist: "#F4F8FF", ice: "#DCE8FF",
        ink: { 2: "#0A1622", 3: "#12212F" },
      },
      fontFamily: { sans: ["var(--font-sans)", "Albert Sans", "system-ui", "sans-serif"] },
      borderRadius: { sm: "8px", md: "16px", lg: "24px" },
      boxShadow: {
        card: "0 8px 24px rgba(0,11,20,0.08)",
        glow: "0 0 48px rgba(51,81,255,0.35)",
      },
      backgroundImage: {
        hero: "radial-gradient(60% 60% at 70% 30%, rgba(51,81,255,.85), transparent 70%), radial-gradient(50% 50% at 20% 90%, rgba(51,134,255,.55), transparent 70%)",
        "chart-fill": "linear-gradient(180deg, rgba(51,81,255,.25), rgba(51,81,255,0))",
      },
    },
  },
};
```

### 11.3 JSON tokens (for Figma Tokens, Style Dictionary or React Native)
```json
{
  "color": {
    "brand": { "sky": "#3386FF", "electric": "#3351FF", "ink": "#000B14", "white": "#FFFFFF" },
    "surface": { "mist": "#F4F8FF", "ice": "#DCE8FF", "ink2": "#0A1622", "ink3": "#12212F" }
  },
  "font": { "family": "Albert Sans", "weight": { "regular": 400, "medium": 500, "semibold": 600, "bold": 700, "extrabold": 800 } },
  "radius": { "sm": 8, "md": 16, "lg": 24, "pill": 9999 },
  "space": [4, 8, 12, 16, 24, 32, 48, 64]
}
```

---

## 12. Screen recipes for MarketOracle

| Screen | Brand treatment |
|---|---|
| Splash / loader | Ink background, white "O" with rotating orbit rings, no text |
| Onboarding | Hero gradient + subtle pattern, white `display` headline, pill CTA |
| Dashboard | Bento grid of dark cards: portfolio value (`data-lg`), main chart (house style), watchlist tiles with chevrons |
| Asset detail | Large chart card with drop lines on key events, a "forecast" segment in a **dashed** `brand-sky` line, stats grid below |
| Prediction / signal card | Tag pill ("Signal"), confidence shown as a ring or orbit progress in electric blue, direction chevron |
| Empty state | Small pattern block + a one-line calm message + ghost button |
| Upgrade / paywall | Full hero gradient, pattern edge strip, primary pill CTA |

---

## 13. Developer checklist
- [ ] Albert Sans loaded with `latin-ext`, and Azerbaijani strings render correctly (Ə, İ, ı)
- [ ] Only brand hexes or derived tokens used. No arbitrary blues.
- [ ] Accent text on dark uses `#3386FF`, and on light uses `#3351FF`.
- [ ] All numbers use `tabular-nums`, and every delta has a chevron or a sign.
- [ ] Cards 24px radius, CTAs pill-shaped
- [ ] Charts: straight 2px line, gradient fill, dashed drop lines, no heavy grid
- [ ] Logo from SVG files, with clear space and minimum size respected
- [ ] Dark theme is the default, and the light theme works
- [ ] `prefers-reduced-motion` respected
- [ ] Focus rings visible on every interactive element

## 14. Open questions for the designer
1. Exact vector files for the logo, symbol and pattern tile
2. Is there an official MarketOracle lockup, or is the Oraken mark used alone?
3. Approval for the green and red market-extension colors, or brand-only chevrons?
4. Exact hex values for the gradient glows and the light background (`#F4F8FF` was measured from the images)
5. The board's "Click for more" link points to a fuller Behance case study. Check it for any extra rules (icon style, illustration).
