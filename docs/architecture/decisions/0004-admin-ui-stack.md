# 0004. Admin UI on Tailwind 4, Astryx, Bklit and motion

- Status: Accepted
- Date: 2026-12-03
- Decided by: the owner (asked for Astryx, Bklit, Tailwind and animation by name on 2026-12-03; this counts as the yes for "adding a heavy dependency")
- Linear: CON-39 (foundation), CON-40 to CON-43 (areas)

## Context

The owner finds the admin ugly and hard to use. The audit in `docs/specs/2026-12-03-admin-redesign.md` backs this up: no primary button on any page, the record state hidden in a side select, two "Demandes" and two "Commandes", no search or filters on long lists, hand-drawn charts with no hover.

Today the admin is styled by two hand-written files, `app/admin/tokens.css` and `app/admin/admin.css` (about 900 lines), plus inline styles. Every new screen re-invents buttons, lists and sheets. The redesign rebuilds every page, so the styling method has to be chosen before the first page.

The admin has its own root layout (`app/admin/layout.tsx`; there is no `app/layout.tsx`), so anything it imports reaches admin pages only.

## Options

1. **Keep hand-written CSS.** Good: no new dependency. Bad: every component built from zero; the owner rejected it.
2. **Tailwind 4 + Astryx components + Bklit charts + motion, admin only.** Good: a full component set (AppShell, CommandPalette, BottomSheet, Toast, Table…) with keyboard and screen-reader work done, charts with hover and enter animations, utilities for layout. Bad: four new runtime packages and a theme build step.
3. **Tailwind + shadcn/ui only.** Good: popular. Bad: not what the owner asked for; we would still copy and own every component.

## Decision

Option 2, for the admin only. The public site keeps its own CSS and loads none of this.

- `app/admin/astryx.css` is the first stylesheet the admin layout imports. It declares the cascade layer order Astryx documents for Tailwind (`reset, theme, base, astryx-base, astryx-theme, components, utilities`), so a Tailwind class can override an Astryx style. Tailwind scans admin code only (`source(none)` plus `@source` for `app/admin`, `components/admin`, `lib/admin`).
- The theme is Astryx's neutral theme with Interya's palette: source `lib/admin/astryx/interya.ts`, built files in `lib/admin/astryx/built/` (`npm run admin:theme`). Built, not runtime, so styles are there on first paint. `npm run check` fails if the built files are stale.
- Dark mode keeps the existing `adm-theme` cookie. The layout already writes `<html data-theme>`, which the built theme reads, and passes the same value to Astryx `Theme mode`.
- The UI font stays Manrope (`--font-text`); Astryx's Figtree is not loaded.
- Bklit charts come from the shadcn registry `@bklit` in `components.json`. They are copied into the repo as source when the dashboard is rebuilt (CON-40). A dry run of the five charts we need adds `clsx`, `tailwind-merge`, `d3-array`, `d3-scale`, `d3-shape` and `@number-flow/react`, and about 115 source files.
- `motion` drives micro-animations: under 250 ms, and none at all under `prefers-reduced-motion`.

Versions installed: `@astryxdesign/core` and `@astryxdesign/theme-neutral` 0.7.17 (with `@stylexjs/stylex` as their peer), `@astryxdesign/cli` 0.7.17 (dev), `tailwindcss` and `@tailwindcss/postcss` 4.3.5 (dev), `motion` 14.14.

## Consequences

- Easier: each area PR composes ready components instead of writing CSS; one theme file changes the whole admin.
- Harder: Astryx is 0.x, so upgrades can break. After an upgrade, run `npm run admin:theme` and the admin e2e tests. Do not run `npx astryx init`; it writes rules into `AGENTS.md`/`CLAUDE.md`.
- Tailwind's preflight and Astryx's reset now apply under the old admin CSS. Old screens shift slightly: links in lists lose their underline, and chip text goes from 16 to 14 px. Each area PR replaces those screens.
- `admin.css` and the admin part of `tokens.css` shrink area by area and are deleted when the last area moves (CON-43).
- To undo: remove the `astryx.css` import and `AdminProviders` from `app/admin/layout.tsx`, delete `postcss.config.mjs`, `components.json` and `lib/admin/astryx/`, and uninstall the packages. Pages built on Astryx would need rewriting, so undoing gets more expensive with each area shipped.
