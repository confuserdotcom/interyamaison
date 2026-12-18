# 0027. A client sends the proof of payment, a person confirms the money

- Status: Accepted
- Date: 2026-12-17
- Decided by: the owner (notes of 17 December 2026; yes to the live migration the same day)
- Linear: CON-298

## Context

A bank transfer, CashPlus and Wafacash tell the site nothing. The client was asked to send a photo of
the receipt on WhatsApp, where it was not tied to the order, and nobody could see which were waiting.

## Decision

1. **The order page takes the receipt** (photo, screenshot or PDF, 10 MB). It goes to a private bucket,
   `receipts`, on a one-time link, and `shop_receipts` ties it to the order with the amount asked for.
2. **A receipt never marks anything as paid.** A picture can be edited or used twice. Only
   `confirm_shop_receipt` writes a payment, for somebody who may record payments, after they looked at
   the account. It is one row of the one ledger (ADR 0020), with the amount that really arrived.
3. **Refusing needs a reason**, which the client reads on the order page. They can then send another.
4. **One receipt waits at a time**, ten at most per order. The database refuses an order that is
   cancelled, paid, or paid another way, so the rule holds whoever calls it.
5. **The method is written as a transfer**, with "CashPlus" or "Wafacash" in the note. The list of
   methods stays as it is: the accounts count the three alike.
6. **Automatic confirmation is another decision.** It needs a payment company that calls the site, and
   a contract.
7. **Stand-in payment details are never shown.** While the bank details or the name for CashPlus are the
   ones the settings start with, the order page says they will be sent on WhatsApp.

## Consequences

- Migration `20261230000001_shop_receipts.sql`. It only adds, so it is applied before the code. The order
  page reads the new table: the code must not go live first.
- Receipts hold personal and bank details: the bucket is private, the team opens them on links that last
  an hour, and the nightly backup covers the bucket like the others.
- A file whose second step never came is swept a day later by `orphan_files`.
