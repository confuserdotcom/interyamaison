"use client";
import { Compass, Keyboard, ListChecks, PanelRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useT } from "@/app/admin/Providers";
import { openKeys, toast } from "@/components/admin/ui";
import { saveGuideHidden } from "@/lib/admin/prefsActions";
import { quietLook } from "@/components/admin/ui/looks";
import { cn } from "@/lib/admin/cn";
import { openHelp, openTour } from "./Help";

/** the help page's tools: search in the panel (beside any page), the keyboard shortcuts, and the set-up guide back once hidden */
export function HelpTools({ guideHidden }: { guideHidden: boolean }) {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const showGuide = () => start(async () => {
    const r = await saveGuideHidden(false).catch(() => ({ ok: false }));
    if (r.ok) router.push("/admin");
    else toast.error(t("Le guide n'a pas pu être affiché. Réessayez."));
  });
  return (
    <div className="flex flex-wrap gap-2 max-sm:[&>*]:flex-1" data-help-tools>
      <button type="button" className={cn(quietLook, "gap-1.5")} onClick={() => openHelp()} data-help-search-open>
        <PanelRight aria-hidden="true" size={16} strokeWidth={1.75} />{t("Chercher dans l'aide")}
      </button>
      <button type="button" className={cn(quietLook, "gap-1.5")} onClick={() => openTour()} data-help-tour>
        <Compass aria-hidden="true" size={16} strokeWidth={1.75} />{t("Visite guidée")}
      </button>
      <button type="button" className={cn(quietLook, "gap-1.5")} onClick={() => openKeys()}>
        <Keyboard aria-hidden="true" size={16} strokeWidth={1.75} />{t("Raccourcis clavier")}
      </button>
      {guideHidden && (
        <button type="button" className={cn(quietLook, "gap-1.5")} onClick={showGuide} disabled={pending} data-guide-show>
          <ListChecks aria-hidden="true" size={16} strokeWidth={1.75} />{t("Afficher le guide de démarrage")}
        </button>
      )}
    </div>
  );
}
