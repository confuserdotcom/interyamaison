import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { type OrderView, Done } from "@/components/shop/Done";
import { Shell, isLocale } from "@/components/shop/Shell";
import { getBusiness } from "@/lib/businessFacts";
import { cmiConfig, cmiForm } from "@/lib/payments/cmi";
import { getShopSettings } from "@/lib/shop/data";
import { dueNow } from "@/lib/shop/dueNow";
import type { CartLine, Totals } from "@/lib/shop/order";
import type { PaymentId } from "@/lib/shop/settings";
import { SITE_URL } from "@/lib/site";
import { supabaseService } from "@/lib/supabase/service";

type Props = { params: Promise<{ lang: string; ref: string }>; searchParams: Promise<{ paye?: string }> };

export const metadata: Metadata = { title: "Commande — Interya", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** the order as stored, without the customer's address or phone (the number in the link is the only key) */
async function load(ref: string): Promise<(OrderView & { email: string | null; phone: string }) | null> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  const { data } = await supabaseService().from("shop_orders")
    .select("ref, lines, subtotal, delivery, total, deposit, paid, has_estimate, payment_method, customer_name, city, email, phone, created_at")
    .eq("ref", ref).maybeSingle();
  if (!data) return null;
  // an order is only shown for a week after it was placed
  if (Date.now() - new Date(data.created_at).getTime() > 7 * 86_400_000) return null;
  const lines = data.lines as unknown as CartLine[];
  const totals: Totals = { subtotal: data.subtotal, delivery: data.delivery, total: data.total, deposit: data.deposit, balance: data.total - data.deposit, custom: data.deposit > 0, estimate: data.has_estimate };
  return { ref: data.ref, lines, totals, payment: data.payment_method as PaymentId, name: data.customer_name.split(" ")[0], city: data.city, stored: true, paid: data.paid, email: data.email, phone: data.phone };
}

export default async function Page({ params, searchParams }: Props) {
  const { lang, ref } = await params;
  if (!isLocale(lang) || !/^INT-[2-9A-Z]{6}$/.test(ref)) notFound();
  const { paye } = await searchParams;
  const [s, b, o] = await Promise.all([getShopSettings(), getBusiness(), load(ref)]);
  const cfg = cmiConfig();
  const page = `${SITE_URL}/${lang}/commande/${ref}`;
  // what is owed now (CON-221): the same "left to pay" the payment callback checks; nothing once paid
  const due = o ? dueNow({ total: o.totals.total, deposit: o.totals.deposit, paid: o.paid }).amount : 0;
  const cmi = cfg && o && o.payment === "card" && s.payments.card && due > 0
    ? cmiForm(cfg, {
        oid: ref,
        // shop amounts are whole dirhams; CMI's helper takes centimes
        amountC: due * 100,
        lang,
        client: { name: o.name, email: o.email, phone: o.phone },
        urls: { ok: `${page}?paye=1`, fail: `${page}?paye=0`, callback: `${SITE_URL}/api/cmi/boutique`, shop: `${SITE_URL}/${lang}` },
      })
    : null;
  const view = o ? { ref: o.ref, lines: o.lines, totals: o.totals, payment: o.payment, name: o.name, city: o.city, stored: true, paid: o.paid } : null;
  return (
    <Shell lang={lang} path={`/commande/${ref}`} advisor={false}>
      <div className="wrap buy-page">
        <Done lang={lang} s={s} refId={ref} order={view} cmi={cmi} whatsapp={b.whatsapp} paid={paye === "1" ? "1" : paye === "0" ? "0" : undefined} />
      </div>
    </Shell>
  );
}
