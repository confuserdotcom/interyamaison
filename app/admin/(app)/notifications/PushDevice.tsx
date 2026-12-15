"use client";
import { useT } from "@/app/admin/Providers";
import { useEffect, useState, useTransition } from "react";
import { FormSection, metaLook, primaryLook } from "@/components/admin/ui";
import { Alert } from "../../Alert";
import { subscribe } from "./actions";

type State = "checking" | "unsupported" | "ios-guide" | "denied" | "ready" | "on";
const key = (b64: string) => {
  const s = atob((b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};
const label = () => {
  const u = navigator.userAgent;
  return /iPhone/.test(u) ? "iPhone" : /iPad/.test(u) ? "iPad" : /Android/.test(u) ? "Android" : /Mac/.test(u) ? "Mac" : /Windows/.test(u) ? "PC" : "Appareil";
};

export function PushDevice({ publicKey, endpoints, onChanged }: { publicKey: string; endpoints: string[]; onChanged?: () => void }) {
  const t = useT();
  const [state, setState] = useState<State>("checking");
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  useEffect(() => {
    (async () => {
      const ios = /iPhone|iPad/.test(navigator.userAgent);
      const installed = matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return setState(ios && !installed ? "ios-guide" : "unsupported");
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.register("/admin-sw.js", { scope: "/admin/" });
      const sub = await reg.pushManager.getSubscription();
      setState(sub && endpoints.includes(sub.endpoint) ? "on" : "ready");
    })().catch(() => setState("unsupported"));
  }, [endpoints]);

  const turnOn = () => start(async () => {
    setError(null);
    try {
      if ((await Notification.requestPermission()) !== "granted") return setState("denied");
      const reg = await navigator.serviceWorker.register("/admin-sw.js", { scope: "/admin/" });
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key(publicKey) }));
      const j = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
      const r = await subscribe({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, label: label() });
      if (r.ok) { setState("on"); onChanged?.(); }
      else setError(t("L'activation n'a pas marché. Réessayez."));
    } catch {
      setError(t("L'activation n'a pas marché sur ce navigateur."));
    }
  });

  return (
    <FormSection title={t("Cet appareil")} data-push-state={state}>
      {state === "checking" && <p className={metaLook}>{t("Vérification de cet appareil…")}</p>}
      {state === "on" && <Alert kind="ok">{t("Cet appareil reçoit les notifications.")}</Alert>}
      {state === "ready" && (
        <div>
          <button type="button" className={primaryLook} onClick={turnOn} disabled={busy} data-push-on>{t("Activer sur cet appareil")}</button>
        </div>
      )}
      {state === "denied" && (
        <Alert kind="bad">
          {t("Les notifications sont bloquées pour ce site. Autorisez-les dans les réglages du navigateur (le cadenas à côté de l'adresse), puis rechargez la page.")}
        </Alert>
      )}
      {state === "unsupported" && (
        <p className={metaLook}>
          {t("Ce navigateur ne reçoit pas de notifications. Sur Android, utilisez Chrome ; sur iPhone, ajoutez d'abord l'admin à l'écran d'accueil.")}
        </p>
      )}
      {state === "ios-guide" && (
        <div className="flex flex-col gap-2" data-ios-guide>
          <p className="text-sm font-medium text-[var(--color-text-primary)]">
            {t("Sur iPhone, ajoutez d'abord l'admin à l'écran d'accueil :")}
          </p>
          <ol className="m-0 flex list-decimal flex-col gap-1.5 pl-5 text-sm text-[var(--color-text-secondary)]">
            <li>{t("Touchez le bouton Partager, en bas de Safari.")}</li>
            <li>{t("Choisissez « Sur l'écran d'accueil », puis « Ajouter ».")}</li>
            <li>{t("Ouvrez Interya depuis l'écran d'accueil et revenez sur cette page.")}</li>
          </ol>
        </div>
      )}
      {error && <Alert kind="bad">{error}</Alert>}
    </FormSection>
  );
}
