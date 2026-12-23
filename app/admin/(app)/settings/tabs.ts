import { fr } from "@/lib/admin/i18n/core";
import type { Cap } from "@/lib/admin/permissions/matrix";

/** each tab names the capabilities its page asks for, so a role only sees the tabs it can open */
export const SETTINGS_TABS: { href: string; label: string; caps: Cap[] }[] = [
  { href: "/admin/settings", label: fr("L'atelier"), caps: ["automations", "users.manage", "company.manage"] },
  { href: "/admin/settings/home", label: fr("Page d'accueil"), caps: ["company.manage"] },
  { href: "/admin/settings/users", label: fr("Équipe"), caps: ["users.manage"] },
  { href: "/admin/settings/billing", label: fr("Facturation"), caps: ["invoices.write"] },
  { href: "/admin/settings/automations", label: fr("Automatisations"), caps: ["automations"] },
  { href: "/admin/settings/services", label: fr("Services externes"), caps: ["catalogue.write"] },
  { href: "/admin/settings/ai", label: fr("IA"), caps: ["automations"] },
  { href: "/admin/settings/assistant", label: fr("Assistant"), caps: ["automations"] },
  // owner and manager, the two roles the database lets read `activity`
  { href: "/admin/settings/history", label: fr("Historique"), caps: ["automations"] },
  { href: "/admin/settings/demo", label: fr("Démo"), caps: ["practice.wipe"] },
];
