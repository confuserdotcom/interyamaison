# 0016. The admin takes the look of Shopify's admin (Polaris), on our own kit

- Status: Accepted (2026-12-15, built in CON-189)
- Date: 2026-12-15
- Decided by: the owner asked for an admin that "feels like Shopify"; Claude (Opus 5.5) chose how. It changes no price, no data and adds no dependency.
- Linear: CON-189 (slice 0). Slices CON-181 to CON-187 build on it. Spec: `docs/specs/2026-12-15-admin-ux-review.md`.
- Amends: `docs/ADMIN-DESIGN.md` §2.3 (radius and elevation) and ADR 0011 (the frame colours).

## Context

- The owner wants the admin to feel like Shopify's admin: a calm grey frame, white cards, the open page easy to spot, nothing spilling out of its card.
- Shopify's design system, Polaris, ships as React (deprecated) or as web components that run only inside Shopify apps. Adding it would give the admin a second design system next to Astryx (ADR 0004).
- The admin works: data layer, server actions, row-level security, pricing and about 60 e2e scripts. The problems are visual and sit in the theme, the shell and about 15 kit components.

## Decision

1. **Copy the look, not the package.** Polaris values go into the Astryx theme (`lib/admin/astryx/interya.ts`, rebuilt with `npm run admin:theme`) and the legacy mirror (`app/admin/tokens.css`). No new dependency.
2. **Three surfaces, back to front** (light / dark):
   - frame (top bar and sidebar): `--a-chrome` `#ebebeb` / `#111111`;
   - canvas the page sits on: `#f1f1f1` / `#161616`;
   - cards: `#ffffff` / `#1f1f1f`, border `#e3e3e3`.
   On desktop the frame is one surface: the top bar and sidebar lose their lines, and the canvas tucks under them with one rounded corner and a 1 px inset edge.
3. **Cards keep their 1 px line and gain a 1 px bottom shadow** (`--shadow-card`). Windows high contrast drops shadows but keeps borders, so the line stays.
4. **Radius: 8 px for controls, 12 px for cards and containers** (was 6 and 10).
5. **The open page's sidebar entry is a small white card** (`--shadow-nav-current`), so "where am I" reads at a glance.
6. **Type stays the device's own font** (ADR 0011). Polaris uses Inter; a web font costs a download for a look most people would not notice.
7. **Phone record progress is one line and a bar**, not four squeezed labels: "Étape 2 sur 4 · Devis" and "Suite : Commande" (`StatusStepper`, `lib/admin/ui/steps.ts` `stepSummary`).
8. **The whole sidebar section title folds its section** (CON-134), not only its chevron.

## Consequences

- Every slice after this one inherits the frame and the card look. New cards use `shadow-[var(--shadow-card)]` with their border.
- Screens still on `shared.css` pick up the colours through `tokens.css`, so old and new screens match while slices land.
- The Next dev badge is turned off (`devIndicators: false` in `next.config.ts`, dev only). Bottom-left it covered the sidebar's collapse control, bottom-right the phone tab bar's "Plus". Build errors still show their overlay.
- `ChoiceCards` radios are controlled only when the page passes `onChange`; otherwise `value` is the starting choice (`defaultChecked`). A locked `checked` made the journal status, the cancel outcome and the invoice scope unclickable.
- Undoing it is a theme change: revert the token values and the frame block in `app/admin/astryx.css`.
