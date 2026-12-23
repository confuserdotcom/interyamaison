# Handbook: "I want to…"

The short answer to "where do I change this?", for every part of the app. Each line gives the place to go and the steps; the link at the end goes to the full guide.

To read this in a browser, with a sidebar and search over every doc: `npm run docs`, then open http://localhost:4000.

Words in *italics* are admin pages: *Admin › Boutique › Prix* means open `/admin`, then Boutique, then Prix. On your computer the admin is http://localhost:3000/admin (after [setup](runbooks/setup.md)).

## The catalogue

**I want to change a price, a size, a name or a description.**
- Many products at once: edit the spreadsheets in `catalogue/`, then `npm run catalogue:check` and `npm run catalogue:save`. [catalogue/README.md](../catalogue/README.md)
- One product: *Admin › Produits*, open it, change the field, save. [ADDING.md](catalogue/ADDING.md)

**I want to add a new product.**
- *Admin › Produits › Nouveau*, or a new line in `catalogue/products.csv` plus its sizes in `sizes.csv`. It stays hidden until it has a photo. [ADDING.md](catalogue/ADDING.md)

**I want to add a choice to a product (frame, LED tone, anti-fog…) with its extra price.**
- A line per option in `catalogue/choices.csv`, or **Autres options › Ajouter une option** on the product in *Admin › Produits*. [ADDING.md](catalogue/ADDING.md), "An option group"

**I want to take a product off the shop without deleting it.**
- *Admin › Produits*, switch it offline; or write `no` under **on sale** in `products.csv`.

**I want to put products first on the home page.**
- **featured** = `yes` in `products.csv`, or the product's featured box in the admin.

**I want to know what the real catalogue still needs from the atelier.**
- The meeting sheet: [OWNER_QUESTIONS.md](catalogue/OWNER_QUESTIONS.md). What the code has today: [PRODUCTS.md](catalogue/PRODUCTS.md), [AUDIT.md](catalogue/AUDIT.md).

## Photos

**I want to add or replace a product's photos.**
- *Admin › Produits*, open the product, upload. The first picture is the main one; on each picture, pick what it shows. [ADDING.md](catalogue/ADDING.md)

**I want to know which looks still need a photo.**
- *Admin › Produits*, open the product: **Une photo pour chaque aspect**, under the photos. **Exporter la liste** gives the ones to photograph. [ADDING.md](catalogue/ADDING.md), "Pictures for a configuration"

**I want AI pictures of a product in the house style.**
- *Admin › Produits › Studio photo*: plan, generate, keep or set aside, approve onto the product. Needs an image key (next part). [ai.md](ai.md), [shop-setup.md](shop-setup.md), "Photo studio prompts"

**I want to bring in Blender renders.**
- Deliver a folder with a `batch.json`, import it, approve each picture in the contact sheet. [RENDERS.md](catalogue/RENDERS.md)

**I want to check that every picture still points at a real file.**
- `node scripts/catalogue/check-images.mjs`. [ADDING.md](catalogue/ADDING.md), "Pictures for a configuration"

## Prices and promotions

**I want to change the made-to-measure prices (glass per m², frame per metre, LED…).**
- *Admin › Boutique › Prix*: one field per rate, examples before and after, and a history to go back. Only the 3D studio's estimates use these. [AUDIT.md](catalogue/AUDIT.md), section 4

**I want to run a promotion.**
- *Admin › Boutique › Promotions*. The promotion is applied by the same price function as everything else, so cart, order and invoice agree.

**I want to change delivery zones, delivery prices or the glass surcharge.**
- *Admin › Boutique › Réglages boutique*, section **Livraison**: one line per zone.

**I want to change how clients can pay (transfer details, CashPlus, PayPal).**
- *Admin › Boutique › Réglages boutique*, sections **Paiement**, **Virement bancaire**, **CashPlus / Wafacash et PayPal**. Card payment needs the bank's CMI account first. [shop-setup.md](shop-setup.md)

**I want to change the promises next to the order button (call-back time, guarantee).**
- *Admin › Boutique › Réglages boutique*, **Promesses affichées**.

## The 3D studio

**I want to stop offering a shape, frame, glass or LED for now (out of stock).**
- *Admin › Boutique › Réglages boutique*, **Configurateur**: untick it. Shared links that use it move to the first choice still on.

**I want a product to open in 3D on the right preset.**
- In the product page, **3D**: pick the studio type, then **Régler en 3D** and keep the setting. [ADDING.md](catalogue/ADDING.md)

**I want to understand or change the rooms in the studio.**
- Built in Blender, checked for size. [runbooks/assets.md](runbooks/assets.md), [3d/platform.md](3d/platform.md)

## The atelier's daily work (admin)

| I want to… | Go to |
|---|---|
| answer a request from the site | *Boîte de réception* (`/admin/requests`; "Proposer une réponse" drafts one if an AI key is set) |
| write a quote | *Devis* (`/admin/quotes`) |
| follow an order | *Commandes* (`/admin/orders`); site orders: *Boutique › Commandes du site* |
| plan the workshop | *Production* |
| plan deliveries | *Livraisons* (`/admin/deliveries`) |
| book a visit or see the week | *Agenda* (`/admin/calendar`); visits at `/admin/visits` |
| make an invoice | *Factures* (`/admin/invoices`) |
| handle a problem after delivery | *SAV* |
| see materials in stock | *Matériaux* (`/admin/stock`) |
| see what changed and who did it | *Journal* |
| see the numbers | *Tableau de bord* (`/admin/dashboard`) |

How each area was set up and what it needs: [admin-setup.md](admin-setup.md). Showing it to someone: [owner-demo.md](owner-demo.md).

**I want help inside the admin, or to change a help article.**
- The **?** button in the top bar opens the help beside the page, on the articles for that page; Ctrl K finds them too. Every article: *Aide*, in the account menu (`/admin/aide`).
- A new person's first steps: the set-up guide at the top of *Aujourd'hui*. It ticks itself as the work is really done; hidden, *Aide* › **Afficher le guide de démarrage** brings it back. Its tasks: `lib/admin/guide.ts`.
- A one-minute tour of the day's flow: **Visite guidée** in the help panel or on *Aide*. A tip shows once on each list page's first visit. Both: `lib/admin/tour.ts`.
- The articles live in `lib/admin/help/articles.ts` (the assistant's guide: `assistantGuide.ts`), in French and English. Write a button's name «as on screen» and “as on screen”: `lib/admin/help/help.test.ts` fails if that button no longer exists, so the help never sends someone after a button that is gone.

## The atelier's details and the team

**I want to change the phone, WhatsApp, e-mail, address or opening hours shown on the site.**
- *Admin › Réglages › L'atelier*.

**I want to add or remove someone from the team.**
- *Admin › Réglages › Équipe*. The very first manager is created by a script: [admin-setup.md](admin-setup.md), "First manager".

**Someone lost or changed their phone and cannot enter their 6-digit code.**
- The owner: *Admin › Réglages › Équipe › Réinitialiser le code* next to the person. At their next sign-in they set up a new code. Nobody resets their own: another owner does it for the owner, so keep two owners if you can. If the phone was stolen, also **Couper l'accès** until they change their password.

**I want to change invoice details, automations, outside services or AI settings.**
- *Admin › Réglages*: **Facturation**, **Automatisations**, **Services externes**, **IA**.

**I want to clear the practice data after a demo.**
- *Admin › Réglages › Démo*.

## Keys and outside services

Keys live in Vercel only (Project › Settings › Environment Variables), never in the code, the database or a chat. After changing one, redeploy.

| I want to switch on… | Keys | Guide |
|---|---|---|
| AI (reply drafts, photo studio, shop advisor) | `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `OPENAI_API_KEY` or Higgsfield's pair | [ai.md](ai.md) |
| the admin's assistant | `ANTHROPIC_API_KEY`, and `ASSISTANT_OPEN_TO` = `owner` or `team` (left out: nobody has it). Its daily budget is set in the admin, Réglages › Assistant | [runbooks/launch.md](runbooks/launch.md), step 9 |
| e-mail to the atelier | `RESEND_API_KEY`, `EMAIL_FROM` | [admin-setup.md](admin-setup.md) |
| card payment | `CMI_CLIENT_ID`, `CMI_STORE_KEY`, `CMI_GATEWAY_URL` | [shop-setup.md](shop-setup.md) |
| WhatsApp | `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` | [admin-setup.md](admin-setup.md) |
| automations (alerts, follow-ups) | `CRON_SECRET` | [admin-setup.md](admin-setup.md) |
| error reports | `NEXT_PUBLIC_SENTRY_DSN` | [runbooks/sentry.md](runbooks/sentry.md) |
| visit counting | `NEXT_PUBLIC_POSTHOG_KEY` | [admin-setup.md](admin-setup.md) |

Without a key the site still works: each feature falls back to something simpler (a WhatsApp button, prompts to copy…).

## Running it on my computer

**I want the site running.**
- `npm run dev`, open http://localhost:3000. With the admin and the database: [runbooks/setup.md](runbooks/setup.md).

**I want the local database (or to start it again from zero).**
- `npm run db:start`, then `npm run db:reset` and `npm run db:seed-users`. [runbooks/db.md](runbooks/db.md)

**I want to read these docs in a browser.**
- `npm run docs`, open http://localhost:4000.

**I want to stop everything.**
- `Ctrl+C` in the terminal running it; `npm run db:stop` for the database.

## Changing code and shipping it

**I want to make a change safely.**
- One Linear issue, one branch, one pull request. The working rules: [../AGENTS.md](../AGENTS.md).

**I want to check that nothing is broken.**
- `npm run check`, then the browser tests for the area touched. Which ones: [runbooks/testing.md](runbooks/testing.md).

**I want to put a change live.**
- Merge the pull request once CI is green; Vercel deploys `main`. [runbooks/release.md](runbooks/release.md)

**I want to undo a bad deploy.**
- Vercel › Deployments › previous one › "Promote to Production", then revert the pull request. [runbooks/release.md](runbooks/release.md), "Rolling back"

**I want to change the database (a new table or column).**
- A migration, tested locally; the live database only with the owner's yes. [runbooks/db.md](runbooks/db.md)

**Something fails and I don't know why.**
- [runbooks/troubleshooting.md](runbooks/troubleshooting.md), then Sentry for the live site.

## Knowing where things stand

| I want to know… | Read |
|---|---|
| what comes next, what is blocked | [STATUS.md](STATUS.md) |
| what was done in each session | [status/log/](status/log/) |
| why something was decided | [architecture/decisions/](architecture/decisions/) |
| how the pieces fit | [architecture/overview.md](architecture/overview.md) |
| what a word means (devis, acompte, SAV…) | [GLOSSARY.md](GLOSSARY.md) |
| how it should look | [DESIGN.md](DESIGN.md), [ADMIN-DESIGN.md](ADMIN-DESIGN.md) |
| what "done" means | [quality/QUALITY_MODEL.md](quality/QUALITY_MODEL.md) |
| what is in flight | Linear (team CON) and `gh pr list` |
