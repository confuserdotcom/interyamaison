"use client";
import { useMediaQuery } from "@astryxdesign/core/hooks";
import { CircleHelp, Lightbulb } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { useT } from "@/app/admin/Providers";
import { quietLook } from "@/components/admin/ui/looks";
import { cn } from "@/lib/admin/cn";
import { markSeen } from "@/lib/admin/prefsActions";
import { said } from "@/lib/admin/help/find";
import { hintFor } from "@/lib/admin/tour";
import type { Role } from "@/lib/auth/access";
import { openHelp } from "./Help";

// tips put away in this visit: the frame's "seen" list was read once, when the admin opened
const putAway = new Set<string>();
const mounted = () => () => {};

/**
 * A page's first-visit tip (CON-310, step 3): one line on a move the page does not say by itself,
 * above the page, until "Compris". Saved as seen on the person's own row, so it never comes back.
 */
export function FirstHint({ path, role, seen }: { path: string; role: Role; seen: readonly string[] }) {
  const t = useT();
  const phone = useMediaQuery("(max-width: 767px)", false);
  // the screen's size is only known in the browser: no tip in the first paint, so none flashes on a phone
  const ready = useSyncExternalStore(mounted, () => true, () => false);
  const [, redraw] = useState(0);
  const hint = ready ? hintFor(path, role, [...seen, ...putAway], { phone }) : null;
  if (!hint) return null;
  const done = () => { putAway.add(`hint:${hint.id}`); redraw((n) => n + 1); void markSeen(`hint:${hint.id}`).catch(() => {}); };
  return (
    <aside
      className="flex flex-col gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background-card)] p-3 sm:flex-row sm:items-center sm:gap-4 sm:p-4"
      aria-label={t("Astuce")} data-first-hint={hint.id}
    >
      <p className="flex min-w-0 flex-1 items-start gap-2.5 text-sm leading-relaxed">
        <Lightbulb aria-hidden="true" size={18} strokeWidth={1.75} className="mt-0.5 shrink-0 text-[var(--color-icon-accent)]" />
        <span>{said(hint.text[t.lang], t.lang)}</span>
      </p>
      <div className="flex shrink-0 gap-2 max-sm:[&>*]:flex-1">
        {hint.help && (
          <button type="button" className={cn(quietLook, "gap-1.5")} onClick={() => openHelp(hint.help)} data-first-hint-help>
            <CircleHelp aria-hidden="true" size={16} strokeWidth={1.75} />{t("Comment faire")}
          </button>
        )}
        <button type="button" className={quietLook} onClick={done} data-first-hint-ok>{t("Compris")}</button>
      </div>
    </aside>
  );
}
