# 0028. The team writes down a request for a client who phones or walks in

- Status: Accepted
- Date: 2026-12-18
- Decided by: the session working on CON-313, under the owner's standing go-ahead for routine work; the live migration waits for the owner's yes
- Linear: CON-313

## Context

A client card is only made by a first request, and a request only came from the website's forms or
from an unknown WhatsApp number. A client who called the atelier or came to the showroom could not be
entered, though the new-appointment page already told the team to "note the request".

## Decision

1. **Three new request sources:** `phone`, `showroom` and `other`, next to `configurator`, `contact`,
   `pro` and `whatsapp`. The source is how the client asked, so the inbox's "Canal" filter, the
   dashboard and the request page read them like the others. WhatsApp written down by hand uses
   the existing `whatsapp`.
2. **One way in: `enter_request(p)`**, a `security definer` function for the signed-in team with
   `sales.write`. `requests` and `clients` keep no insert policy. It finds the client by phone the way
   `submit_request()` does, and never overwrites the card: only a missing e-mail or city is filled.
   A phone number is required, because it is the card's key. A blocked client gets no request, and the
   form says so (the website files theirs as spam instead).
3. **Sizes go in the request's text** ("Dimensions : 80 × 120 cm"), where the quote is written from.
   No new column: the website's contact form carries sizes in its text too.
4. The request starts as `new` and is followed like any other: reply, appointment, quote.

## Consequences

- An enum value cannot be removed easily. These three are added in a migration of their own,
  because a new value cannot be used in the transaction that adds it.
- Every `switch` on the source names the new values (`lib/requests/labels.ts` `SOURCE`, the inbox
  view, the request page's "a demandé au téléphone / au showroom").
