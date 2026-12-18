"use client";
import { Keyboard, PanelRight } from "lucide-react";
import { useT } from "@/app/admin/Providers";
import { openKeys } from "@/components/admin/ui";
import { quietLook } from "@/components/admin/ui/looks";
import { cn } from "@/lib/admin/cn";
import { openHelp } from "./Help";

/** the help page's two tools: search in the panel (beside any page), and the keyboard shortcuts */
export function HelpTools() {
  const t = useT();
  return (
    <div className="flex flex-wrap gap-2 max-sm:[&>*]:flex-1" data-help-tools>
      <button type="button" className={cn(quietLook, "gap-1.5")} onClick={() => openHelp()} data-help-search-open>
        <PanelRight aria-hidden="true" size={16} strokeWidth={1.75} />{t("Chercher dans l'aide")}
      </button>
      <button type="button" className={cn(quietLook, "gap-1.5")} onClick={() => openKeys()}>
        <Keyboard aria-hidden="true" size={16} strokeWidth={1.75} />{t("Raccourcis clavier")}
      </button>
    </div>
  );
}
