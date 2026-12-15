"use client";
import { useT } from "@/app/admin/Providers";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { quietLook, toast } from "@/components/admin/ui";
import { setProductOnline } from "./actions";

/**
 * Takes a product off the site or puts it back. Says so in a toast with Undo, since the row then
 * moves to the other tab and leaves the screen (CON-75). A refusal stays in a toast too: there is
 * no field to put it next to.
 */
export function OnlineButton({ id, name, active }: { id: string; name: string; active: boolean }) {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const set = (on: boolean, undo: boolean) =>
    start(async () => {
      const r = await setProductOnline(id, on);
      if (r.error) {
        toast(t(r.error));
        return;
      }
      router.refresh();
      if (!undo) toast(on ? `${name} est de nouveau en ligne` : `${name} est masqué du site`, { action: { label: "Annuler", onAction: () => set(!on, true) } });
    });
  return (
    <button type="button" className={quietLook} disabled={pending} onClick={() => set(!active, false)}
      aria-label={`${active ? "Masquer" : "Remettre en ligne"} : ${name}`} data-product-online={active ? "hide" : "show"}>
      {active ? t("Masquer") : t("Remettre en ligne")}
    </button>
  );
}
