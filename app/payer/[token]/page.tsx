import { notFound } from "next/navigation";
import { whatsappLink } from "@/lib/business";
import { getBusiness } from "@/lib/businessFacts";
import { formatMAD } from "@/lib/money";
import { cmiConfig, cmiForm } from "@/lib/payments/cmi";
import { SITE_URL } from "@/lib/site";
import { supabasePublic } from "@/lib/supabase/public";

const WORDS = {
  fr: {
    title: (n: string) => `Commande ${n}`, deposit: "Acompte", balance: "Solde", other: "Paiement",
    order: "Commande", for: "Au nom de", pay: (a: string) => `Payer ${a} par carte`,
    secure: "Vous payez sur la page sécurisée du CMI. L'atelier ne voit jamais votre carte.",
    paid: "Paiement reçu. Merci ! L'atelier vous tient au courant de la suite.",
    wait: "Paiement en cours de confirmation. Rechargez cette page dans une minute.",
    failed: "Le paiement n'a pas abouti et rien n'a été prélevé. Vous pouvez réessayer.",
    closed: "Ce lien de paiement n'est plus valable. Demandez-en un nouveau à l'atelier.",
    off: "Le paiement par carte n'est pas encore ouvert. Contactez l'atelier.",
    contact: "Écrire à l'atelier sur WhatsApp", hello: (n: string) => `Bonjour, à propos de ma commande ${n} :`,
  },
  en: {
    title: (n: string) => `Order ${n}`, deposit: "Deposit", balance: "Balance", other: "Payment",
    order: "Order", for: "Name", pay: (a: string) => `Pay ${a} by card`,
    secure: "You pay on CMI's secure page. The workshop never sees your card.",
    paid: "Payment received. Thank you! The workshop will keep you posted.",
    wait: "Payment being confirmed. Reload this page in a minute.",
    failed: "The payment did not go through and nothing was charged. You can try again.",
    closed: "This payment link is no longer valid. Ask the workshop for a new one.",
    off: "Card payment is not open yet. Please contact the workshop.",
    contact: "Message the workshop on WhatsApp", hello: (n: string) => `Hello, about my order ${n}:`,
  },
};

/** the client's page for one payment link: the amount, and the button to CMI's secure page */
export default async function PayPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ retour?: string }> }) {
  const { token } = await params;
  const { retour } = await searchParams;
  if (!/^[0-9a-f]{64}$/.test(token)) notFound();
  const sb = supabasePublic();
  if (!sb) notFound();
  const { data } = await sb.rpc("payment_link_view", { p_token: token });
  const l = data?.[0];
  if (!l) notFound();
  const lang = l.lang === "en" ? "en" : "fr";
  const w = WORDS[lang];
  const b = await getBusiness();
  const cfg = cmiConfig();
  const amount = formatMAD(l.amount_c);
  const back = (r: string) => `${SITE_URL}/api/cmi/retour?t=${token}&r=${r}`;
  const form = cfg && l.status === "open"
    ? cmiForm(cfg, {
        oid: l.oid, amountC: l.amount_c, lang,
        client: { name: l.client_name, email: l.client_email, phone: l.client_phone },
        urls: { ok: back("ok"), fail: back("echec"), callback: `${SITE_URL}/api/cmi/callback`, shop: SITE_URL },
      })
    : null;
  const wa = whatsappLink(b, w.hello(l.order_number));

  return (
    <main id="main" className="pay" lang={lang}>
      <section className="pay-card" aria-labelledby="h-pay" data-pay-status={l.status}>
        <p className="brand">{b.name}</p>
        <h1 id="h-pay">{w.title(l.order_number)}</h1>
        <dl className="pay-facts">
          <div><dt>{w[l.kind as "deposit" | "balance" | "other"] ?? w.other}</dt><dd className="pay-amount" data-pay-amount={l.amount_c}>{amount}</dd></div>
          <div><dt>{w.for}</dt><dd>{l.client_name}</dd></div>
        </dl>

        {l.status === "paid" && <p className="pay-status" role="status">{w.paid}</p>}
        {(l.status === "cancelled" || l.status === "expired") && <p className="pay-status pay-status-bad" role="status">{w.closed}</p>}
        {l.status === "open" && retour === "ok" && <p className="pay-status pay-status-wait" role="status">{w.wait}</p>}
        {l.status === "open" && retour === "echec" && <p className="pay-status pay-status-bad" role="status">{w.failed}</p>}
        {l.status === "open" && !cfg && <p className="pay-status pay-status-bad" role="status">{w.off}</p>}

        {form && (
          <form method="post" action={form.action} data-pay-form>
            {Object.entries(form.fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
            <button className="btn btn-big">{w.pay(amount)}</button>
          </form>
        )}
        {form && <p className="pay-note">{w.secure}</p>}
        {wa && <a className="btn btn-line" href={wa}>{w.contact}</a>}
      </section>
    </main>
  );
}
