import type { Locale } from "@/lib/site";
import type { PaymentId, ShopSettings } from "./settings";

/**
 * How to pay, step by step, for each way (CON-298). The same words in the checkout, before the order
 * has a number, and on the order page, with the amount and the number.
 */
export type GuideFacts = { /** already written, "1 270 DH" */ amount?: string; ref?: string; to?: string; callbackHours: number };

/** the ways that leave a receipt no bank tells us about: the client sends it, a person checks it */
export const RECEIPT_WAYS = ["transfer", "cashplus", "wafacash"] as const satisfies readonly PaymentId[];
export type ReceiptWay = (typeof RECEIPT_WAYS)[number];
export const takesReceipt = (id: PaymentId): id is ReceiptWay => (RECEIPT_WAYS as readonly string[]).includes(id);

/**
 * True once the owner has filled in where the money goes. The settings start with stand-ins (a RIB of
 * zeros, "à renseigner"): showing those to a client would send their money nowhere.
 */
export function payDetailsReady(id: PaymentId, s: Pick<ShopSettings, "bank" | "transfer">): boolean {
  const real = (v: string) => v.trim().length > 1 && !/renseigner|\(test\)/i.test(v);
  if (id === "transfer") return real(s.bank.holder) && /^(?!0+$)\d{24}$/.test(s.bank.rib.replace(/\D/g, ""));
  if (id === "cashplus" || id === "wafacash") return real(s.transfer.name);
  return true;
}

export function payGuide(id: PaymentId, lang: Locale, f: GuideFacts): string[] {
  const fr = lang === "fr";
  const amount = f.amount ?? (fr ? "le montant indiqué" : "the amount shown");
  const ref = f.ref ?? (fr ? "votre numéro de commande" : "your order number");
  const to = f.to ? (fr ? ` à ${f.to}` : ` to ${f.to}`) : (fr ? " au bénéficiaire indiqué après la commande" : " to the name shown after you order");
  if (id === "cashplus" || id === "wafacash") {
    const shop = id === "cashplus" ? "CashPlus" : "Wafacash";
    return fr
      ? [`Allez dans une agence ${shop} avec votre carte d’identité (CIN).`, `Demandez à envoyer ${amount}${to}. L’agence ajoute ses frais.`, "Gardez le reçu : il porte le code dont on a besoin pour retirer l’argent.", "Prenez le reçu en photo, avec le code bien lisible, et ajoutez-le sur la page de votre commande."]
      : [`Go to a ${shop} branch with your ID card.`, `Ask to send ${amount}${to}. The branch adds its own fee.`, "Keep the receipt: it has the code we need to collect the money.", "Take a photo of the receipt, with the code easy to read, and add it on your order page."];
  }
  const steps: Record<Exclude<PaymentId, "cashplus" | "wafacash">, [string[], string[]]> = {
    transfer: [
      ["Ouvrez l’application de votre banque, ou passez en agence.", `Faites un virement de ${amount} vers le RIB ${f.ref ? "ci-dessus" : "affiché après la commande"}.`, `Dans le motif, écrivez ${ref}.`, "Prenez une capture ou une photo du reçu, et ajoutez-la sur la page de votre commande."],
      ["Open your bank’s app, or go to your branch.", `Transfer ${amount} to the account number (RIB) ${f.ref ? "above" : "shown after you order"}.`, `Write ${ref} as the reason for the transfer.`, "Take a screenshot or photo of the receipt, and add it on your order page."],
    ],
    card: [
      ["Appuyez sur « Payer maintenant ».", "Sur la page du CMI, entrez le numéro de la carte, sa date et le code au dos.", "Si votre banque envoie un code par SMS, entrez-le.", "Vous revenez sur votre commande, avec la confirmation."],
      ["Press “Pay now”.", "On CMI’s page, enter the card number, its expiry date and the code on the back.", "If your bank texts you a code, enter it.", "You come back to your order, with the confirmation."],
    ],
    paypal: [
      ["Ouvrez le lien PayPal : le montant en euros est déjà rempli.", `Dans la note, écrivez ${ref}.`, "Envoyez. On vous confirme la réception."],
      ["Open the PayPal link: the amount in euros is already filled in.", `Write ${ref} in the note.`, "Send it. We confirm when it arrives."],
    ],
    cod: [
      [`On vous appelle sous ${f.callbackHours} h pour confirmer le jour de la livraison.`, `Préparez ${amount} en espèces.`, "Regardez la pièce devant le livreur, puis payez."],
      [`We call you within ${f.callbackHours} h to agree the delivery day.`, `Have ${amount} ready in cash.`, "Look at the piece with the driver, then pay."],
    ],
    showroom: [
      [`Passez au showroom pendant les heures d’ouverture, avec ${ref}.`, `Réglez ${amount} en espèces ou par carte.`, "On vous donne un reçu, et la commande avance."],
      [`Come to the showroom during opening hours, with ${ref}.`, `Pay ${amount} in cash or by card.`, "We give you a receipt, and your order moves on."],
    ],
  };
  return steps[id as keyof typeof steps][fr ? 0 : 1];
}
