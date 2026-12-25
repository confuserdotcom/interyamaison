# The catalogue, as spreadsheets

Everything the shop sells is written in the files in this folder. Change them and the shop changes. You do not need to touch any code.

| File | One line per… |
|---|---|
| `products.csv` | product: its name, family, texts, delivery time |
| `sizes.csv` | size of a product, with its price |
| `choices.csv` | option a client can pick (frame, light, glass…), with its extra price |
| `rules.csv` | pair of options the atelier does not make together, with the reason the client reads (optional file) |

What is in them today is **test data**: made-up products and prices, so the shop has something to show. It is complete on purpose, so every feature can be shown to a client today: the round mirror *Lune* has an anti-fog option and one example rule (no anti-fog on the 60 cm). To put the real catalogue in, edit these files and save them (the 4 steps below); nothing in the code changes. The questions to ask the atelier, so the real catalogue can replace it, are in [`docs/catalogue/OWNER_QUESTIONS.md`](../docs/catalogue/OWNER_QUESTIONS.md).

## Changing the catalogue, in 4 steps

1. **Open the sheets.** In Google Sheets: *File › Import › Upload*, pick `products.csv`, choose *Insert new sheet*. Do the same for `sizes.csv`, `choices.csv` and `rules.csv`. (Excel or Numbers open them directly too.)
2. **Edit.** Change a price, add a line, write a new product. The rules are below; you can be messy, the check will tell you what is wrong.
3. **Put them back.** For each tab: *File › Download › Comma-separated values (.csv)*, and save it here with the same name (`products.csv`, `sizes.csv`, `choices.csv`, `rules.csv`), replacing the old file.
4. **Check, then save.**

   ```
   npm run catalogue:check
   ```

   It reads the files and either lists the problems, each with its file and line (`sizes.csv line 7: price: a whole number of dirhams…`), or says in plain words what would change:

   ```
   ~ Sable: 60 × 90 cm: price 1 890 DH → 2 100 DH
   + new: Arche (arche), 2 size(s) from 1500 DH, hidden until it has a photo
   ```

   Nothing is saved by the check. When the list is what you meant:

   ```
   npm run catalogue:save
   ```

   This saves to the database written in `.env.local`. On your own computer that is the local test database. Saving to the real shop's database needs the owner's yes first; the command refuses until you add `--remote`.

To start again from what is saved now: `npm run catalogue:export` (it never overwrites sheets you have edited unless you add `--force`).

## What the check makes sure of

- Every product has a name, texts in French **and** English, at least one size with a price.
- Prices are whole dirhams. `1890`, `1 890` and `1 890 DH` all work; `1.890` is refused, because it could mean 1.89.
- A choice has at least two options (otherwise it is not a choice).
- No two sizes or options of one product share a code.
- Each rule in `rules.csv` names sizes and options the product really has, gives its reason in French **and** English, and leaves every option reachable: a rule that would make an option impossible to buy, or forbid what the page opens on, is refused.
- The same rules as the product form in the admin, so the sheets can never save something the admin would refuse.

Nothing is ever deleted by the sheets. A product left out of the sheets stays as it is; to take a product off the shop, keep its line and write `no` under **on sale**.

## The columns

You can leave every **code** column empty: the code is made from the name (`60 × 90 cm` gives `60x90`, `Laiton brossé` gives `laiton-brosse`). Once a product is on sale, do not change its codes: orders and links use them.

`yes`/`no` columns also take `oui`/`non`. An empty cell means the usual value, given in brackets.

### `products.csv`

| Column | What to write |
|---|---|
| id | The product's code, used in its web address. Empty for a new product: made from the name. |
| family | `miroirs`, `neons`, `bois`, `papier-peint`, `tableaux` or `sur-mesure` (or the name: Miroirs, Néons LED, Bois mural…). |
| name | The product's name, the same in both languages (Sable, Lune…). |
| kind (fr) / (en) | What it is, in a few words: *Miroir organique* / *Organic mirror*. |
| collection (fr) / (en) | Optional: the collection it belongs to. |
| description (fr) / (en) | Two or three sentences for the product page. |
| materials (fr) / (en) | One material per line inside the cell (Alt+Enter in Google Sheets). Same number of lines in both languages. |
| days min / days max | Working days from order to delivery, e.g. 5 and 8. |
| made to order | (yes) Made for each order, not taken from stock. |
| fragile | (no) Glass, delicate: the delivery is handled with care. |
| featured | (no) Shown first on the home page. |
| on sale | (yes) `no` hides it from the shop without deleting it. |
| rooms | Where it goes, separated by commas: `salle-de-bain`, `entree`, `salon`, `chambre`, `bureau`, `salon-de-coiffure`, `commerces`. |

### `sizes.csv`

One line per size. Put a product's sizes one under the other: under the first line you can leave **product** empty, it means "the same as above".

| Column | What to write |
|---|---|
| product | The product's id or its name. |
| size (fr) / (en) | What the client reads: `60 × 90 cm`, `Ø 80 cm`. |
| price (DH) | The price the client pays for this size, in whole dirhams. Write 0 for **every** size of a product to sell it on quote: the page shows « Sur devis » and a request form, and it cannot be ordered until a price is typed. |
| details (fr) / (en) | Optional: weight, thickness… `60 × 90 cm, 9 kg`. |
| size code | Leave empty. |

### `choices.csv`

One line per **option**. A **choice** is the question (Frame, Light), the **options** are the answers (Brass, Oak, Walnut). Like sizes, empty **product** or **choice** cells mean "the same as above".

| Column | What to write |
|---|---|
| product | The product's id or its name. |
| choice (fr) / (en) | The question: *Cadre* / *Frame*. |
| option (fr) / (en) | One answer: *Noyer* / *Walnut*. |
| extra (DH) | What this option adds to the price; empty or 0 if nothing. |
| colour | Optional: the small colour dot shown next to the option, as a code like `#a8865a` (any colour picker gives one). |
| choice code / option code | Leave empty. |

**The "finish" choice.** One choice per product can be its *finish*: the one the photos follow (brass frame photo, oak frame photo…). Its choice code is `finish`. Each of its options needs a colour. The test data uses it for frames and LED tones; keep it for the choice that changes how the product looks most.

### `rules.csv`

One line per rule: **when** the client has chosen this, **this** is not possible. Use it for what the atelier does not make ("no anti-fog under 80 cm", "no LED on the floor mirror"). The file is optional: leave it out and every product keeps the rules it has; keep it and it holds every rule (a product with no line has none).

| Column | What to write |
|---|---|
| product | The product's id or its name. |
| when | What the client has chosen, as `code=value`. Several are joined with commas and must all be true: `size=60, finish=oak`. |
| not possible | What is then refused, the same way: `antifog=yes`. Name one code twice for two values: `led=warm, led=cool`. |
| reason (fr) / (en) | What the client reads when the page changes their choice: *L’anti-buée commence à Ø 80 cm.* |

The codes are the ones in the other sheets: `size` with a **size code** from `sizes.csv` (`size=60`), `finish` with an option code of the finish (`finish=oak`), and any other **choice code** with one of its **option codes** (`antifog=yes`). Codes are filled in by `npm run catalogue:export`; for a product you have just added, run it once after saving to see them.

What the client sees: every option stays clickable. When a pick clashes with a rule, the page keeps the option just picked, moves the other one to the first option that works, and shows the reason under the choices. The checkout refuses a combination a rule forbids, so it can never be ordered by a stale link. A rule never changes a price.

The line in the test data is an example to show how this works, not a rule of the atelier: replace or delete it.

## What the sheets do not hold

- **Photos.** Add them in *Admin › Produits*, on the product. A new product from the sheets stays hidden until it has a photo.
- **Whether a choice shows in photos.** An anti-fog film does not: mark its choice "invisible" in *Admin › Produits* (Autres options, 5th part of the `#` line), so nobody is asked for a photo of each of its options. The sheets keep that mark as it is.
- **The 3D studio's preset** for a product, and the studio's own prices per m² (glass, frame, LED…). Those are in *Admin › Boutique › Prix*.

## For developers

- Rules between options: `lib/shop/rules.ts` (ADR 0014), tested in `rules.test.ts`. Checkout refuses through `resolveConfiguration` in `priceLine`; the buy box moves clashing choices with `settle`.
- The sheets: `lib/admin/catalogueSheet.ts` (pure, tested in `catalogueSheet.test.ts`), which runs `parseProduct` from the admin form on every product. Prices are still computed only by `priceFor` from the saved product.
- The commands: `scripts/catalogue/sheet.mjs`. Options: `--dir <folder>`, `--from-code` (compare with the test data in `lib/shop/catalog.ts` instead of the database), `--force`, `--remote`.
- A test keeps these files equal to `SEED_PRODUCTS`. After changing the test data in code: `npm run catalogue:export -- --from-code --force`. When the real catalogue replaces the test data, that test changes with it (CON-154).
