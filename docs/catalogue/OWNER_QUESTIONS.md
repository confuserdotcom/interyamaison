# Questions pour l'atelier : le vrai catalogue

*Questions for the atelier: the real catalogue (CON-154).*

Everything the shop shows today is **test data**: the products, sizes, prices and options were made up so the site had something to show. This sheet is for a sit-down with the atelier's owner. The questions are in French, the way to ask them, with one English line under each. After each, **→** says where the answer goes in the three spreadsheets (`catalogue/README.md` explains them).

How to use it:
- Print it, or open it on a tablet, and write the answers next to the questions.
- Bring a phone: photos of the real pieces, the price list and the order book help more than memory.
- If the owner does not know an answer yet, write "pas encore" and move on. An empty answer is better than a guess: nothing is invented in the shop.
- Part A first (10 minutes), then Part B once per mirror model. Parts C to F can wait for a second meeting.

---

## A. Les règles générales *(general rules)*

**A1.** Les prix que vous donnez aux clients sont-ils TTC (TVA comprise) ? Livraison comprise ou en plus ?
*Are the prices you quote tax included? Is delivery included or extra?*
→ every **price (DH)** and **extra (DH)** cell is the price the client pays. If delivery is extra, tell the developer: the sheets do not hold it.

**A2.** Combien de jours ouvrés entre la commande et la livraison, d'habitude ? Le plus court, le plus long ? Cela change-t-il selon le produit ?
*Usual working days from order to delivery, shortest and longest; does it vary by product?*
→ `products.csv`: **days min**, **days max**.

**A3.** Faites-vous tout à la commande, ou avez-vous du stock pour certains produits ?
*Is everything made to order, or are some products in stock?*
→ `products.csv`: **made to order**.

**A4.** Quels produits voulez-vous mettre en avant sur la page d'accueil (3 ou 4) ?
*Which 3 or 4 products go first on the home page?*
→ `products.csv`: **featured** = yes.

**A5.** Le site en ligne montre-t-il déjà de vrais produits, ou seulement nos exemples ? Y a-t-il des produits à retirer tout de suite ?
*Does the live site show any real product yet, or only our examples? Anything to take down now?*
→ `products.csv`: **on sale** = no for anything to take down.

**A6.** Avez-vous une liste de prix écrite (papier, Excel, WhatsApp) ? Pouvons-nous en prendre une photo ?
*Is there a written price list we can photograph?*

---

## B. Une fiche par modèle de miroir *(one sheet per mirror model)*

Today's test mirrors are **Sable** (organic, framed), **Lune** (round, backlit LED), **Capsule** (capsule, LED) and **Vague** (wavy, on a stand). Ask first: *Quels modèles de miroirs vendez-vous vraiment ?* (*Which mirror models do you really sell?*) and list them. Then fill this sheet once per model.

**Modèle :** ____________________ *(name the client sees: Sable, Lune…)*

**B1.** Comment le décrire en deux phrases ? Quelle forme ? Quelle collection, s'il y en a une ?
*Describe it in two sentences. Its shape? Its collection, if any?*
→ `products.csv`: **name**, **kind**, **collection**, **description** (fr and en; we translate).

**B2.** De quoi est-il fait ? (épaisseur et type de verre, matière du cadre, fixation, câble…)
*What is it made of: glass thickness and type, frame material, fixing, cable?*
→ `products.csv`: **materials**, one per line.

**B3.** Tailles fixes, ou à la mesure du client ? Si fixes : lesquelles, et à quel prix chacune ?
*Fixed sizes, or any size? If fixed, which sizes and the price of each?*

| Taille *(size)* | Prix (DH) | Poids *(weight)* |
|---|---|---|
| | | |
| | | |
| | | |

→ `sizes.csv`: one line per size: **size**, **price (DH)**, **details** (weight).
If the size is free: what is the smallest and the largest you make? (→ the 3D studio's limits, told to the developer.)

**B4.** Quels choix le client a-t-il ? Pour chaque choix, quelles options, et combien chacune ajoute au prix ?
*What can the client choose? For each choice, its options and what each adds to the price.*

| Choix *(choice)* | Options | Supplément (DH) *(extra)* |
|---|---|---|
| Cadre *(frame)* | | |
| Verre *(glass)* | | |
| Lumière LED | | |
| Anti-buée *(anti-fog)* | | |
| Biseau *(bevel)* | | |
| Autre | | |

→ `choices.csv`: one line per option.

**B5.** Le supplément est-il le même pour toutes les tailles ? (Exemple : le noyer coûte-t-il 150 DH de plus sur le petit comme sur le grand ?)
*Is an option's extra the same for every size?*
→ **Important.** Today the shop adds the same amount whatever the size. If the answer is "no, it depends on the size", tell the developer: the sheets cannot say it yet.

**B6.** Le cadre : quelles matières, quelles couleurs ? Le chêne et le noyer sont-ils du vrai bois, ou une finition imitation bois sur aluminium ?
*Frame materials and colours. Are oak and walnut real wood, or a wood-look finish on aluminium?*
→ `choices.csv` (option names) and `products.csv` (**materials**). The test Sable says "aluminium, brushed-brass finish" yet offers oak and walnut.

**B7.** Pour la LED : derrière le verre (halo) ou devant ? Quelles teintes (blanc chaud, neutre, froid) ? Quel interrupteur (tactile, télécommande, aucun) ? Quelle alimentation ?
*LED behind or in front; which tones; which switch; which power supply?*
→ `choices.csv` and `products.csv` (**materials**).

**B8.** L'anti-buée : est-ce une option à part, possible avec n'importe quelle teinte de LED ? Possible sans LED ?
*Is anti-fog a separate add-on, with any LED tone? Without LED?*
→ `choices.csv`. In the test Lune, "LED + anti-fog" is one option, so a client cannot pick neutral LED with anti-fog.

**B9.** Quelle option change le plus l'aspect du miroir (celle que les photos doivent montrer) ? Avez-vous une photo de chaque option ?
*Which choice changes the look most (the photos follow it)? Is there a photo of each option?*
→ that choice becomes the product's **finish** (`choice code` = `finish`), see the README.

**B10.** Dans quelles pièces le voit-on ? (salle de bain, entrée, salon, chambre, bureau, salon de coiffure, commerce)
*Which rooms is it for?*
→ `products.csv`: **rooms**.

**B11.** Fragile à la livraison ? Comment est-il posé : vis, colle, sur pied ?
*Fragile in delivery? How is it fixed: screws, glue, on a stand?*
→ `products.csv`: **fragile**, **materials**.

---

## C. Ce qui va ensemble, ce qui ne va pas *(what goes together)*

The shop lets a client combine any options. Tell us what the atelier refuses or cannot make.

**C1.** L'anti-buée sans LED, c'est possible ?
*Anti-fog without LED?*

**C2.** Une LED sur un miroir sur pied ?
*LED on a floor mirror?*

**C3.** Un verre teinté (bronze, fumé) avec un éclairage derrière ?
*Tinted glass with a backlight?*

**C4.** Des tailles impossibles pour une forme (trop grand en rond, trop petit en organique…) ?
*Sizes a shape cannot have?*

**C5.** D'autres combinaisons interdites, ou qui coûtent plus ensemble ?
*Any other forbidden pair, or a pair that costs more together?*

→ The sheets cannot hold these rules yet. Write them down as sentences; they become a task for the developer. Until then, a product simply does not offer an option it cannot make.

---

## D. Le studio 3D, sur mesure *(the made-to-measure 3D studio)*

In the studio, a client draws a mirror of any size and gets an estimate. It offers more than the catalogue: bronze and smoked glass, bevel, raised glass, double line, spacers, front LED, cool tone, frame thickness, frame outline, several mirrors.

**D1.** Lesquelles de ces options faites-vous vraiment ? Lesquelles retirer ?
*Which of these does the atelier really make? Which should go?*

**D2.** Pour estimer un miroir sur mesure, quels sont vos prix de base ? (Valeurs de test aujourd'hui entre parenthèses.)
*Base prices for a made-to-measure estimate (test values today in brackets).*

| | Prix | Test |
|---|---|---|
| Verre clair, le m² | | 950 DH |
| Verre bronze ou fumé, le m² | | 1 200 DH |
| Cadre laiton, le mètre | | 320 DH |
| Cadre chêne / noyer / noir, le mètre | | 260 / 300 / 220 DH |
| Biseau | | +12 % du verre |
| LED : forfait, puis le mètre | | 380 DH + 140 DH/m |
| Anti-buée, le m² | | 650 DH (150 DH minimum) |
| Plus petit prix d'un miroir | | 450 DH |

→ entered in *Admin › Boutique › Prix*, not in the sheets. The panel, outline and spacer prices were approved on 2026-12-09 as starting values; confirm them too.

**D3.** Même chose pour néons, bois, papier peint et tableaux, quand ces familles seront prêtes (see `lib/shop/pricing.ts` `DEFAULT_RATES` for the full list).

---

## E. Les photos *(photos)*

**E1.** Avez-vous de vraies photos de chaque modèle, dans chaque option principale ? En bonne qualité (pas une capture WhatsApp) ?
*Real photos of each model in each main option, in good quality?*

**E2.** Sinon, qui peut les prendre, et quand ? Les rendus 3D (Blender) : qui les fait, pour quels produits d'abord, pour quand ?
*If not, who takes them and when? The 3D renders: who, which products first, by when?*

→ photos are added in *Admin › Produits*, per product. A new product stays hidden until it has one.

---

## F. Les autres familles *(the other families)*

Same questions as part B (models, sizes and prices, choices and extras, materials, days, rooms), for each family. The test products are listed so you can ask "do you make something like this?".

- **Néons LED** (test: *Salam*, *Votre logo*). Taille selon la longueur du texte ? Couleurs, multicolore avec télécommande, usage extérieur, fond découpé ou rectangle ?
  *Size by text length? Colours, multicolour remote, outdoor, cut-out or rectangle backing?*
- **Bois mural** (test: *Atlas* slats, *Moucharabieh* screen). Essences, teintes, tailles de panneau, pose comprise ?
  *Woods, stains, panel sizes, fitting included?*
- **Papier peint** (test: *Arches*, *Zellige*). Prix au m² ou au rouleau ? Motifs, coloris, pose comprise ?
  *Price per m² or per roll? Patterns, colourways, hanging included?*
- **Tableaux** (test: *Pivoine*, *Arbre d'or*, *Bab*, *Votre image*). Peints à la main, en relief, imprimés ? Formats, cadre ?
  *Hand-painted, relief, printed? Formats, frame?*
- **Sur mesure** (test: *Coin prière*). Quels projets montrer en exemple ?
  *Which projects to show as examples?*

---

## After the meeting

1. Fill the three sheets with the answers (`catalogue/README.md`, "Changing the catalogue, in 4 steps").
2. `npm run catalogue:check` until it lists no problem, and the changes it lists are the ones meant.
3. `npm run catalogue:save` on the local database, and look at the shop on your computer.
4. Ask the owner's yes before saving to the real shop (`--remote`).
5. Anything the sheets cannot hold (B5 extras by size, part C rules, part D studio options) goes to the developer as a Linear issue.
