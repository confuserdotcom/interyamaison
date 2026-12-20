"use client";
import { CircleAlert, Clock, LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Btn } from "@/components/site/Btn";
import { payInfoWords } from "@/lib/shop/copy/payInfo";
import { mad } from "@/lib/shop/money";
import { CONFIRM_EVERY_MS, CONFIRM_TRIES, type PayReturn } from "@/lib/shop/payReturn";
import type { Locale } from "@/lib/site";

/**
 * What the client sees on coming back from CMI's card page (CON-225). "Received" is said only
 * once the bank's signed confirmation is recorded on the server, never from the return address.
 * `retry`: the Pay button again, when the card can still be used.
 */
export function PayBack({ lang, back, wa, retry }: { lang: Locale; back: PayReturn; wa: string | null; retry: React.ReactNode }) {
  const t = payInfoWords[lang].back;
  if (back.kind === "received") {
    return (
      <div className="pay-back pay-back--ok" role="status" data-pay-back="received" data-amount={back.amount}>
        <svg className="pay-back-tick" viewBox="0 0 48 48" aria-hidden="true">
          <circle cx="24" cy="24" r="21" />
          <path d="M14 24.5l7 7 13-14" />
        </svg>
        <p className="pay-back-title">{t.received}</p>
        <p className="pay-back-amount">{mad(back.amount, lang)}</p>
        <p>{t.receivedNext}</p>
      </div>
    );
  }
  if (back.kind === "confirming") return <Confirming lang={lang} wa={wa} />;
  if (back.kind === "failed") {
    return (
      <div className="pay-back pay-back--failed" role="alert" data-pay-back="failed">
        <CircleAlert className="pay-back-ic" aria-hidden="true" />
        <p className="pay-back-title">{t.failed}</p>
        <p>{t.failedWhy}</p>
        <div className="pay-back-do">
          {retry}
          {wa && <Btn variant="text" href={wa} rel="noopener">{t.otherWay}</Btn>}
        </div>
      </div>
    );
  }
  return null;
}

/** asks the server again every few seconds; after about thirty, says it is late and not to pay twice */
function Confirming({ lang, wa }: { lang: Locale; wa: string | null }) {
  const t = payInfoWords[lang].back;
  const router = useRouter();
  const [late, setLate] = useState(false);
  useEffect(() => {
    let n = 0;
    const id = setInterval(() => {
      if (++n > CONFIRM_TRIES) { clearInterval(id); setLate(true); return; }
      router.refresh();
    }, CONFIRM_EVERY_MS);
    return () => clearInterval(id);
  }, [router]);
  return (
    <div className="pay-back" role="status" aria-live="polite" data-pay-back={late ? "late" : "confirming"}>
      {late ? <Clock className="pay-back-ic" aria-hidden="true" /> : <LoaderCircle className="pay-back-ic pay-back-spin" aria-hidden="true" />}
      <p className="pay-back-title">{late ? t.late : t.confirming}</p>
      <p>{late ? t.lateWhy : t.confirmingWhy}</p>
      {late && wa && <Btn variant="text" href={wa} rel="noopener">{t.ask}</Btn>}
    </div>
  );
}
