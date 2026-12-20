"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { finishReceipt, startReceipt } from "@/app/[lang]/commande/[ref]/receiptActions";
import { receiptWords } from "@/lib/shop/copy/receipt";
import { type PageReceipt, RECEIPT_ACCEPT, RECEIPT_MAX, receiptExt } from "@/lib/shop/receipts";
import type { Locale } from "@/lib/site";

type Err = keyof (typeof receiptWords)["fr"]["errors"];

/**
 * The client sends the proof of a transfer, CashPlus or Wafacash (CON-298) and reads what the atelier
 * said of it. It never says "paid": the atelier confirms once the money is there.
 */
export function Receipt({ lang, refId, last }: { lang: Locale; refId: string; last: PageReceipt | null }) {
  const c = receiptWords[lang];
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Err | null>(null);
  const [sent, setSent] = useState(false);
  const waiting = last?.status === "waiting" || (sent && last?.status !== "refused");

  const send = async (file: File | undefined) => {
    if (!file || busy) return;
    setError(null);
    if (!receiptExt(file.name) || !file.size || file.size > RECEIPT_MAX) { setError("invalid"); return; }
    setBusy(true);
    const go = async (): Promise<Err | null> => {
      const slot = await startReceipt(refId, { name: file.name, size: file.size });
      if (!slot.ok) return slot.error;
      const put = await fetch(slot.url, { method: "PUT", body: file, headers: { "content-type": slot.mime } });
      if (!put.ok) return "failed";
      const done = await finishReceipt(refId, slot.path);
      return done.ok || done.error === "waiting" ? null : done.error;
    };
    const e = await go().catch((): Err => "failed");
    setBusy(false);
    setError(e);
    if (!e) { setSent(true); router.refresh(); }
  };

  return (
    <div className="receipt" data-receipt={waiting ? "waiting" : last?.status ?? "none"}>
      <div role="status">
        {waiting ? <><p><b>{c.waiting}</b></p><p className="done-note">{c.waitingWhy}</p></>
          : last?.status === "confirmed" ? <p className="ok-note">{c.confirmed}</p>
          : last?.status === "refused" ? <><p><b>{c.refused}</b> {last.reason}</p><p className="done-note">{c.again}</p></> : null}
      </div>
      {!waiting && (
        <>
          <label className="btn btn--primary file-add" aria-busy={busy}>
            {busy ? c.sending : c.add}
            <input type="file" className="file-add__input" accept={RECEIPT_ACCEPT} disabled={busy} aria-describedby="receipt-hint"
              onChange={(e) => { const f = e.currentTarget.files?.[0]; void send(f); e.currentTarget.value = ""; }} />
          </label>
          <p id="receipt-hint" className="done-note">{c.hint}</p>
        </>
      )}
      {error && <p className="form-error" role="alert">{c.errors[error]}</p>}
    </div>
  );
}
