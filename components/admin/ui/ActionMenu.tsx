"use client";
import { useKitLang } from "@/lib/admin/lang-context";

import { MoreMenu } from "@astryxdesign/core/MoreMenu";
import type { DropdownMenuOption } from "@astryxdesign/core/DropdownMenu";
import { kitText, type AdminLang } from "@/lib/admin/ui/strings";

export type ActionMenuItem = DropdownMenuOption;

/**
 * The "…" menu for everything that is not the next step (principle 1: one primary button,
 * the rest here). Opens as a bottom sheet on a phone so items are thumb-sized.
 * Destructive items use `variant: "destructive"` and go last, after a divider.
 */
export function ActionMenu({ items, label, lang: forcedLang }: { items: ActionMenuItem[]; label?: string; lang?: AdminLang }) {
  const lang = useKitLang(forcedLang);
  // Astryx makes the trigger 44px only below its own phone width (~640px); the admin counts a
  // phone up to 768px (a small tablet, or a desktop at 200% zoom), so lift it there too.
  return (
    <span className="contents max-md:[&_button]:min-h-11 max-md:[&_button]:min-w-11">
      <MoreMenu items={items} label={label ?? kitText(lang).more} presentation="adaptive" alignment="end" />
    </span>
  );
}
