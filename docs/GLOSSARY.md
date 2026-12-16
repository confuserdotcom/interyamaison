# Glossary

The words used in the code, the admin and these docs. The French word is given where the admin or the code uses it.

## The business

| Word | Meaning |
|---|---|
| Atelier | The workshop in Oujda where pieces are made. Also the admin the workshop runs on. |
| Piece | One thing the atelier makes: a mirror, an LED neon, a wood wall, a wallpaper, a piece of art. |
| Made to measure (sur mesure) | A piece made to the client's sizes, not taken from the catalogue. |
| Request (demande) | A client asks for something: through the contact form, the 3D studio, WhatsApp or the phone. The start of the atelier's flow. |
| Quote (devis) | The atelier's priced offer for a request. It can have several versions. |
| Deposit (acompte) | The part paid before production starts. The balance (solde) is paid later. |
| Cash on delivery (paiement à la livraison) | The client pays the driver when the piece arrives. |
| Order (commande) | Two different things in the code; see "Two kinds of order" below. |
| Production | The workshop steps for an order (cut, frame, finish and so on). Staff tick them on the order page. |
| Delivery (livraison) | A trip that takes one or more ready orders to clients. |
| Measure visit (visite) | Someone from the atelier goes to the client's home to take the wall's sizes. |
| Invoice (facture) | The legal bill for an order. |
| After-sales (SAV, service après-vente) | A case opened after delivery: a repair, a complaint, a return. |
| Client link (lien client, `suivi/<token>`) | A private page where the client follows their order without an account. |
| Pay link (lien de paiement, `payer/<token>`) | A private page where the client pays by card. |
| CMI | The Moroccan card payment gateway. |
| Riad | A traditional Moroccan house with an inner courtyard. Also one of the studio's room styles. |

## Two kinds of order

| Name in code | Admin page | What it is |
|---|---|---|
| `shop_orders` | `/admin/orders?source=site` (one order: `/admin/commandes/<ref>`) | An order placed on the website, through the cart and checkout. |
| `orders` | `/admin/orders` | An atelier order: it comes from a quote and goes through production, delivery, invoice and after-sales. |

Today nothing turns a `shop_orders` row into an `orders` row. See `architecture/decisions/0002-shop-orders-bridge.md`.

## The 3D studio

| Word | Meaning |
|---|---|
| Studio (configurateur, `/creer`, `/pieces/<room>`) | The 3D page where a client places a piece on a wall and changes it. |
| Spec | The full description of one piece: its kind, sizes, shape, finish, options. `MirrorSpec`, `PieceSpec`. |
| Room | One of the studio's rooms (living room, bathroom, bedroom and so on). |
| Style | The look of a room, e.g. moderne or riad. Each room has a set per style. |
| Décor level | How furnished the room is, from bare to "lived-in". |
| Room set | The furniture of one room in one style, as a 3D file (`<room>.glb`), kept in the `room-sets` storage bucket (`lib/roomFiles.json`). |
| GLB | A 3D file format (binary glTF). |
| Lite set | A lighter room set for weak phones: smaller textures, fewer triangles. |
| Probe (`-probe.hdr`) | A 360° picture of the light from where the mirror hangs, so the reflection looks right. |
| Tier | How strong the device is: 0 (weak), 1, 2 (strong). The studio picks quality from it. `lib/deviceTier.ts`. |
| Budget | The most a room set may weigh in download: 5 MB full, 1.5 MB lite. `scripts/rooms/budget.mjs`. |
| Bake | Computing shadows and light once in Blender, and storing them in the file, so the phone does not have to. |
| Flat view | The 2D picture shown when the phone's 3D fails. |
| Design document | Planned: a saved, versioned description of a whole studio scene. See `3d/platform.md`. |

## The tools

| Word | Meaning |
|---|---|
| Supabase | The database (Postgres), logins and file storage. |
| RLS (row-level security) | Database rules that decide who may read or change each row. Every table has them. |
| Migration | A file in `supabase/migrations/` that changes the database's shape. |
| Vercel | Where the site runs. Preview = a test copy per branch; Production = the live site. |
| Sentry | Catches errors from the live site. |
| e2e test | A script that drives a real Chrome through the site like a person would. In `scripts/e2e/`. |
| CI | The checks GitHub runs on every pull request. `.github/workflows/ci.yml`. |
| ADR | Architecture decision record: one page explaining a decision that is hard to undo. |
| Linear | Where the work is tracked, as issues inside projects. |
| PR (pull request) | A proposed change, reviewed before it goes into `main`. |
| `main` | The branch that is live. Nothing goes in without the owner. |
| AAL2 / MFA | A login with a second step (the authenticator app). Managers must use it. |
