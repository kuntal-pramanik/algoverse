---
paths:
  - 'src/**/*.html'
  - 'src/**/*.scss'
  - 'src/styles.css'
---

# Styling

- Tailwind CSS v4 (`@import 'tailwindcss'` in `src/styles.css`). Design tokens are declared in the
  `@theme` block there (`--color-ink-*`, `--color-brand-*`, fonts) – use those utilities
  (`bg-ink-900`, `text-brand-300`, `font-mono`) instead of arbitrary hex values.
- Dark theme is the default; light theme is toggled via the `light` class on `<html>` (ThemeService).
  Use the theme variables (`--bg`, `--surface`, `--surface-raised`, `--surface-hover`, `--border`,
  `--border-strong`, `--text`, `--text-muted`, `--text-dim`, `--primary`, `--primary-soft`,
  `--shadow-sm`, `--shadow-md`, `--ring`) so both themes stay correct – never hard-code hex colours.
  Surfaces use `.panel` / `.panel-strong`; buttons `.btn`, `.btn-primary`, `.btn-ghost`; inputs `.field`;
  category tints `.cat-glyph` with `[style.--acc]`.
- Look: professional and restrained. One brand colour (indigo), neutral slate surfaces, subtle
  vertical gradients only (≤ ~8% tonal shift), soft 1–3px glows at most, no rainbow/multi-hue
  gradients, no emoji icons (use inline SVG line icons).
- Component `.scss` files only for things utilities can't express (keyframes, SVG styling, complex
  transitions). Do not use `@apply` in component styles.
- Visual-state colours: `vs-default | vs-active | vs-compare | vs-swap | vs-sorted | vs-pivot |
vs-visited | vs-path | vs-found | vs-muted | vs-new | vs-removed | vs-frontier` (global classes
  exposing `--vs-fill` / `--vs-stroke` / `--vs-text`).
- Every new token needs values that work in `high-contrast` (dark and light), and every new visual state
  an entry in the `color-safe` block of `src/styles.css`.
- Layouts must work from 360 px wide upwards; canvases scroll horizontally instead of overflowing.

## Premium surfaces, tooltips & toasts

- Cards use `.panel` (faint top sheen + inner highlight + layered shadow). Floating chrome and
  overlays (top bar, sidebar, flyouts, command palette, toasts, tooltips) use `.glass`
  (`--glass-bg`/`--glass-strong`, blur + saturate). Shadows: `--shadow-sm` (rest), `--shadow-md`
  (hover/raised), `--shadow-lg` (overlays). Gradients stay tonal (sheen / one hue fading out).
- Dropdowns: always `ui/select` (`<dropdown label="…" [options]="…" [value]="…" (valueChange)="…" />`),
  never a native `<select>`. Options are `SelectOption<T>` (`value`, `label`, optional `hint`).
- Brand: `ui/logo` (`<logo [wordmark]="…" />`); favicon is `public/favicon.svg` (same mark).
- Tooltips: `ui/tooltip` directive – `tooltip="Label" tooltipHint="Ctrl K" tooltipPlacement="right"`.
  Use it on every icon-only button instead of the native `title` attribute.
- Toasts: inject `SnackbarService` (`core/services/snackbar.ts`) and call `show / success / error`
  for transient confirmations (copied, saved, switched, finished). Keep validation errors inline
  next to the field (`.text-danger`), not in toasts.
- Sidebar: categories start collapsed (the active one auto-expands); `LayoutPrefs` persists the
  desktop icon-rail mode (`Ctrl+B`), where category icons open flyouts.

## Small screens

Check every new page at 360, 486 and 700 px (phones are the most common way a layout breaks):

- The canvas of `visualizer-template` is a size container. `array-cells` and `matrix-grid` shrink to it
  (`100cqi`) and scroll only below a readable size; give grids without text `[fit]="true"`.
- `graph-canvas` scrolls sideways on phones instead of shrinking its labels, and follows the active node.
  Own SVG drawings need larger label sizes below 640 px.
- Text next to other things needs a layout for narrow widths: never rely on wrapping in a box of fixed
  height.
- Do not name a class like a Tailwind utility (`ring`, `table`, `shadow`…): the utility applies as well.
