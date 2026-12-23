"use client";
import { useT } from "@/app/admin/Providers";
import { useActionState, useEffect, useRef, useState } from "react";
import { metaLook, primaryLook } from "@/components/admin/ui/looks";
import { Alert } from "../../Alert";
import { type Enroll, startEnroll, verifyCode } from "../actions";
import { CodeField } from "../CodeField";

export function SetupForm() {
  const t = useT();
  const [enroll, setEnroll] = useState<Enroll | null>(null);
  const [state, action, pending] = useActionState(verifyCode, {});
  const started = useRef(false);
  useEffect(() => {
    // once only: development runs effects twice, and each call replaces the last code
    if (started.current) return;
    started.current = true;
    startEnroll().then(setEnroll, () => setEnroll({ error: t("Impossible de préparer le code. Rechargez la page.") }));
  }, [t]);
  if (!enroll) return <p role="status" className={metaLook}>{t("Préparation du code…")}</p>;
  if ("error" in enroll) return <Alert kind="bad">{enroll.error}</Alert>;
  return (
    <form action={action} className="flex flex-col gap-4">
      <ol className="m-0 flex list-decimal flex-col gap-1 pl-5 text-sm text-[var(--color-text-secondary)]">
        <li>{t("Installez Google Authenticator ou Microsoft Authenticator sur votre téléphone.")}</li>
        <li>{t("Dans l'application, ajoutez un compte et scannez ce code.")}</li>
        <li>{t("Entrez le code à 6 chiffres qu'elle affiche.")}</li>
      </ol>
      {/* Supabase returns the QR code as an SVG data URL */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="mx-auto rounded-[var(--radius-element)] border border-[var(--color-border)] bg-white p-2" src={enroll.qr} alt={t("Code QR à scanner avec l'application d'authentification")} width={200} height={200} />
      <p className={metaLook}>{t("Tout sur le même téléphone ? Ouvrez « Saisir la clé à la main », copiez la clé, puis collez-la dans l'application.")}</p>
      <details className="text-sm">
        <summary className="flex min-h-11 cursor-pointer items-center font-medium md:min-h-9">{t("Saisir la clé à la main")}</summary>
        <code className="block rounded-[var(--radius-element)] border border-[var(--color-border)] bg-[var(--color-background-muted)] px-2 py-1 font-mono text-sm break-all" data-secret>{enroll.secret}</code>
      </details>
      <input type="hidden" name="factorId" value={enroll.factorId} />
      <CodeField label={t("Code affiché par l'application")} />
      {state.error && <Alert kind="bad">{state.error}</Alert>}
      <button className={`${primaryLook} w-full`} data-verify disabled={pending}>{pending ? t("Vérification…") : t("Activer le code")}</button>
    </form>
  );
}
