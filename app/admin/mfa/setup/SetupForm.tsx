"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { Alert } from "../../Alert";
import { type Enroll, startEnroll, verifyCode } from "../actions";
import { CodeField } from "../CodeField";

export function SetupForm() {
  const [enroll, setEnroll] = useState<Enroll | null>(null);
  const [state, action, pending] = useActionState(verifyCode, {});
  const started = useRef(false);
  useEffect(() => {
    // once only: development runs effects twice, and each call replaces the last code
    if (started.current) return;
    started.current = true;
    startEnroll().then(setEnroll, () => setEnroll({ error: "Impossible de préparer le code. Rechargez la page." }));
  }, []);
  if (!enroll) return <p role="status" className="muted">Préparation du code…</p>;
  if ("error" in enroll) return <Alert kind="bad">{enroll.error}</Alert>;
  return (
    <form action={action} className="stack">
      <ol className="steps">
        <li>Installez Google Authenticator ou Microsoft Authenticator sur votre téléphone.</li>
        <li>Dans l&apos;application, ajoutez un compte et scannez ce code.</li>
        <li>Entrez le code à 6 chiffres qu&apos;elle affiche.</li>
      </ol>
      {/* Supabase returns the QR code as an SVG data URL */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="qr" src={enroll.qr} alt="Code QR à scanner avec l'application d'authentification" width={200} height={200} />
      <details>
        <summary>Saisir la clé à la main</summary>
        <code data-secret>{enroll.secret}</code>
      </details>
      <input type="hidden" name="factorId" value={enroll.factorId} />
      <CodeField label="Code affiché par l'application" />
      {state.error && <Alert kind="bad">{state.error}</Alert>}
      <button className="btn btn-block" data-verify disabled={pending}>{pending ? "Vérification…" : "Activer le code"}</button>
    </form>
  );
}
