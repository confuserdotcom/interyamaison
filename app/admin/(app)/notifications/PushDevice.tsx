"use client";
import { useEffect, useState, useTransition } from "react";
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

export function PushDevice({ publicKey, endpoints }: { publicKey: string; endpoints: string[] }) {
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
      if (r.ok) setState("on"); else setError("L'activation n'a pas marché. Réessayez.");
    } catch {
      setError("L'activation n'a pas marché sur ce navigateur.");
    }
  });

  return (
    <section className="card push-device" data-push-state={state}>
      {state === "on" && <p className="alert alert-good">Cet appareil reçoit les notifications.</p>}
      {state === "ready" && <button type="button" className="btn" onClick={turnOn} disabled={busy} data-push-on>Activer sur cet appareil</button>}
      {state === "denied" && <p className="alert alert-bad" role="alert">Les notifications sont bloquées pour ce site. Autorisez-les dans les réglages du navigateur (le cadenas à côté de l&apos;adresse), puis rechargez la page.</p>}
      {state === "unsupported" && <p className="meta">Ce navigateur ne reçoit pas de notifications. Sur Android, utilisez Chrome ; sur iPhone, ajoutez d&apos;abord l&apos;admin à l&apos;écran d&apos;accueil.</p>}
      {state === "ios-guide" && (
        <div data-ios-guide>
          <p><strong>Sur iPhone, ajoutez d&apos;abord l&apos;admin à l&apos;écran d&apos;accueil :</strong></p>
          <ol className="steps">
            <li>Touchez le bouton Partager, en bas de Safari.</li>
            <li>Choisissez « Sur l&apos;écran d&apos;accueil », puis « Ajouter ».</li>
            <li>Ouvrez Interya depuis l&apos;écran d&apos;accueil et revenez sur cette page.</li>
          </ol>
        </div>
      )}
      {error && <p className="alert alert-bad" role="alert">{error}</p>}
    </section>
  );
}
