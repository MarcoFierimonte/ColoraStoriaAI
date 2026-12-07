---
version: "1.0.0"
name: ColoraStoriaAI
colorScheme: light-only
description: "Neo-brutalist design system for an AI-powered coloring book generator. Warm cream canvas, deep navy ink, pastel surfaces, 3px borders, and hard offset shadows. Light-only by design with Forced Colors support."
fonts:
  sans: "Plus Jakarta Sans"
  display: "Plus Jakarta Sans"
  mono: "DM Mono"
---

# ColoraStoriaAI Design System

Single source of truth for visual tokens, component primitives, accessibility guarantees, and UI patterns across `web-app/`.

---

## 1. Visual Identity & Light-Only Policy

ColoraStoriaAI targets families and printable black-and-white A4 coloring sheets (`#000000` line art on `#ffffff` paper). Its tactile **neo-brutalist** aesthetic pairs a warm cream canvas (`#fff8d9`), deep navy ink (`#24284f`), crisp `3px` borders, and hard offset drop shadows (`3px`–`6px`, zero blur).

### Light-Only Strategy
- **Explicit declaration:** `<meta name="color-scheme" content="light" />` in [web-app/index.html](web-app/index.html) and `color-scheme: light;` on `:root` in [web-app/src/styles/theme.css](web-app/src/styles/theme.css) instruct the browser to keep scrollbars, native form controls, and UA surfaces in light mode even when the user's OS prefers dark mode.
- **No dark theme:** Coloring previews and printed paper require high-brightness neutral surfaces; dark-mode inversion would alter line-art contrast perception.
- **High-Contrast / Forced Colors:** `@media (forced-colors: active)` in [web-app/src/styles/main.css](web-app/src/styles/main.css) ensures focus rings (`Highlight`), selected controls, active tab underlines, and disabled states (`GrayText`) remain accessible when Windows High Contrast / Forced Colors Mode removes `box-shadow` and background fills.

---

## 2. Design Tokens (`web-app/src/styles/theme.css`)

All design tokens live on `:root` inside [web-app/src/styles/theme.css](web-app/src/styles/theme.css). Never hardcode hex values, arbitrary z-index layers, or magic layout dimensions in components.

### 2.1 Colors

#### Brand, Surfaces & Inks
| Token | Value | Role | Contrast Check (WCAG 2.1) |
| :--- | :--- | :--- | :--- |
| `--cs-bg` | `#fff8d9` | Page canvas (warm cream) | Primary ink `13.20:1` · Muted `8.02:1` |
| `--cs-surface` | `#ffffff` | Cards, inputs, sheets, modal controls | Primary ink `14.08:1` · Muted `8.56:1` |
| `--cs-sky` | `#e4f3ff` | Subtle info / Admin control surface | Primary ink `12.46:1` · Muted `7.57:1` |
| `--cs-ink` | `#24284f` | Primary text, icons (deep navy) | `>= 7.57:1` on all surfaces |
| `--cs-ink-muted` | `#454a6d` | Secondary / helper text, captions | `8.02:1` on cream · `8.56:1` on white · `4.60:1` on pink (AA pass across all 8 surfaces) |
| `--cs-border` | `#24284f` | Borders, dividers, hard offset shadows | `>= 7.57:1` non-text contrast |

#### Accents & Semantic Tones
| Token | Value | Semantic Role |
| :--- | :--- | :--- |
| `--cs-pink` | `#ffa3c4` | Creative highlight (`.cs-mk`), playful badge/book cover |
| `--cs-pink-strong` | `#c92a63` | `:focus-visible` focus rings (`4.93:1` on cream, `5.26:1` on white, `>= 3.19:1` on yellow/mint/blue/lavender/sky) and footer link hover (`5.26:1`) |
| `--cs-blue` | `#9acfff` | Primary CTA button fill (`UiButton` default), category/info accent |
| `--cs-mint` | `#b4f0cb` | Success, confirmation, active/selected chip/tab, free badges |
| `--cs-yellow` | `#ffe680` | Attention, draft/pending status, warning banner, logo mark |
| `--cs-lavender` | `#d9ccff` | Secondary / upcoming / feedback CTA accent |

#### State Colors
| Token | Value | Role |
| :--- | :--- | :--- |
| `--cs-disabled-bg` | `#e6e6ee` | Disabled button/input/tab background |
| `--cs-disabled-ink` | `#7a7e9e` | Disabled text & icons |
| `--cs-disabled-border` | `#9aa0be` | Disabled border |
| `--cs-danger-bg` | `#ffe4e8` | Error card, invalid input & error toast background |
| `--cs-danger-ink` | `#8f1d2c` | Error text & invalid border (`7.36:1` on `--cs-danger-bg`) |
| `--cs-warn-bg` | `#fff1b8` | Soft warning highlight background |

### 2.2 Typography

Self-hosted `@fontsource/plus-jakarta-sans` and `@fontsource/dm-mono` (`.woff2`) with `font-size-adjust: from-font`, `text-wrap: balance` on headings, `text-wrap: pretty` on body copy, and `.font-mono-num` (`font-variant-numeric: tabular-nums`) for quotas, counts, and telemetry.

| Token | Value | Helper Class | Use |
| :--- | :--- | :--- | :--- |
| `--cs-text-display` | `clamp(1.85rem, 7.8vw, 3.5rem)` | `.cs-text-display` | Hero `<h1>` (`line-height: 1.03`, `tracking: -0.03em`) |
| `--cs-text-h1` | `clamp(1.5rem, 3.2vw, 1.85rem)` | `.cs-text-h1` | Section `<h2>` & modal `<h1>` (`line-height: 1.08`, `tracking: -0.02em`) |
| `--cs-text-h2` | `clamp(1.2rem, 2.2vw, 1.5rem)` | `.cs-text-h2` | Sub-section & CTA card headings (`line-height: 1.12`, `tracking: -0.02em`) |
| `--cs-text-body` | `1rem` | — | Default body copy |
| `--cs-text-sm` | `0.875rem` | — | Labels, controls, meta |
| `--cs-text-xs` | `0.75rem` | — | Captions, footnotes, helper text |
| `--cs-font-sans` | `'Plus Jakarta Sans', system-ui, -apple-system, 'Segoe UI', sans-serif` | — | UI & body text |
| `--cs-font-display` | `'Plus Jakarta Sans', system-ui, -apple-system, 'Segoe UI', sans-serif` | `.font-display` | Headings & brand mark |
| `--cs-font-mono` | `'DM Mono', ui-monospace, SFMono-Regular, Menlo, monospace` | `.font-mono-num`, `code`, `pre` | Invite codes, quotas, costs, code |

### 2.3 Spacing Scale (4px Base, 1:1 with Tailwind v4)

CSS component rules in [main.css](web-app/src/styles/main.css) reference `--cs-space-*`. React templates use Tailwind v4 spacing utilities directly (`p-3`, `gap-2`, `space-y-4`) because Tailwind v4 uses the exact same `4px` (`0.25rem`) scale.

| Token | Value | Tailwind v4 Equivalent |
| :--- | :--- | :--- |
| `--cs-space-1` | `4px` | `*-1` |
| `--cs-space-2` | `8px` | `*-2` |
| `--cs-space-3` | `12px` | `*-3` |
| `--cs-space-4` | `16px` | `*-4` |
| `--cs-space-5` | `20px` | `*-5` |
| `--cs-space-6` | `24px` | `*-6` |
| `--cs-space-8` | `32px` | `*-8` |
| `--cs-space-9` | `36px` | `*-9` |
| `--cs-space-10` | `40px` | `*-10` |
| `--cs-space-12` | `48px` | `*-12` |
| `--cs-space-16` | `64px` | `*-16` |
| `--cs-space-24` | `96px` | `*-24` |

### 2.4 Borders, Radii & Shadows

| Token | Value | Use |
| :--- | :--- | :--- |
| `--cs-border-width-thin` | `2px` | Inputs, selects, textareas, responsive table cards, dividers |
| `--cs-border-width` | `3px` | Buttons, cards, chips, badges, dialogs, category pills |
| `--cs-radius-sm` | `8px` | Compact buttons, badges, inputs, menu items |
| `--cs-radius-btn` | `10px` | Buttons, chips, tabs, logo, toasts |
| `--cs-radius-card` | `14px` | Cards, dropzone, popovers, book covers |
| `--cs-radius-dialog` | `16px` | Modal dialogs |
| `--cs-radius-pill` | `999px` | Small decorative indicators only (`.cs-cat-pill`, `.cs-progress`, `.cs-carousel-dot::before`, step circles) |
| `--cs-shadow-sm` | `3px 3px 0 var(--cs-border)` | Compact buttons, chips, tabs, badges/pills, toasts |
| `--cs-shadow-btn` | `4px 4px 0 var(--cs-border)` | Default buttons (`UiButton`) |
| `--cs-shadow-card` | `5px 5px 0 var(--cs-border)` | Cards (`UiCard`), tiles, dropzone |
| `--cs-shadow-dialog` | `6px 6px 0 var(--cs-border)` | Modal dialogs and popovers |

### 2.5 Icon Sizes (`UiIcon`)

| Token | Value | `UiIcon` `size` prop | Use |
| :--- | :--- | :--- | :--- |
| `--cs-icon-xs` | `14px` | `xs` | Inline badges, copy/status micro-icons |
| `--cs-icon-sm` | `16px` | `sm` *(default)* | Buttons, tabs, category pills, menu items |
| `--cs-icon-md` | `20px` | `md` | Carousel arrows, close buttons, star ratings |
| `--cs-icon-lg` | `24px` | `lg` | Dropzone hero icon, empty-state icons |

### 2.6 Motion

All transitions honor `@media (prefers-reduced-motion: reduce)` (`0.01ms` on interactive controls; slowed `.cs-spin` and indeterminate `<progress>` so active work stays visible). Hover transitions are gated behind `@media (hover: hover)` so touch taps never leave sticky hover states.

| Token | Value | Use |
| :--- | :--- | :--- |
| `--cs-duration-fast` | `80ms` | Button, chip, tab, input, rating press/hover transitions |
| `--cs-duration-normal` | `160ms` | Toast fade, carousel dot expansion, dropzone highlight |
| `--cs-duration-slow` | `300ms` | Large layout / modal transitions |
| `--cs-duration-book` | `340ms` | Animated free-book `<dialog>` entry/exit |
| `--cs-easing-standard` | `ease` | Tactile press/hover feedback |
| `--cs-easing-emphasized` | `cubic-bezier(0.22, 1, 0.36, 1)` | Book-opening reveal & top-layer motion |

### 2.7 Z-Index & Native Top Layer

Native `<dialog>.showModal()` and `[popover]` promote overlays into the browser **Top Layer** above every document `z-index`. The `--cs-z-*` scale governs non-top-layer stacking and unsupported-popover fixed fallbacks.

| Token | Value | Use |
| :--- | :--- | :--- |
| `--cs-z-base` | `1` | Sticky first column in `.cs-responsive-table` |
| `--cs-z-table-sticky` | `2` | Sticky `<thead>` and mobile row header in `.cs-responsive-table` |
| `--cs-z-sticky-local` | `10` | Sticky `.cs-dialog-head` inside scrollable dialogs |
| `--cs-z-book-cover` | `20` | 3D opening cover leaf inside `.cs-book-dialog` |
| `--cs-z-navbar` | `30` | Sticky site header (`.cs-navbar`) |
| `--cs-z-popover` | `40` | Fixed fallback positioning when CSS Anchor Positioning is unsupported |
| `--cs-z-toast` | `50` | Top-layer / fallback `.cs-toast` notifications |

### 2.8 Layout & Breakpoints

| Token | Value | Use |
| :--- | :--- | :--- |
| `--cs-container-max` | `1120px` | Public landing & legal page max width (`.cs-wrap`) |
| `--cs-container-admin-max` | `1220px` | Admin console max width (`.cs-wrap-admin`) |
| `--cs-sheet-preview-height` | `clamp(210px, 30dvh, 320px)` | Idle A4 sheet preview height on mobile before generation (`.cs-sheet-preview-idle`) |
| `--cs-bp-sm` | `600px` | Mobile full-screen dialog threshold (`@media (max-width: 600px)`) |
| `--cs-bp-md` | `900px` | Desktop 2-column Hero grid (`@media (min-width: 900px)`) |
| `--cs-bp-lg` | `1200px` | Wide container upper bound |

Container query threshold: `.cs-table-wrap` switches `.cs-responsive-table` into stacked card rows at `@container (width < 680px)`.

---

## 3. UI Component Library (`web-app/src/components/ui/`)

All reusable primitives live in `web-app/src/components/ui/` and are re-exported from [web-app/src/components/ui/index.ts](web-app/src/components/ui/index.ts). Variants and overrides use `data-*` attributes matched with `:where(...)` inside `@layer components` — never `!important`.

### 3.1 Inventory & Props

| Primitive | Props / Variants | Role |
| :--- | :--- | :--- |
| **`UiButton`** | `variant`: `primary \| secondary \| mint \| yellow` · `size`: `default (50px) \| compact (44px) \| sm (38px / 44px touch)` · `loading?: boolean` | Primary & secondary actions with tactile offset shadow and built-in spinner (`aria-busy="true"`). |
| **`UiFileButton`** | `variant`, `size`, `disabled`, `accept`, `onFileSelect` | Styled `<label>` wrapping visually hidden `<input type="file">`. |
| **`UiCard`** | `tone`: `surface \| yellow \| pink \| mint \| lavender \| sky \| danger` · `padding`: `default \| compact \| relaxed \| none` · `elevation`: `default \| sm \| flat \| dashed` | Neo-brutalist container & inline status/alert callout. |
| **`UiChip`** | `pressed?: boolean`, `centered?: boolean`, `subtitle?: string`, `disabled?: boolean` | Pressable toggle option (`aria-pressed`) for modes, ages, PDF layouts, and admin choices. |
| **`UiBadge`** | `tone`: `yellow \| mint \| pink \| lavender \| blue \| white` · `size`: `default \| md` | Compact non-interactive status or metadata label. |
| **`UiInput`** | `controlSize`: `default \| sm \| lg` · `invalid?: boolean` · `mono?: boolean` | Single-line text/number input (`>= 16px` font-size on touch to prevent iOS zoom). |
| **`UiSelect`** | `controlSize`: `default \| sm \| lg` · `invalid?: boolean` | Native `<select>` styled to match `UiInput`. |
| **`UiTextarea`** | `autoGrow?: boolean` *(default `true`)* · `invalid?: boolean` | Multi-line textarea using `field-sizing: content` (`3lh`–`10lh`) when `autoGrow` is enabled. |
| **`UiTabs`** | `items`, `activeId`, `onChange`, `ariaLabel`, `idPrefix`, `activationMode`: `manual \| automatic` | Single-row scrollable WAI-ARIA `tablist` with roving `tabIndex`, `ArrowLeft`/`ArrowRight`/`Home`/`End` navigation, and non-color `::after` border indicator (no `aria-controls`). |
| **`UiIcon`** | `icon: LucideIcon` · `size`: `xs \| sm \| md \| lg` · `label?: string` | Tree-shakeable Lucide wrapper using `--cs-icon-*` tokens and `aria-hidden="true"` when decorative. |
| **`ModalDialog`** | `open`, `title`, `size`: `default (480px) \| examples (520px) \| wide (820px)`, `titleAs`, `closedByMode` | Native Top-Layer `<dialog>` (`showModal()`, `overscroll-behavior: contain`, mobile full-screen sheet `<= 600px`). |
| **`UiToast`** | `message`, `variant`: `warning \| info \| success \| error`, `onDismiss` | Top-Layer `popover="manual"` notification with semantic icon, dismiss control (`popoverTargetAction="hide"`), and `transition-behavior: allow-discrete`. |

### 3.2 Component State Matrix

| Component | Default | Hover (`@media (hover: hover)`) | Pressed / Active | Focus-Visible | Disabled | Loading / Invalid / Selected |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`UiButton`** | Pastel fill + `--cs-shadow-btn` | `color-mix(in oklab, ...)` tint + subtle `-1px` lift *(if motion allowed)* | `translate: 4px 4px` (`3px` on `sm`) + `box-shadow: none` | `3px solid var(--cs-pink-strong)`, `3px` offset (`Highlight` in Forced Colors) | `--cs-disabled-bg/ink/border`, `shadow: none`, `not-allowed` | `loading`: auto-disabled, `aria-busy="true"`, `data-loading="true"`, spinning `Loader2` |
| **`UiChip`** | `--cs-surface` + `--cs-shadow-sm` | `--cs-bg` when not pressed | — | `3px solid var(--cs-pink-strong)`, `3px` offset | `--cs-disabled-bg/ink/border`, `shadow: none` | `pressed`: `--cs-mint`, `translate: 3px 3px`, `shadow: none` (`Highlight` border in Forced Colors) |
| **`UiCard`** | `--cs-surface` + `--cs-shadow-card` | Non-interactive | Non-interactive | Non-interactive | — | `data-tone` sets surface/danger ink; `data-padding` & `data-elevation` adjust spacing/border/shadow |
| **`UiBadge`** | `--cs-yellow`, `3px` border | Non-interactive | Non-interactive | Non-interactive | — | `tone` swaps fill; `size="md"` increases padding |
| **`UiInput` / `UiSelect` / `UiTextarea`** | `--cs-surface`, `2px` border (`3px` on `lg`) | Warm cream tint (`45%` `--cs-bg`) | Native caret / picker | `3px solid var(--cs-pink-strong)`, `2px` offset | `--cs-disabled-bg/ink/border`, `not-allowed` | `invalid` / `:user-invalid`: `--cs-danger-ink` border + `--cs-danger-bg` fill |
| **`UiTabs`** | `--cs-surface` + `--cs-shadow-sm`, `44px` min-height | `--cs-yellow` when unselected | Selected state on click | `3px solid var(--cs-pink-strong)`, `2px` offset | `--cs-disabled-bg/ink/border`, `shadow: none` | `aria-selected="true"`: `--cs-mint`, `translate: 2px 2px`, `::after` `4px` border underline |
| **`ModalDialog`** | Centered modal (`<= 600px`: full-screen sheet) | Close btn retains default surface | Close btn `translate: 3px 3px` | Close btn `3px` `--cs-pink-strong` | — | `:modal` backdrop `rgba(36,40,79,0.45)`, `overscroll-behavior: contain` |
| **`UiToast`** | Hidden until `message` non-null | Dismiss btn native hover | — | Dismiss btn `3px` `--cs-pink-strong` | — | `variant`: `warning` (yellow/`AlertTriangle`), `info` (sky/`Info`), `success` (mint/`CheckCircle2`), `error` (danger/`AlertCircle` + `alert`) |

---

## 4. Do's & Don'ts

### Do
- Use `--cs-*` tokens in CSS and existing UI primitives (`UiButton`, `UiCard`, `UiChip`, `UiBadge`, `UiInput`, `UiSelect`, `UiTextarea`, `UiTabs`, `UiIcon`, `ModalDialog`, `UiToast`) instead of ad-hoc inline styles.
- Use `data-*` attributes paired with `:where(...)` inside `@layer components` when adding variants so Tailwind v4 utility classes override cleanly without `!important`.
- Gate hover effects with `@media (hover: hover)` and animations with `@media (prefers-reduced-motion: no-preference)`.
- Use `color-mix(in oklab, ...)` when tinting or shading tokens (never `in oklch` with neutrals, avoiding Chromium's low-chroma hue bug).
- Keep non-color cues alongside color (icons on toasts, `::after` border underline on selected tabs, labels on errors).
- Maintain touch targets `>= 44px` (`--cs-input` grows to `48px` with `>= 16px` font-size under `@media (pointer: coarse)`).

### Don't
- **Never** add Tailwind `!important` prefixes (`!p-*`, `!bg-*`, `!text-*`, `!shadow-*`, `!border-*`) in `web-app/src/`.
- **Never** add a dark theme or override `color-scheme: light` (light-only by design; maintain `@media (forced-colors: active)` instead).
- **Never** use pure black (`#000000`) for UI ink or borders — use `--cs-ink` / `--cs-border` (`#24284f`). Save `#000000` strictly for generated printable coloring line art.
- **Never** use `--cs-radius-pill` (`999px`) on buttons, cards, badges, chips, inputs, or dialogs — reserve `999px` for small decorative elements (`.cs-cat-pill`, `.cs-progress`, `.cs-carousel-dot::before`, step numbers).
- **Never** introduce unapproved chromatic hues (e.g., orange, bright red, teal) outside the defined palette or apply atmospheric gradients to flat neo-brutalist surfaces.
- **Never** ship unused speculatively built primitives (`Avatar`, `Tooltip`, `Dropdown`) or external polyfill bloat unless a concrete feature requires them.
