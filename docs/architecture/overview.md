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
| 1 | **Catalogue**: products, variants, photos | `lib/shop/catalog.ts` (types, helpers), `lib/shop/seed.ts` (test catalogue), table `products` | Works. Products and options are partly in code, partly in the database. |
| 2 | **Configuration model**: the spec of one piece | `lib/mirror.ts`, `lib/shop/pieces.ts` | Works for one piece: mirror, neon, art, wood, wallpaper. Encoded in the page address (URL). Has no version number yet. |
| 3 | **Design document**: a whole saved scene | `lib/design/`, table `designs` | Works: a client saves a design and returns to it, or shares it, through a private link (CON-18, ADR 0001). Earlier versions are not kept yet (CON-215). |
| 4 | **Pricing** | `lib/shop/pricing.ts` (`priceFor`) | Works. The only price function, used by both the page and the server. The server prices every line again when the order is placed. |
| 5 | **3D studio**: scene, rooms, placement, quality | `components/studio/`, `lib/placement.ts`, `lib/deviceTier.ts` | Works for one piece on one wall. Steps quality down on weak phones, and falls back to a flat picture if 3D fails. |
| 6 | **Asset pipeline**: room sets | `scripts/rooms/`, `lib/roomFiles.json` | Works, with a size and draw-call budget checked in `npm run check`. The manifest lists each file with its hash and size; see ADR 0003 and ADR 0015. |
| 7 | **Commerce**: cart, checkout, payments | `app/[lang]/panier`, `app/[lang]/commande/actions.ts` (`placeOrder`), `lib/payments/`, `app/api/cmi` | Works. Writes `shop_orders`. Card (CMI), bank transfer, cash on delivery. |
| 8 | **Atelier operations**: requests to after-sales | `app/admin/(app)/…`, `lib/requests`, `lib/quotes`, `lib/production`, `lib/deliveries`, `lib/invoices`, `lib/aftersales`, `lib/stock`, `lib/visits` | Works. Writes `orders` and everything attached to it. |
| 9 | **Admin and staff logins** | `proxy.ts`, `lib/auth/`, `app/admin/` | Works. Five roles (owner, manager, staff, artisan, accountant), checked by capabilities (`can()`) in the database. A manager must use the authenticator app. |
| 10 | **Platform services** | `lib/ai`, `lib/whatsapp`, `lib/push`, `lib/automations`, `lib/analytics`, `app/api/cron`, Sentry | Works. Each service is off until its key is set. |

## Two kinds of order, bridged

```
Website checkout ─▶ shop_orders  (/admin/commandes) ──convert──▶ orders
Request ─▶ quote ─▶ orders       (/admin/orders) ─▶ production ─▶ delivery ─▶ invoice ─▶ after-sales
```

- A piece bought on the website is stored in `shop_orders`; its money is in centimes (`total_c`, `paid_c`…), like the atelier (ADR 0022).
- Staff turn it into an atelier order with one action (`convert_shop_order`, `lib/admin/convert.ts`). The conversion is safe to repeat: one web order makes at most one atelier order.
- What is still apart:
  - Money taken on the website is not yet in the atelier order's payments (CON-52); the conversion notes it in the order's history.
  - Web orders count in dirhams, atelier orders in centimes (CON-210).
  - A converted order's page for the client still reads the web order only.
- Next: one payments ledger for both, decided in an ADR before CON-52 is built.

## Data

- Supabase Postgres:
  - the schema is built by the migrations in `supabase/migrations/`, applied in name order
  - every table has row-level security, and its policies ship in the same migration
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
- **Scheduled jobs:** GitHub Actions calls `/api/cron` every hour (`.github/workflows/cron.yml`), and Vercel calls it daily as a backup (`vercel.json`). The database can call it every 15 minutes with a one-time ticket (ADR 0038); started by hand, `runbooks/cron.md`.
- **Monitoring:**
  - Sentry for errors
  - Vercel Analytics and Speed Insights
  - PostHog, optional

## Where it is going

The order of work is kept in Linear (initiative "Interya platform") and summed up in `../STATUS.md`. In short:
1. Foundations: docs, tests in CI, measurement, assets out of git.
2. One payments ledger for both kinds of order, and one money unit.
3. Versioned designs.
4. Admin redesign.
5. More 3D: close-up, photo HD, AR, the client's own wall, several pieces, then a room designer.
