import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { type OrderView, Done } from "@/components/shop/Done";
import { Shell, isLocale } from "@/components/shop/Shell";
import { getBusiness } from "@/lib/businessFacts";
import { cmiConfig, cmiForm } from "@/lib/payments/cmi";
import { type AtelierFacts, atelierProgress, orderPageOpen } from "@/lib/shop/atelierProgress";
import { getShopSettings } from "@/lib/shop/data";
import { dueNow } from "@/lib/shop/dueNow";
import type { CartLine, Totals } from "@/lib/shop/order";
import type { PaymentId } from "@/lib/shop/settings";
import { SITE_URL } from "@/lib/site";
import { supabaseService } from "@/lib/supabase/service";

type Props = { params: Promise<{ lang: string; ref: string }>; searchParams: Promise<{ paye?: string }> };

export const metadata: Metadata = { title: "Commande — Interya", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/**
 * The atelier order a web order became (CON-220): only its status and the dates of its steps,
 * which is what the tracking page shows too. Never its notes, people or money.
 */
async function atelierOf(shopId: string): Promise<AtelierFacts | null> {
  const db = supabaseService();
  const { data: o } = await db.from("orders").select("id, status, created_at").eq("shop_order_id", shopId).maybeSingle();
  if (!o) return null;
  const { data: ev } = await db.from("order_events").select("meta, at").eq("order_id", o.id).eq("kind", "status").order("at");
  const steps = (ev ?? []).flatMap((e) => {
    const to = (e.meta as { to?: unknown } | null)?.to;
    return typeof to === "string" ? [{ to, at: e.at }] : [];
  });
  return { status: o.status, at: o.created_at, steps };
}

/** the order as stored, without the customer's address or phone (the number in the link is the only key) */
async function load(ref: string): Promise<(OrderView & { email: string | null; phone: string; atelier: AtelierFacts | null }) | null> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  const { data } = await supabaseService().from("shop_orders")
    .select("id, ref, lines, subtotal, delivery, total, deposit, paid, has_estimate, payment_method, customer_name, city, email, phone, created_at")
    .eq("ref", ref).maybeSingle();
  if (!data) return null;
  const atelier = await atelierOf(data.id);
  // a week after it was placed; once the atelier has it, while the work goes on and 90 days after
  if (!orderPageOpen(data.created_at, atelier)) return null;
  const lines = data.lines as unknown as CartLine[];
  const totals: Totals = { subtotal: data.subtotal, delivery: data.delivery, total: data.total, deposit: data.deposit, balance: data.total - data.deposit, custom: data.deposit > 0, estimate: data.has_estimate };
  return { ref: data.ref, lines, totals, payment: data.payment_method as PaymentId, name: data.customer_name.split(" ")[0], city: data.city, stored: true, paid: data.paid, email: data.email, phone: data.phone, atelier };
}

export default async function Page({ params, searchParams }: Props) {
  const { lang, ref } = await params;
  if (!isLocale(lang) || !/^INT-[2-9A-Z]{6}$/.test(ref)) notFound();
  const { paye } = await searchParams;
  const [s, b, o] = await Promise.all([getShopSettings(), getBusiness(), load(ref)]);
  const cfg = cmiConfig();
  const page = `${SITE_URL}/${lang}/commande/${ref}`;
  // what is owed now (CON-221): the same "left to pay" the payment callback checks; nothing once paid
  const progress = o?.atelier ? atelierProgress(o.atelier) : null;
  // a cancelled order asks for nothing; the atelier talks to the client about any refund
  const due = o && !progress?.cancelled ? dueNow({ total: o.totals.total, deposit: o.totals.deposit, paid: o.paid }).amount : 0;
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
        <Done lang={lang} s={s} refId={ref} order={view} progress={progress} cmi={cmi} whatsapp={b.whatsapp} paid={paye === "1" ? "1" : paye === "0" ? "0" : undefined} />
      </div>
    </Shell>
  );
}
