# Interya shop: what was built, and what to fill in

The catalogue, prices, reviews, bank details and delivery prices in the code are **test data**.
The site works with them today. Replace them from the admin once the owner sends the real values.

## Buying path

1. A shopper starts from one of three places:
   - **Catalogue** (`/fr/catalogue`): exact prices, filtered by family, room and budget.
   - **Créer** (`/fr/creer`): the 3D studio for mirrors, neon, art, wood walls and wallpaper, with a live price estimate.
   - **J'ai une photo** (`/fr/photo`): the AI reads the picture and rebuilds it in the 3D studio.
2. The product page shows the price, sizes, finishes, delivery, payment, guarantee and callback promise, all next to the buy button.
3. **Commander**: name, phone, city and address, then a delivery zone and a payment method. No account is needed.
4. The confirmation page shows the order number, how to pay for the chosen method, and a WhatsApp message to send that is already written.
5. The owner sees the order in **Admin › Commandes**, also gets it by email (Resend), and moves it through the steps from confirmed to delivered.

Accepted payment methods: cash on delivery, card through CMI, bank transfer, CashPlus, Wafacash, PayPal (for customers abroad) and paying at the showroom.

Made-to-measure pieces need a deposit (30 % by default) before production. Cash on delivery cannot cover the deposit; it pays the balance.

Other things the site does:

- **Abandoned orders:** a phone number typed into the checkout is saved as a request, so the team can call back.
- **The advisor:** the "Un conseil ?" button opens Claude, which can search the catalogue and estimate made-to-measure prices. It only quotes prices from the catalogue or from the price rules.
- **The guide:** `/fr/conseil` asks three questions (room, wish, budget) and shows three recommendations.

## Environment variables

| Variable | Used for | Without it |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Orders, requests, editable catalogue, settings, uploads | Orders are not stored. The customer is asked to send the order on WhatsApp, and the email still goes out if Resend is set. |
| `RESEND_API_KEY`, `EMAIL_FROM` | Email to the owner for every order and request | No email |
| `ANTHROPIC_API_KEY` (optional `ANTHROPIC_MODEL`, default `claude-opus-5-6`) | Advisor, photo reading, studio plan, reply drafts. `OPENAI_API_KEY` or `GEMINI_API_KEY` also work for everything but the advisor. See [ai.md](ai.md). | The advisor says "WhatsApp us". A photo becomes a quote request. The studio uses the standard prompts. |
| `GEMINI_API_KEY`, or `HIGGSFIELD_API_KEY_ID` + `HIGGSFIELD_API_KEY_SECRET`, or `OPENAI_API_KEY` | Generating catalogue pictures in the photo studio. Provider choice, models and the owner's buying steps: [ai.md](ai.md). | The studio shows prompts to copy instead |
| `CMI_CLIENT_ID`, `CMI_STORE_KEY`, `CMI_GATEWAY_URL` (CMI gateway, https://…cmi.co.ma/…; shop callback: `/api/cmi/boutique`) | Online card payment | "Card" stays available, and the team sends a payment link on WhatsApp |

The advisor uses the API's server-side refusal fallback (`fallbacks: "default"`). If Claude declines a request, the API retries it on another model within the same call. Remove it in `app/api/assistant/route.ts` if you do not want it.

Run the database migration `supabase/migrations/20261125000001_shop.sql`. It creates the products, settings, orders, requests and reviews tables, plus the `products` and `uploads` storage buckets.

Then, in **Admin › Produits**, click **Importer le catalogue de test** to get editable copies of the test products.

## What the owner must send

- **Real prices:** for each catalogue product, and the rates for made-to-measure work (glass per m², frame per metre, neon tube per metre, wood per m², wallpaper per m²). These go in Admin › Boutique › Tarifs.
- **Real photos of every product.** Neon, wood and wallpaper currently use stand-in photographs (`public/catalog/*-standin-*.jpg`: neon from Wikimedia Commons, wood and wallpaper AI-generated). Replace them in Admin › Studio photo.
- **If a database was seeded before the stand-in photos**, its neon, wood and wallpaper rows may still point at the deleted `.svg` files. Re-run the seed with overwrite, or fix those rows in Admin.
- **Bank details for transfers:** RIB, IBAN, bank name and account holder.
- **Receiver for CashPlus and Wafacash:** the name to send money to.
- **PayPal.me link**, if the owner has one.
- **Delivery:** price and lead time for each zone, and the surcharge for shipping glass.
- **Guarantee terms, and the deposit percentage.**
- **A CMI merchant account,** opened through the owner's bank.
- **5 to 10 real reviews,** entered in the `reviews` table. Until there are real ones, the site shows example reviews labelled as examples.

## Stand-in photographs (catalogue)

The neon, wood and wallpaper products use licensed stand-in photographs from Wikimedia Commons (neon) or AI-generated images (wood, wallpaper) until the owner shoots their own. To replace each one with the owner's photo: Admin › Studio photo. The footer carries one line ("Images d’ambiance. Photos de néon : Wikimedia Commons."): the neon photos' licences require the credit, so keep it until both are replaced.

| File (`public/catalog/`) | Used for | Photographer | Licence | Source |
|---|---|---|---|---|
| `neon-standin-1.jpg` | Neon "Salam" (cover, image 1) | Kgbo | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Hello_Gorgeous_neon_sign_in_a_caf%C3%A9,_Brisbane,_2023.jpg |
| `neon-standin-2.jpg` | Neon detail, neon "Votre logo" | Missvain (Sarah Stierch) | CC BY 4.0 | https://commons.wikimedia.org/wiki/File:Be_Bubbly_-_June_2023_-_Sarah_Stierch_04.jpg |
| `bois-standin-1.jpg` | Wood slats cover and slat product, mashrabiya screen | AI illustration (Google Gemini) | n/a | to replace with the owner's photo through Admin › Studio photo |
| `bois-standin-2.jpg` | Wood slats detail | AI illustration (Google Gemini) | n/a | to replace with the owner's photo through Admin › Studio photo |
| `pp-standin-1.jpg` | Wallpaper cover, "Arches" | AI illustration (Google Gemini) | n/a | to replace with the owner's photo through Admin › Studio photo |
| `pp-standin-2.jpg` | Wallpaper "Zellige" | AI illustration (Google Gemini) | n/a | to replace with the owner's photo through Admin › Studio photo |

Each one: to replace with the owner's photo through Admin › Studio photo. Image alt texts still describe the intended product, not the stand-in.

## The catalogue's pictures (`public/catalog/pieces/`, CON-455)

Three per product: whole, from the side (`-cote`), close up (`-detail`). Made on 2026-12-25 with ChatGPT and Google Gemini, asked for by the owner in place of the stand-ins above. `lib/shop/fresh.ts` puts them first and hides the stand-ins and the renders of an empty wall with a sofa; the database is not touched, and the gallery says « Images d'ambiance ».

They must show the piece as it is sold. The cut screen was made from the drawing in `lib/mashrabiya.ts` (90 × 180 cm: 3 × 6 stars), the wallpapers from the patterns in `components/studio/PieceModel.tsx`, the mirrors, paintings and prayer corner from the atelier's own photos. The side and close-up views were each made from that product's own main picture, one conversation per product, so the piece, the room and the light stay the same; compare the three side by side before shipping a new one. A real photo of a finished piece is always better: add it in the admin, and take the picture out of `FRESH`.

## Ambiance pictures (`public/ambiance/`)

AI illustrations (Google Gemini and ChatGPT, 2026-12-24; the neutral and cool lights are recoloured from the warm one), shown on the home page and the woodwork page (`lib/looks.ts`). Every finish of a scene has the same framing. The page and the footer say « Images d’ambiance » (owner's wording, 2026-12-24). Never present one as a client's photo or a delivered job, and never put one on « Réalisations » or in a review. Replace them with photographs of real pieces when there are some, and remove any finish the atelier does not make.

## Photo studio prompts (Admin › Produits › Studio photo)

Without any API key, use these prompts with Gemini, ChatGPT or another image tool, attaching the phone photo each time. With the keys set, the studio writes the prompts for each piece and makes the pictures itself.

Start every prompt with:

> Use the attached photo as the exact reference for the product: keep its shape, proportions, materials, colours, finish, edges and every detail identical. Do not redesign, simplify, add or remove anything on the product itself; only change the camera, the light and the setting.

End every prompt with:

> Editorial interior product photography for a premium Moroccan décor atelier. Soft natural window light from the left, gentle shadows, warm neutral palette (cream plaster, linen, sand, light oak), 50 mm lens at eye level, f/5.6, sharp focus, true-to-life colours, photorealistic, 4:5 portrait frame. No text, no watermark, no logo, no people, no hands, no extra decorative objects touching the piece.

Shot lines to put between the two:

- **Mirror:**
  - Front, on a limewash wall. The glass reflects only a soft, out-of-focus room, never a camera.
  - Three-quarter view, showing the depth of the frame.
  - Close-up of a corner, showing the frame and the bevel.
  - In a room, above an oak console.
  - Wider shot with furniture, to show the size.
- **Neon:**
  - Lit on a dark charcoal wall at dusk, with a realistic glow.
  - Lit on a light wall in daylight.
  - Switched off, showing the tube and the acrylic backing.
  - Macro of the tube and its clips.
  - In a café or bedroom in the evening.
- **Wood:**
  - Front view.
  - Three-quarter view with low side light, to show the relief.
  - Macro of the wood grain.
  - In a living room, behind a linen sofa.
- **Wallpaper:**
  - A large sheet laid flat.
  - A roll, partly unrolled.
  - A whole wall covered, behind a console.
- **Art:**
  - Front view, without glare.
  - Side view, showing the depth of the canvas or frame.
  - Texture under low side light.
  - Above a cream sofa.

Before publishing a generated picture, check that the piece itself has not been changed. A catalogue picture that shows a different piece leads to returns.

## Checks

- `npm test`: the shop rules are in `lib/shop/shop.test.ts`.
- `node scripts/e2e/shop.mjs http://localhost:3112 1440 900` and `... 390 844`: the full buying path, from catalogue to confirmation, plus the 3D studio.
