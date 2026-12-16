import { notFound } from "next/navigation";
import { whatsappLink } from "@/lib/business";
import { getBusiness } from "@/lib/businessFacts";
import { formatMAD } from "@/lib/money";
import { cmiConfig } from "@/lib/payments/cmi";
import { supabasePublic } from "@/lib/supabase/public";
import { LinkPay } from "./LinkPay";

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
    going: "Ouverture de la page de paiement sécurisée…", next: "Continuer vers le paiement",
    gone: "Ce lien n'a plus rien à payer. Rechargez la page.",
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
    going: "Opening the secure payment page…", next: "Continue to payment",
    gone: "This link has nothing left to pay. Reload the page.",
    contact: "Message the workshop on WhatsApp", hello: (n: string) => `Hello, about my order ${n}:`,
  },
};

/** the client's page for one payment link: the amount, and the button to CMI's secure page. No e-mail or phone (CON-229). */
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
  // the signed CMI form carries the client's e-mail and phone: it is built when Pay is pressed,
  // never in this page (CON-229)
  const canPay = !!cfg && l.status === "open";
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

        {canPay && <LinkPay token={token} w={{ label: w.pay(amount), going: w.going, next: w.next, gone: w.gone, off: w.off }} />}
        {canPay && <p className="pay-note">{w.secure}</p>}
        {wa && <a className="btn btn-line" href={wa}>{w.contact}</a>}
      </section>
    </main>
  );
}
