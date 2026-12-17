# Adding to the catalogue

A product, a size, a finish or an option is data. No code changes, no deploy.

**Many products at once** (the whole catalogue, a new price list): use the three spreadsheets in `catalogue/`, explained in plain words in [`catalogue/README.md`](../../catalogue/README.md). They run the same checks as the form below.

**One product**: everything below is done in the admin, at **Admin › Produits**. A product is one row of `products` (`data` jsonb), and its prices are read by `priceFor` (`lib/shop/pricing.ts`) only.

## A new product

1. **Admin › Produits › Nouveau.**
2. Fill in the name, the family, the type and the description, in French and in English.
3. **Tailles**: one line per size. `id | libellé FR | libellé EN | prix en DH | dimensions FR | dimensions EN`.
   - For mirrors, write the id as `60x90`, or `80` for a round. The 3D studio then opens on that size, and a piece drawn at that size keeps the catalogue price.
4. **Finitions** (optional): one line per finish. `id | libellé FR | libellé EN | couleur #hex | supplément en DH`.
   - For mirrors, the ids the studio knows are `brass`, `oak`, `walnut`, `black` (frame), `warm`, `neutral`, `cool` (light) and `antifog`.
5. **Autres options** (optional): see the next section.
6. **Photos**: upload them. The first picture is the main one. Pictures made in the photo studio arrive through **Studio photo** and are approved there.
7. **3D**: choose a studio type and paste a studio link query (open the configurator, set the piece, copy what follows `?`). Leave it empty for a piece that has no 3D.
8. Tick **En ligne** and save. The catalogue, the product page, the cart, the order and the assistant all pick it up.

## An option group

Use an option for any choice on top of size and finish: LED tone, anti-fog, a fixing, a gift box. Every option group behaves the same way:
- It shows as a row of buttons in the buy box. When every value has a colour, the buttons are colour swatches.
- Its supplement is added to the price by `priceFor`.
- The choice is written on the cart line and the order, in fr and en.
- The order refuses a value the product does not offer.

In the **Autres options** field, start each group with a `#` line, then write one value per line:

```
# led | Éclairage | Lighting | k
none | Sans | None | 0 | | -
warm | Blanc chaud | Warm white | 300
cool | Blanc froid | Cool white | 300
```

- Group line: `# id | libellé FR | libellé EN | paramètre 3D | invisible`. The last two fields are optional.
  - `paramètre 3D`: when set, the chosen value is written into the studio link under that name, so "See it in 3D" opens with it. Write `-` for none when you need the next field.
  - A group that shows (not `invisible`) but has no `paramètre 3D` is not drawn by the 3D view. The product still saves; the admin and `npm run catalogue:check` warn, and the product page says "Le 3D ne montre pas : …" under "Voir en 3D" (CON-169).
  - `invisible`: the choice does not show in a picture (an anti-fog film, a gift box). No picture is then asked for each of its values, and any picture serves all of them. Example: `# antifog | Anti-buée | Anti-fog | - | invisible`.
- Value line: `id | libellé FR | libellé EN | supplément en DH | couleur | valeur 3D`.
  - The colour is optional.
  - The 3D value is optional and defaults to the id. `-` leaves the parameter out of the link.
- **The first value is the one the page opens on**, and the one the "from" price uses. Put the choice with no supplement first.
- Ids use lower case, digits and dashes. `size`, `finish`, `variant` and `qty` are reserved.
- Every group needs at least two values, and labels in both languages. A supplement is a whole number of dirhams, 0 or more. The form refuses anything else and says why.

The numbers above are an example of the format, not prices. Prices are the owner's to set.

## Options that do not go together

When the atelier does not make a pair ("no anti-fog on the 60 cm"), write a rule. In the product form, the field **Ce qui ne va pas ensemble** takes one rule per line; in the sheets, `rules.csv` takes the same rule in columns (see `catalogue/README.md`).

```
size=60 -> antifog=yes | L’anti-buée commence à Ø 80 cm. | Anti-fog starts at Ø 80 cm.
```

- Left of `->`: when the rule applies, as `code=value`, all of them true (`size=60, finish=oak`). Right: what is then refused (`antifog=yes`, or `led=warm, led=cool` for two values). Then the reason in French and English.
- `size` names a size id, `finish` a finish id, any other code an option group id with one of its value ids.
- On the product page every value stays clickable: the value picked stays, a clashing one moves to the first value that works, and the reason shows under the choices (and is read out by screen readers).
- Checkout refuses a configuration that breaks a rule, like an unknown value (CON-99). A rule never changes a price.
- On save, the form refuses a rule naming something the product does not have, a reason missing in one language, a rule that forbids the opening configuration (first size, first finish, first value of each group), or one that leaves a value nobody can buy.

The test product *Lune* carries one such rule as an example. Design: ADR 0014; code: `lib/shop/rules.ts`.

## Pictures for a configuration

ADR 0013 sets how a picture says which options it shows (`shows`), so the page never shows a picture of another configuration.

- **By hand:** in the product form, each line of "Photos" is `src | w | h | alt FR | alt EN | shot | shows | source | sha256 | bytes`. Write `shows` as `finish=oak, size=80x120`. An upload fills the line for you. On save the form refuses a picture that shows a choice the product does not offer, or two pictures of the same shot showing the same choices.
- **Which pictures are missing:** `npm run catalogue:worklist [slug]` (add `-- --test` for the test catalogue) writes them as a worklist for a renderer or a photographer.
- **From a render pipeline:** deliver a folder with a `batch.json`, import it, then approve each picture in the contact sheet. Format, the Blender renderer and the commands: `RENDERS.md`.
- **Check everything:** `node scripts/catalogue/check-images.mjs`. It also says how many pictures each product still lacks.

On the product page the gallery shows the pictures of the chosen configuration and swaps them as the client chooses. With no exact picture it shows the closest ones and says so; with none at all, a "Photo coming soon" placeholder (ADR 0015).

## What the code knows about, and where

| What | Where |
|---|---|
| Product, size, finish and option types | `lib/shop/catalog.ts` |
| Option groups: defaults, checks, refusing unknown values | `lib/shop/choices.ts` |
| Which options go together: checks, checkout refusal, buy-box moves | `lib/shop/rules.ts` (ADR 0014) |
| The one price function | `lib/shop/pricing.ts` `priceFor` |
| The order re-prices every line on the server | `lib/shop/order.ts` `priceLine` |
| The admin text format | `lib/admin/productForm.ts` |
| Picture rules: what a picture shows, checks, file names | `lib/shop/images.ts` |
| Which pictures are missing | `lib/shop/coverage.ts` |
| Which picture the page shows | `lib/shop/images.ts` `galleryFor`, `components/shop/Gallery.tsx` |
| Render batches | `scripts/catalogue/batch.mjs`, `RENDERS.md` |
| The Blender renderer | `scripts/renders/render.py` |
| Test renders of the test catalogue (generated) | `lib/shop/testRenders.ts`, `public/catalog/test-renders/` |
| The buy box | `components/shop/BuyBox.tsx` |

A new kind of product that the 3D studio should draw (a new studio type) is the one addition that needs code. See `docs/3d/platform.md`.
