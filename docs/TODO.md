# Later

Work agreed on but not scheduled yet. Newest first.

## Dashboard and graphs with Bklit (asked 2026-12-02, not now)

Redo the admin charts (`app/admin/(app)/dashboard/Charts.tsx`, reports, site
analytics) with [Bklit UI](https://bklit.com), a chart component library.

What Bklit is, read on bklit.com and github.com/bklit/bklit-ui:

- React chart components built on d3 and Motion, styled with Tailwind 4.
- MIT licence for the components. Bklit Studio, the chart playground, is not
  open source.
- Not an npm package: each chart is copied into the project by the shadcn CLI,
  e.g. `npx shadcn@latest add @bklit/area-chart`, then edited like our own code.

What it needs here first:

- The site has no Tailwind and no shadcn (plain CSS in `app/admin/admin.css`).
  Plan: add Tailwind 4 and a `components.json` scoped to the admin only, so the
  public pages and their CSS are not touched; check the bundle stays out of
  public routes.
- Map the admin colours (brass, ink, cream) onto Bklit's CSS variables, light
  and dark.
- Keep what the current charts do: text alternative for each chart, 44px
  targets on phone, no sideways scroll at 390px.
- Charts to move: revenue by month, requests by source, conversion funnel,
  orders by status, production load, analytics traffic.
