# 0011. The admin is black and white, the brand stays on the public site

- Status: Accepted
- Date: 2026-12-10
- Decided by: the owner (asked for a neutral black and white admin, light and dark)
- Linear: CON-104

## Context

The admin carried the shop's brand: a brass accent (`#9C7340` / `#C9A06A`) on links, the selected
nav row and focus, warm greys on every surface (`#F6F6F4`, `#2B211C`, `#161311`), Manrope as its
text face and Bodoni for the wordmark. It lived in two places: the old screens' `--a-*` tokens in
`app/admin/tokens.css`, and the Astryx theme in `lib/admin/astryx/interya.ts` (ADR 0004).

The admin is a work tool. The brass competed with the state colours (late, waiting, paid), which
are the loudest things a screen should show (`docs/ADMIN-DESIGN.md`, principle 1), and the warm
tint read as a second brand next to Astryx's neutral components.

## Options

1. **Keep the brand in the admin.** Good: one look across shop and admin. Bad: brass fights the
   status colours; every new Astryx component needs a warm override.
2. **Neutral black and white, the brand only on the public site.** Good: state stands out; Astryx
   components look right as shipped; one less font to download in the admin. Bad: the admin no
   longer looks like the shop.

## Decision

Option 2. The admin uses pure greys (`#171717` ink on `#F7F7F7` / `#FFFFFF`, `#F2F2F2` on
`#111111` / `#1A1A1A` in dark), ink as the accent (selected row, primary button, focus), and the
device's own UI font. Status colours (ok, warn, bad, info, practice) are unchanged. The public
site (`app/(site)`, `lib/fonts.ts` `display` and `text`) is untouched.

## Consequences

- Both layers agree: `tokens.css` and `interya.ts` carry the same greys; `npm run admin:theme`
  rebuilds the Astryx CSS.
- Contrast stays above the targets: ink 15.7, secondary 6.9, meta 5.0 on the light muted surface;
  14.0, 9.0, 6.2 on the dark one.
- The `--a-brass*` token names stay (now ink values) so no component changed; renaming them is a
  later clean-up.
- `app/fonts/manrope-latin.woff2` was no longer used anywhere and is deleted (owner's yes, 2026-12-10). The PDFs keep their own Manrope files (`lib/pdf/register.ts`).
- To undo: restore the brass and warm values in the two files above and the Manrope import in
  `app/admin/layout.tsx`.
