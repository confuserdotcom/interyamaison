# 0014. Which options go together: "not with" rules stored on the product

- Status: Accepted (2026-12-14, built in CON-165 and CON-168)
- Date: 2026-12-14
- Decided by: Claude (Opus 5.5), under the owner's standing go-ahead of 2026-12-14 ("take the smartest decisions"). It adds no rule and changes no price. Every real rule comes from the atelier's answers (OWNER_QUESTIONS.md, part C).
- Linear: CON-164 (design). Carried out in CON-165 (engine and server) and CON-168 (buy box).

## Context

- A catalogue product is sold by size, finish and option groups (`lib/shop/catalog.ts:37-50`). Any combination is accepted today:
  - `resolveChoices` checks only that each value exists (`lib/shop/choices.ts:25`);
  - `priceLine` checks the same at checkout (`lib/shop/order.ts:96-100`).
- The atelier may refuse some pairs. The questions are open (OWNER_QUESTIONS.md, C1 to C5): anti-fog without LED, LED on a floor mirror, tinted glass with a backlight, sizes a shape cannot have.
- The 3D studio has rules, but they are code that follows from geometry: `normalize` and `extrasOf` (`lib/mirror.ts:166, 228`). They change a specification into one the studio can draw.
- Product data lives in `products.data` and is edited by the team in the admin and in the sheets (CON-154), not by a developer.
- Once a combination is on an order, it is a promise to the client. A rule that changes a paid order behind the client's back breaks the data-safety and money rules of AGENTS.md.

## Options

1. **Rules in code, per product or per family**, like `normalize`.
   - Good: as strong as needed.
   - Bad:
     - Only a developer can change one.
     - They differ by product, so the code would branch on slugs.
     - The atelier's answers would wait for a deploy.
2. **A list of allowed combinations.**
   - Good: plain to read for a small product.
   - Bad:
     - It grows with every option: 3 sizes × 4 finishes × 2 × 3 is already 72 lines.
     - Each new value means editing every line.
3. **"Not with" rules on the product, as data.** Each rule says that if these values are chosen, these other values are not allowed, and why.
   - Good:
     - It matches how the atelier speaks ("anti-fog needs a LED").
     - One rule covers any number of combinations.
     - It can be checked against the product's own options when it is saved.
   - Bad:
     - It cannot say "this pair costs more" (C5).
     - Many rules together can leave a value that nothing can reach, so the save must check for that.
4. **A constraint solver** (SAT or CSP library).
   - Good: expresses anything.
   - Bad:
     - A heavy dependency for a catalogue of tens of products.
     - The owner could not read the rules.

## Decision

Option 3.

### The rule

```ts
type OptionRule = {
  if: Record<string, string>;      // every one of these chosen…
  not: Record<string, string[]>;   // …and none of these may be chosen
  why: T;                          // shown to the client and the team, fr and en
};
Product.rules?: OptionRule[];
```

- Keys are option group ids, plus the reserved `size` (a variant id) and `finish`.
- *Example only, not a rule of the atelier:* `{ if: { led: "none" }, not: { antifog: ["yes"] }, why: { fr: "L'anti-buée demande une LED.", en: "Anti-fog needs a LED." } }`.

### One function, used everywhere

- `ruleErrors(product, configuration)` returns the rules a configuration breaks. It is pure and lives in `lib/shop/rules.ts`, next to `settle` (the buy box) and `checkRules` (save and sheets).
- `resolveConfiguration(product, sent)` checks the size, the finish, the choices and the rules. It returns the configuration or the reason it is refused. It is used by:
  - `priceLine` at checkout;
  - the studio link;
  - the buy box.

### What each place does

- **Server (checkout, saved carts, links)**: it **refuses** a configuration that breaks a rule, exactly as it refuses an unknown value (CON-99). It never corrects one silently, because the client must see what they are buying.
- **Buy box**:
  - Choosing a value is always allowed.
  - Any other choice that clashes moves to its first allowed value, in the product's order.
  - A polite live region says which one moved and why, using the rule's `why`.
  - The price shown is `priceFor`'s for the moved configuration.

  This mirrors the studio's `extrasOf`, which also puts clashing extras back, and never leaves a dead end.
- **Admin on save, and `npm run catalogue:check`** refuse:
  - a rule naming a group or value the product does not offer;
  - a rule with an empty `why` in either language;
  - a product whose opening configuration (`defaultChoices`, first size, first finish) breaks a rule;
  - a value that no allowed configuration can reach.
- **Coverage** (ARCHITECTURE.md section 2) leaves out the configurations that a rule forbids.

### What a rule does not do

- **It does not change a price.** A pair that costs more together is a pricing question for the owner, and is priced by `priceFor` as its own value or size, never by a rule.
- **It does not replace the studio's `normalize`.** The studio's rules follow from geometry and stay in code.
- **It does not exist until the atelier says so.** The list starts empty on every product.

## Consequences

- **Easier:**
  - The atelier's answers become data that the team can enter, through the sheets (`rules.csv`) and later the admin editor.
  - Checkout can never sell a pair the atelier refuses.
- **Harder:**
  - The save check must enumerate configurations to find values nothing can reach. It is capped, and refuses a product so large that the check cannot finish. At today's sizes (at most tens of combinations) the cap is never reached.
- **Saved carts and links** made before a rule is added are refused at checkout with the rule's reason, and the buy box moves them on open. No stored order is touched, because orders keep their own words and price.
- **To undo:** `rules` is optional. Removing it brings back today's behaviour, and no order changes.
