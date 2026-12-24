import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Done } from "@/components/shop/Done";
import { Shell, isLocale } from "@/components/shop/Shell";
import { getBusiness } from "@/lib/businessFacts";
import { emailSender } from "@/lib/integrations/email";
import { cmiConfig } from "@/lib/payments/cmi";
import { shopCopy } from "@/lib/shop/copy";
import { atelierProgress } from "@/lib/shop/atelierProgress";
import { getShopSettings } from "@/lib/shop/data";
import { dueNow } from "@/lib/shop/dueNow";
import { ORDER_REF } from "@/lib/shop/order";
import { payReturn } from "@/lib/shop/payReturn";
import { orderPageAllowed, readOrderForPage } from "@/lib/server/privileged/orderPage";

type Props = { params: Promise<{ lang: string; ref: string }>; searchParams: Promise<{ paye?: string; avant?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, ref } = await params;
  if (!isLocale(lang) || !ORDER_REF.test(ref)) notFound();
  return { title: "Commande — Interya", robots: { index: false, follow: false } };
}
export const dynamic = "force-dynamic";

// The page holds the order without the client's address, e-mail or phone: the number in the link
// is the only key. The card form that needs the e-mail and phone is built only on Pay (CON-213).

export default async function Page({ params, searchParams }: Props) {
  const { lang, ref } = await params;
  if (!isLocale(lang) || !ORDER_REF.test(ref)) notFound();
  // one connection opening order page after order page is guessing references (CON-213)
  if (!(await orderPageAllowed(await headers()))) {
    return (
      <Shell lang={lang} path={`/commande/${ref}`} advisor={false}>
        <div className="wrap buy-page">
          <p className="form-error done-alert" role="alert" data-rate-limited>{shopCopy[lang].payInfo.rateLimited}</p>
        </div>
      </Shell>
    );
  }
  const q = await searchParams;
  const [s, b, o] = await Promise.all([getShopSettings(), getBusiness(), readOrderForPage(ref)]);
  // where the atelier order behind it stands, once the atelier has it (CON-220)
  const progress = o?.atelier ? atelierProgress(o.atelier) : null;
  // what is owed now (CON-221): the same "left to pay" the payment callback checks; nothing once
  // paid, nothing for a cancelled order (the atelier talks to the client about any refund)
  const due = o && !progress?.cancelled ? dueNow({ total: o.totals.total, deposit: o.totals.deposit, paid: o.paid }).amount : 0;
  const cardPay = !!cmiConfig() && o?.payment === "card" && s.payments.card && due > 0;
  // the atelier facts stay on the server: the page gets only the steps worked out from them
  const view = o ? { ref: o.ref, lines: o.lines, totals: o.totals, payment: o.payment, name: o.name, city: o.city, stored: true, paid: o.paid } : null;
  // back from CMI: "received" only once its signed confirmation is recorded, never from the address (CON-225)
  const back = payReturn(q, o ? Math.round(o.paid * 100) : null);
  return (
    <Shell lang={lang} path={`/commande/${ref}`} advisor={false}>
      <div className="wrap buy-page">
        <Done lang={lang} s={s} refId={ref} order={view} progress={progress} cardPay={cardPay} whatsapp={b.whatsapp} back={back} receipt={o?.receipt ?? null} mailed={!!o?.mailed && !!emailSender()} />
      </div>
    </Shell>
  );
}
