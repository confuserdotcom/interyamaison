"use client";
import { useT } from "@/app/admin/Providers";
import { useActionState, useEffect, useRef } from "react";
import { metaLook, quietLook } from "@/components/admin/ui";
import { Alert } from "../../Alert";
import { type PushState, testPush, unsubscribe } from "./actions";

const day = (iso: string, lang: "fr" | "en") => new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "fr-FR", { day: "numeric", month: "long", timeZone: "Africa/Casablanca" }).format(new Date(iso));

export function DeviceRow({ id, label, since, onChanged }: { id: string; label: string; since: string; onChanged?: () => void }) {
  const t = useT();
  const [s, act, busy] = useActionState<PushState, FormData>(unsubscribe, { seq: 0 });
  const doneSeq = useRef(0);
  useEffect(() => {
    if (s.ok && s.seq !== doneSeq.current) {
      doneSeq.current = s.seq;
      onChanged?.();
    }
  }, [s.ok, s.seq, onChanged]);
  return (
    <li data-push-device={id} className="flex flex-col gap-2 py-2.5 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="min-w-0">
          <strong className="font-semibold text-[var(--color-text-primary)]">{label}</strong>{" "}
          <span className={metaLook}>{t("depuis le {date}", { date: day(since, t.lang) })}</span>
        </span>
        <form action={act}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="seq" value={s.seq} />
          <button className={quietLook} disabled={busy} data-push-remove>{t("Retirer")}</button>
        </form>
      </div>
      {s.error && <Alert kind="bad">{s.error}</Alert>}
    </li>
  );
}

export function TestButton() {
  const t = useT();
  const [s, act, busy] = useActionState<PushState, FormData>(testPush, { seq: 0 });
  return (
    <form action={act} className="flex flex-col gap-2">
      <input type="hidden" name="seq" value={s.seq} />
      <div>
        <button className={quietLook} disabled={busy} data-push-test>{t("Envoyer un test")}</button>
      </div>
      {s.ok && <Alert kind="ok" key={s.seq}><span data-push-tested>{t("Test envoyé.")}</span></Alert>}
      {s.error && <Alert kind="bad">{s.error}</Alert>}
    </form>
  );
}
