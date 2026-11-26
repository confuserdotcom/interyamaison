# Interya admin: owner briefing and demo

## What to tell the owner

1. **What it is.** A private back office at https://interyamaison.vercel.app/admin.
   Every request from the website lands there, and the atelier runs the whole job
   from it: request, quote, order, production, delivery, payment, stock.
2. **Who can get in.** Only people the manager invites. Nobody can sign up alone.
   Each person logs in with a password (10+ characters) and a 6-digit code from an
   authenticator app on their phone.
3. **Two roles.**
   - **Gérant (manager):** sees everything, including purchase prices, costs and
     margins; edits materials and suppliers; invites the team.
   - **Équipe (staff):** works requests, orders, production, deliveries and stock
     moves; never sees costs or margins.
4. **The client never needs an account.** Each order has a private tracking link
   (`/suivi/...`). The client opens it to see progress, accept a quote and pay.
5. **Stock follows the orders by itself.** When a quote is accepted, the glass,
   frame, LED and the rest are reserved for that order. When the "cut" step is
   ticked in production, they are counted as used. If an order is cancelled, they
   go back on the shelf. The home page warns when a material falls under its minimum.
6. **What they must give us before launch:**
   - their real prices per material (to see true margins);
   - their suppliers' names and delivery times;
   - the stock count on day one;
   - the names and emails of the people to invite;
   - for card payments: the CMI merchant keys from their bank;
   - optionally, a sending email address (for French emails and more than a few
     emails an hour).
7. **Data and safety.** Data lives in Supabase (EU, Ireland). Every change is logged
   with who did it and when. Two people editing the same record cannot overwrite
   each other: the second one is asked to reload.

## Demo script (about 10 minutes, on a phone)

Prepare: log in as manager, have one test request already sent from the website.

1. **Home page.** Today's work at a glance: new requests, orders in production,
   deliveries due, low stock.
2. **A request comes in.** Send one from the public configurator on your own phone,
   show it arriving in Demandes with the mirror's size, shape, glass and frame.
3. **Quote.** Turn the request into a quote, adjust a price, send it. Show the
   client link it creates.
4. **Client accepts.** Open the client link in a private window, accept the quote.
   Back in the admin, the order exists, numbered `C-2026-....`.
5. **Stock reacts.** Open the order: the Matériaux card lists the glass and frame
   reserved for it. As manager, show the cost and the margin. Open Stock: the
   reserved quantity moved from "libre" to "réservé".
6. **Production.** Tick the steps. Ticking "Découpe" marks the materials as used.
7. **Delivery.** Plan the trip, mark it delivered. The client link shows "livré".
8. **Payment.** Show the payment link (card via CMI once the bank keys are in).
9. **Staff view.** Log in as a staff member: same screens, no prices or margins.
10. **Low stock.** Count a material below its minimum: the home page warns at once.

Close with the list from point 6 above: that is all we need from them.
