# Architecture overview

How the system is built, in one page. For the reasons behind specific choices, see `decisions/`.

## The client's journey

```
Discover ──▶ Explore ──▶ Configure ──▶ Visualize ──▶ Purchase ──▶ Fulfill
catalogue    product      3D studio     studio,       cart,        atelier order:
journal      page,        (spec of      picture       checkout,    production, delivery,
our work     rooms        the piece)    export        payment      invoice, after-sales
```

A client can also skip the shop entirely: a request (contact form, studio, WhatsApp, phone) becomes a quote, then an atelier order.

## The ten systems

| # | System | Where in the code | State today |
|---|---|---|---|
| 1 | **Catalogue**: products, variants, photos | `lib/shop/catalog.ts`, table `products` | Works. Products and options are partly in code, partly in the database. |
| 2 | **Configuration model**: the spec of one piece | `lib/mirror.ts`, `lib/shop/pieces.ts` | Works for one piece: mirror, neon, art, wood, wallpaper. Encoded in the page address (URL). Has no version number yet. |
| 3 | **Design document**: a whole saved scene | not built | Planned. See ADR 0001 and `../3d/platform.md`. |
| 4 | **Pricing** | `lib/shop/pricing.ts` (`priceFor`) | Works. The only price function, used by both the page and the server. The server prices every line again when the order is placed. |
| 5 | **3D studio**: scene, rooms, placement, quality | `components/studio/`, `lib/placement.ts`, `lib/deviceTier.ts` | Works for one piece on one wall. Steps quality down on weak phones, and falls back to a flat picture if 3D fails. |
| 6 | **Asset pipeline**: room sets | `scripts/rooms/`, `public/rooms/` | Works, with a size budget checked in `npm run check`. Files are committed to git; see ADR 0003. |
| 7 | **Commerce**: cart, checkout, payments | `app/[lang]/panier`, `app/[lang]/commande/actions.ts` (`placeOrder`), `lib/payments/`, `app/api/cmi` | Works. Writes `shop_orders`. Card (CMI), bank transfer, cash on delivery. |
| 8 | **Atelier operations**: requests to after-sales | `app/admin/(app)/…`, `lib/requests`, `lib/quotes`, `lib/production`, `lib/deliveries`, `lib/invoices`, `lib/aftersales`, `lib/stock`, `lib/visits` | Works. Writes `orders` and everything attached to it. |
| 9 | **Admin and staff logins** | `proxy.ts`, `lib/auth/`, `app/admin/` | Works. Roles manager and staff; a manager must use the authenticator app. Admin v2 (five roles) is on a frozen branch. |
| 10 | **Platform services** | `lib/ai`, `lib/whatsapp`, `lib/push`, `lib/automations`, `lib/analytics`, `app/api/cron`, Sentry | Works. Each service is off until its key is set. |

## The biggest gap: two kinds of order

```
Website checkout ─▶ shop_orders  (/admin/commandes)      ✗ no link ✗
Request ─▶ quote ─▶ orders       (/admin/orders) ─▶ production ─▶ delivery ─▶ invoice ─▶ after-sales
```

- A piece bought on the website is stored in `shop_orders`.
  - Each line is JSON.
  - A studio piece is kept as its page address: `config.query`, at most 600 characters (`lib/shop/order.ts`).
  - There is no link to the `clients` table.
- To make it, deliver it and invoice it, someone has to enter it again by hand as an atelier order.
- ADR 0002 proposes a "convert to atelier order" action.

## Data

- Supabase Postgres:
  - 32 migrations in `supabase/migrations/`
  - about 51 tables, every one with row-level security
- Types are generated into `lib/db/types.ts` (`npm run db:types`).
- Files (photos, signatures, uploads) live in Supabase Storage. An hourly sweep deletes uploads that nothing points to.
- Clients have no accounts. They reach their order through private token links (`suivi/<token>`, `payer/<token>`).

## Where it runs

- **Vercel, region dub1.**
  - Production follows `main`.
  - Every branch gets a preview.
- **Supabase:**
  - "Interya" (live) for production
  - "interya-demo" for the owner's demo (out of step with `main`: CON-54)
- **Scheduled jobs:** GitHub Actions calls `/api/cron` every hour (`.github/workflows/cron.yml`), and Vercel calls it daily as a backup (`vercel.json`).
- **Monitoring:**
  - Sentry for errors
  - Vercel Analytics and Speed Insights
  - PostHog, optional

## Where it is going

The order of work is kept in Linear (initiative "Interya platform") and summed up in `../STATUS.md`. In short:
1. Foundations: docs, tests in CI, measurement, assets out of git.
2. Bridge the two kinds of order.
3. Saved, versioned designs.
4. Admin v2.
5. More 3D: close-up, photo HD, AR, the client's own wall, several pieces, then a room designer.
