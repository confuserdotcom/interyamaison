"use client";
import { useT } from "@/app/admin/Providers";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { quietLook, toast } from "@/components/admin/ui";
import { kitText } from "@/components/admin/ui/strings";
import { setProductOnline } from "./actions";

const UNDO_MS = 10_000;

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
        toast.error(t(r.error));
        return;
      }
      router.refresh();
      // 10 s, and paused while the pointer or the focus is on it: time to read it and change one's mind (WCAG 2.2.1, CON-178)
      if (!undo) toast(on ? t("{name} est de nouveau en ligne", { name }) : t("{name} est masqué du site", { name }), { duration: UNDO_MS, action: { label: kitText(t.lang).undo, onAction: () => set(!on, true) } });
    });
  return (
    <button type="button" className={quietLook} disabled={pending} onClick={() => set(!active, false)}
      aria-label={`${active ? t("Masquer") : t("Remettre en ligne")} : ${name}`} data-product-online={active ? "hide" : "show"}>
      {active ? t("Masquer") : t("Remettre en ligne")}
    </button>
  );
}
