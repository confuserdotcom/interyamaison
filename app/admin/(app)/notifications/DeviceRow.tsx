"use client";
import { useActionState } from "react";
import { type PushState, testPush, unsubscribe } from "./actions";

const day = (iso: string) => new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "Africa/Casablanca" }).format(new Date(iso));

export function DeviceRow({ id, label, since }: { id: string; label: string; since: string }) {
  const [s, act, busy] = useActionState<PushState, FormData>(unsubscribe, { seq: 0 });
  return (
    <li data-push-device={id} className="device-row">
      <span><strong>{label}</strong> <span className="meta">depuis le {day(since)}</span></span>
      <form action={act}>
        <input type="hidden" name="id" value={id} /><input type="hidden" name="seq" value={s.seq} />
        <button className="btn btn-quiet btn-small" disabled={busy} data-push-remove>Retirer</button>
      </form>
      {s.error && <p className="alert alert-bad" role="alert">{s.error}</p>}
    </li>
  );
}

export function TestButton() {
  const [s, act, busy] = useActionState<PushState, FormData>(testPush, { seq: 0 });
  return (
    <form action={act}>
      <input type="hidden" name="seq" value={s.seq} />
      <button className="btn btn-quiet" disabled={busy} data-push-test>Envoyer un test</button>
      {s.ok && <p className="alert alert-good" key={s.seq} data-push-tested>Test envoyé.</p>}
      {s.error && <p className="alert alert-bad" role="alert">{s.error}</p>}
    </form>
  );
}
