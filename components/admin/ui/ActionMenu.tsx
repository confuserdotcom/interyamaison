"use client";

import { MoreMenu } from "@astryxdesign/core/MoreMenu";
import type { DropdownMenuOption } from "@astryxdesign/core/DropdownMenu";
import { kitText, type AdminLang } from "@/lib/admin/ui/strings";

export type ActionMenuItem = DropdownMenuOption;

/**
 * The "…" menu for everything that is not the next step (principle 1: one primary button,
 * the rest here). Opens as a bottom sheet on a phone so items are thumb-sized.
 * Destructive items use `variant: "destructive"` and go last, after a divider.
 */
export function ActionMenu({ items, label, lang = "fr" }: { items: ActionMenuItem[]; label?: string; lang?: AdminLang }) {
  return <MoreMenu items={items} label={label ?? kitText(lang).more} presentation="adaptive" alignment="end" />;
}
