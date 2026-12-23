# Admin glossary: French and English

The admin can be read in English (ADR 0017). These are the words it uses. Each idea has one plain English word, and that word is used everywhere. When you add a text, use these words. When you need a new idea, add it here first.

The business words are explained in [GLOSSARY.md](GLOSSARY.md).

## The flow

| French | English | Not |
|---|---|---|
| Demande | Request | Lead, inquiry |
| Devis | Quote | Estimate |
| Commande | Order | |
| Facture | Invoice | Bill |
| Avoir | Credit note | Refund note |
| Acompte | Deposit | Down payment |
| Solde | Balance | Remainder |
| Encaisser, encaissé | Collect, collected | Cash in |
| Reste à encaisser | Left to collect | Outstanding |
| Livraison | Delivery | Shipping |
| Pose | Installation | Fitting |
| Visite, prise de mesures | Visit, measuring visit | Appointment (only for showroom visits) |
| SAV | After-sales | Support, SAV |
| Avis | Review | Feedback |
| Relancer, relance | Follow up, follow-up | Chase, remind |
| Rappel | Reminder | |

## The workshop

| French | English | Not |
|---|---|---|
| Atelier | Workshop | Atelier |
| Étape | Stage | Step, phase |
| Matériau, matière | Material | |
| Fournisseur | Supplier | Vendor |
| Bon de commande (stock) | Purchase order | |
| Inventaire | Stock count | Inventory |
| Coursier, transporteur | Courier | Carrier |
| Contre-remboursement | Cash on delivery | COD |

## People and roles

| French | English |
|---|---|
| Propriétaire | Owner |
| Gérant | Manager |
| Atelier (rôle) | Workshop |
| Artisan | Maker |
| Comptable | Accountant |
| Client, particulier, professionnel | Client, private client, business client |

## The admin itself

| French | English | Not |
|---|---|---|
| Réglages | Settings | Preferences |
| Fiche | Page | Record, sheet |
| Site | Website | Site |
| En ligne | Live | Online |
| Masquer, caché | Hide, hidden | |
| Relu (journal) | Checked | Reviewed (that word is taken by client reviews) |
| Accueil | Today | Home, dashboard |
| Couper l'accès | Cut access | Revoke, ban |
| Enregistrer | Save | |
| Rechargez la page | Reload the page | Refresh |
| Réessayez | Try again | Retry |

## Money and numbers

- Currency: **DH**, in French and in English, as in the shop; never "MAD" or "dirhams" (the owner's choice, 2026-12-23, CON-436). Only machines read `MAD`, the ISO code: the product data for search engines (`lib/ld.ts`). A person may still type either.
- Numbers, money and dates keep the French format in English too: `1 490 DH`, `15/12/2026`. A figure then reads the same on every screen, PDF and export.
- TTC is "includes VAT", HT is "before VAT".

## Style

- Short words over long ones: "pick" or "choose", not "select an option".
- Say what to do next: "Reload the page, then make your change again."
- Quotes are “curly”, as in French « … ».
- No "please". The French has no "s'il vous plaît" either.
