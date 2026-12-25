# Adding to the catalogue

A product, a size, a finish or an option is data. No code changes, no deploy.

**Many products at once** (the whole catalogue, a new price list): use the three spreadsheets in `catalogue/`, explained in plain words in [`catalogue/README.md`](../../catalogue/README.md). They run the same checks as the form below.

**One product**: everything below is done in the admin, at **Admin › Produits**. A product is one row of `products` (`data` jsonb), and its prices are read by `priceFor` (`lib/shop/pricing.ts`) only.

## A new product

1. **Admin › Produits › Nouveau.**
2. Fill in the name, the family, the type and the description, in French and in English.
3. **Tailles et prix**: one row per size. Type the measure once (`60x90`, `ø80`) and the page writes it out (`60 × 90 cm`) in French and in English, with its code. The first size is the one the client sees first. A price of 0 on every size sells the piece **on quote** (« Sur devis »): the page asks for a request instead of an order (`onQuote`, `lib/shop/catalog.ts`).
   - A measure is what the 3D studio and the price match on: a piece drawn at that size keeps the catalogue price. Changing 60 × 90 to 70 × 100 makes it another size, so its code follows.
   - Drag a row by its handle, or focus the handle and press the up and down arrows; on a phone, the arrow buttons. Enter goes to the next row and adds one after the last.
4. **Finitions** (optional): one row per finish, with its colour, its names and its supplement. **Ajouter une finition ▾** lists what the 3D studio can draw for this kind of piece (frames, LED tones, neon colours, woods), filled in.
5. **Autres options** (optional): see the next section.
6. **Photos**: upload them, or paste the address of one already online. Each picture is a card: move it with its arrows (the first is the main one), and under **Elle montre** pick the choices it shows, for example *Finition : Laiton*. A picture that shows no particular choice is shown whatever the client picks. Pictures made in the photo studio arrive through **Studio photo** and are approved there.
7. **3D**: choose a studio type, then **Régler en 3D** and keep the setting. Choose the type before adding finishes and options: the ready-made ones follow it.
8. Tick **En ligne** and save (**Enregistrer**, or Ctrl/⌘ S). A change that moves a price first shows each price before and after, and is saved only on **Enregistrer ces prix**. The catalogue, the product page, the cart, the order and the assistant all pick it up.

## An option group

Use an option for any choice on top of size and finish: LED tone, anti-fog, a fixing, a gift box. Every option group behaves the same way:
- It shows as a row of buttons in the buy box. When every value has a colour, the buttons are colour swatches.
- Its supplement is added to the price by `priceFor`.
- The choice is written on the cart line and the order, in fr and en.
- The order refuses a value the product does not offer.

In **Autres options**, **Ajouter une option ▾** lists the options the 3D studio can show for this kind of piece (anti-fog, light, bevel, fixing for a mirror; lettering, backing, outdoor for a neon...), with both languages and the studio setting filled in. **Autre option, à remplir** starts a blank one. Each option is a block:

- Its name in French and English, then one row per choice: name, supplement, and a colour when **Montrer une couleur** is ticked.
- **Dans le studio 3D**: the studio setting the option drives, so "See it in 3D" opens with the client's choice. Each choice then says what the studio shows for it. **Ne s’y voit pas** leaves the studio alone.
- An option that shows but has no studio setting is not drawn by the 3D view. The product still saves; the page warns **Le 3D ne montre pas : …** above the options as you type, `npm run catalogue:check` warns too, and the product page says it under "Voir en 3D" (CON-169).
- **Se voit sur les photos**: untick it for a choice a picture cannot show (an anti-fog film, a gift box). No picture is then asked for each of its values.
- **The first choice is the one the page opens on**, and the one the "from" price uses. Put the choice with no supplement first.
- Codes are made from the names and kept once saved: orders, pictures and rules name them. Nobody types them: rules and pictures pick from the product's own choices.
- Every option needs at least two choices and names in both languages. A supplement is a whole number of dirhams, 0 or more. The page refuses anything else on the row that is wrong, and says why.

Prices are the owner's to set.

## Options that do not go together

When the atelier does not make a pair ("no anti-fog on the 60 cm"), write a rule. On the product page, **Ce qui ne va pas ensemble** › **Ajouter une règle** adds a card that reads as a sentence (CON-170):

> **Si** [Taille] est [60 cm] **Alors pas** [Anti-buée] : [Oui], then the reason the client reads, in French and English.

- The pickers offer only this product's sizes, finishes and options, by name. Codes are never typed, and a rule follows its rows: rename or move a size and the rule still names it.
- **et…** adds a condition: the rule applies when all of them are chosen (60 cm *and* oak). **ni…** refuses one more value (no warm *or* cool light).
- English left empty takes the French reason.
- Each card says how many of the product's combinations it takes away, and the page checks the whole set as you type (see below).
- In the sheets, `rules.csv` takes the same rule in columns, with codes (see `catalogue/README.md`), for example `size=60` and `antifog=yes`.
- On the product page every value stays clickable: the value picked stays, a clashing one moves to the first value that works, and the reason shows under the choices (and is read out by screen readers).
- Checkout refuses a configuration that breaks a rule, like an unknown value (CON-99). A rule never changes a price.
- The page, as you type, and the server, on save, refuse a rule naming something the product no longer has, a rule with no reason, a rule that forbids the opening configuration (first size, first finish, first value of each group), or one that leaves a value nobody can buy. The sheets ask for the reason in both languages.

The test product *Lune* carries one such rule as an example. Design: ADR 0014; code: `lib/shop/rules.ts`.

## Pictures for a configuration

ADR 0013 sets how a picture says which options it shows (`shows`), so the page never shows a picture of another configuration.

- **By hand:** on the product page each picture is a card (CON-170). **Elle montre** picks what it shows from the product's sizes, finishes and options; **Vue** says which shot it is (front on a plain background, angle, detail, in a room…). The file's own facts (size, source, hash) come from the upload and are kept. On save the page refuses, on that card, a choice with no value, a picture that shows a choice the product no longer offers, or two pictures of the same shot showing the same choices.
- **Which looks have their photo:** under the cards, **Une photo pour chaque aspect** lists every look of the product (finish × the options that show; the rules' impossible ones left out) and whether it has its own picture, as the client's gallery sees it. **Exporter la liste** downloads the looks still to photograph as a spreadsheet (CSV) for the photo shoot. Sizes are left out: they change the scale, rarely the look.
- **Which pictures are missing, shot by shot:** `npm run catalogue:worklist [slug]` (add `-- --test` for the test catalogue) writes them as a worklist for a renderer or a photographer.
- **From a render pipeline:** deliver a folder with a `batch.json`, import it, then approve each picture in the contact sheet. Format, the Blender renderer and the commands: `RENDERS.md`.
- **Check everything:** `node scripts/catalogue/check-images.mjs`. It also says how many pictures each product still lacks.

On the product page the gallery shows the pictures of the chosen configuration and swaps them as the client chooses. With no exact picture it shows the closest ones and says so; with none at all, a "Photo coming soon" placeholder (ADR 0015).

## What the code knows about, and where

| What | Where |
|---|---|
| Product, size, finish and option types | `lib/shop/catalog.ts` |
| Test catalogue products (used when no database is connected) | `lib/shop/seed.ts` |
| Option groups: defaults, checks, refusing unknown values | `lib/shop/choices.ts` |
| Which options go together: checks, checkout refusal, buy-box moves | `lib/shop/rules.ts` (ADR 0014) |
| The one price function | `lib/shop/pricing.ts` `priceFor` |
| The order re-prices every line on the server | `lib/shop/order.ts` `priceLine` |
| The product page's fields, and what it checks on save | `lib/admin/productForm.ts`, `lib/admin/productRows.ts` |
| Picture rules: what a picture shows, checks, file names | `lib/shop/images.ts` |
| Which pictures are missing, shot by shot (worklist) | `lib/shop/coverage.ts` |
| Which looks have their own picture (the admin's list) | `lib/admin/photoCoverage.ts` |
| Which picture the page shows | `lib/shop/images.ts` `galleryFor`, `components/shop/Gallery.tsx` |
| Render batches | `scripts/catalogue/batch.mjs`, `RENDERS.md` |
| The Blender renderer | `scripts/renders/render.py` |
| The pictures of the test catalogue, and the list a database starts from | `lib/shop/fresh.ts`, `public/catalog/pieces/` |
| The buy box | `components/shop/BuyBox.tsx` |

A new kind of product that the 3D studio should draw (a new studio type) is the one addition that needs code. See `docs/3d/platform.md`.
