import type { Cap } from "@/lib/admin/permissions/matrix";

/** each tab names the capabilities its page asks for, so a role only sees the tabs it can open */
export const SETTINGS_TABS: { href: string; label: string; caps: Cap[] }[] = [
  { href: "/admin/settings", label: "L'atelier", caps: ["automations", "users.manage", "company.manage"] },
  { href: "/admin/settings/users", label: "Équipe", caps: ["users.manage"] },
  { href: "/admin/settings/billing", label: "Facturation", caps: ["invoices.write"] },
  { href: "/admin/settings/automations", label: "Automatisations", caps: ["automations"] },
  { href: "/admin/settings/services", label: "Services externes", caps: ["catalogue.write"] },
  { href: "/admin/settings/ai", label: "IA", caps: ["automations"] },
  { href: "/admin/settings/demo", label: "Démo", caps: ["practice.wipe"] },
];
