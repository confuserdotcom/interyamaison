"use client";
import { useFormStatus } from "react-dom";
import { useT } from "@/app/admin/Providers";
import { primaryLook } from "@/components/admin/ui/looks";

/** waits after the first tap: a second one would send a token that has just been used */
export function OpenButton() {
  const t = useT();
  const { pending } = useFormStatus();
  return <button className={`${primaryLook} w-full`} data-open-link disabled={pending}>{pending ? t("Ouverture…") : t("Continuer")}</button>;
}
