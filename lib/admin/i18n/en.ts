import { SHARED } from "./en/shared";
import { CLIENTS } from "./en/clients";
import { INBOX } from "./en/inbox";
import { INVOICES } from "./en/invoices";
import { ORDERS } from "./en/orders";
import { QUOTES } from "./en/quotes";
import { SAV } from "./en/sav";

/**
 * English for every French text in the admin, keyed by the French exactly as written in the code
 * (ADR 0017). Words follow docs/ADMIN-GLOSSARY.md: one plain English word per idea, the same one
 * everywhere. One file per area in ./en; a key used in several areas sits in "shared".
 */
export const EN: Record<string, string> = {
  ...SHARED,
  ...CLIENTS,
  ...INBOX,
  ...INVOICES,
  ...ORDERS,
  ...QUOTES,
  ...SAV,
};
