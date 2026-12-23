import { SHARED } from "./en/shared";
import { ASSISTANT } from "./en/assistant";
import { ASSISTANT_COST } from "./en/assistantCost";
import { AUTH } from "./en/auth";
import { CATALOGUE } from "./en/catalogue";
import { CLIENTS } from "./en/clients";
import { DASHBOARD } from "./en/dashboard";
import { DELIVERIES } from "./en/deliveries";
import { HELP } from "./en/help";
import { INBOX } from "./en/inbox";
import { INVOICES } from "./en/invoices";
import { JOURNAL } from "./en/journal";
import { NOTIFICATIONS } from "./en/notifications";
import { ORDERS } from "./en/orders";
import { PRODUCTION } from "./en/production";
import { QUOTES } from "./en/quotes";
import { REVIEWS } from "./en/reviews";
import { SAV } from "./en/sav";
import { SETTINGS } from "./en/settings";
import { STOCK } from "./en/stock";

/**
 * English for every French text in the admin, keyed by the French exactly as written in the code
 * (ADR 0017). Words follow docs/ADMIN-GLOSSARY.md: one plain English word per idea, the same one
 * everywhere. One file per area in ./en; a key used in several areas sits in "shared".
 */
export const EN: Record<string, string> = {
  ...SHARED,
  ...ASSISTANT,
  ...ASSISTANT_COST,
  ...AUTH,
  ...CATALOGUE,
  ...CLIENTS,
  ...DASHBOARD,
  ...DELIVERIES,
  ...HELP,
  ...INBOX,
  ...INVOICES,
  ...JOURNAL,
  ...NOTIFICATIONS,
  ...ORDERS,
  ...PRODUCTION,
  ...QUOTES,
  ...REVIEWS,
  ...SAV,
  ...SETTINGS,
  ...STOCK,
};
