# ManishStore design system

All tokens are defined once in [`frontend/src/app/globals.css`](../frontend/src/app/globals.css) (Tailwind v4 `@theme`). Components use tokens only, never raw hex values.

## Principles
- **Quiet canvas, one loud accent.** Warm neutrals carry the page; the signal orange marks primary actions and key moments only.
- **Type does the work.** Large, tight display type for hierarchy, with no decorative gradients or extra ornament.
- **Honest content.** Show discounts, ratings and "best seller" labels only when real data backs them.
- **Restrained motion.** One entrance per element, ease-out-expo, and `prefers-reduced-motion` respected.

## Tokens

| Group | Tokens |
|---|---|
| Neutrals | `ink` #0B0C0F · `ink-soft` · `canvas` #F5F4F0 (page) · `surface` #FFF (cards) · `sunken` · `line` · `line-strong` · `muted` (body copy) · `subtle` (meta) |
| Accent | `signal` #FF5A1F · `signal-hover` · `signal-soft` |
| Status | `success` / `warning` / `danger`, each with a `-soft` background |
| Roles | `contrast` / `contrast-hover` / `on-contrast`: primary buttons and selected controls (flip to light-on-dark in dark mode) · `inverse`: dark bands such as hero, footer and newsletter (dark in both themes, text is always `text-white`) · `scrim`: overlay behind drawers. Use these, not `bg-ink`, for fills |
| Theme | Light and dark. `<html data-theme>` is set before first paint from the saved choice or the OS setting ([`lib/theme.ts`](../frontend/src/lib/theme.ts)); the navbar `ThemeToggle` switches it. Dark values override the same tokens in [`globals.css`](../frontend/src/app/globals.css), so components rarely need `dark:` |
| Type | `font-display` (Inter Tight) for headings and prices; `font-sans` (Inter) for UI and body. Fluid sizes `text-display-xl/lg/md`; utility `eyebrow` for section labels |
| Radius | `rounded-card` 20px · `rounded-pill` · `rounded-xl` for thumbnails |
| Elevation | `shadow-card` (resting) · `shadow-lift` (hover, drawers, toasts) |
| Layout | `container-page` (max 88rem, 20/32/48px gutters) · `section-y` (72px → 112px vertical rhythm) |
| Breakpoints | Tailwind defaults: `sm` 640 · `md` 768 · `lg` 1024 · `xl` 1280 · plus `3xl` 1600 |

## Components (`frontend/src/components/ui`)

| Component | Notes |
|---|---|
| `Button`, `ButtonLink`, `IconButton` | Variants `primary`, `signal`, `secondary`, `ghost`, `inverse`; sizes `sm` 36px, `md` 44px, `lg` 52px. `IconButton` requires an accessible `label`. |
| `Badge` | Tones `neutral`, `signal`, `success`, `warning`, `danger`, `inverse` |
| `Price` | Shows the original price and discount only when `compareAtPrice > price` |
| `Skeleton` | Shimmer placeholder; the parent sets `aria-busy` |
| `EmptyState`, `ErrorState` | Shared by every list and section; `ErrorState` offers retry |
| `SectionBoundary` | Error boundary for one page section (`catchError`) |
| `SectionHeading` | Eyebrow, title, description and optional action; light/dark, left/center |
| Toasts | `useToast()` from `components/providers/toast-provider` |
| `Reveal` | Scroll-in animation; `MotionConfig reducedMotion="user"` is applied globally |
