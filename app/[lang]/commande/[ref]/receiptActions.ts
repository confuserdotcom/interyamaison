"use server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { after } from "next/server";
import { getBusiness } from "@/lib/businessFacts";
import { emailSender } from "@/lib/integrations/email";
import { clientIp, ipHash } from "@/lib/requests/submit";
import { type PrepareReceipt, type ReceiptError, claimReceipt, prepareReceipt } from "@/lib/server/privileged/receipts";
import { ORDER_REF } from "@/lib/shop/order";
import { SITE_URL } from "@/lib/site";

/** step 1: where to send the file. The order is checked at step 2, by the database. */
export async function startReceipt(ref: string, file: { name: string; size: number }): Promise<PrepareReceipt> {
  if (typeof ref !== "string" || !ORDER_REF.test(ref)) return { ok: false, error: "closed" };
  const ip = clientIp((await headers()).get("x-forwarded-for")), key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return prepareReceipt(file, ip && key ? ipHash(ip, key) : null);
}

/** step 2: the file is in storage, tie it to the order and tell the atelier */
export async function finishReceipt(ref: string, path: string): Promise<{ ok: true } | { ok: false; error: ReceiptError }> {
  if (typeof ref !== "string" || typeof path !== "string" || !ORDER_REF.test(ref)) return { ok: false, error: "closed" };
  const r = await claimReceipt(ref, path);
  if (!r.ok) return r;
  revalidatePath(`/admin/commandes/${ref}`);
  after(async () => {
    const mail = emailSender();
    if (!mail) return;
    const b = await getBusiness();
    const link = `${SITE_URL}/admin/commandes/${ref}#recus`;
    const text = `Un client a envoyé un reçu de paiement pour la commande ${ref}.\n\nVérifiez que l’argent est bien arrivé, puis confirmez ou refusez :\n${link}`;
    await mail.send({ to: b.email, subject: `Reçu à vérifier : ${ref}`, text, html: `<p>Un client a envoyé un reçu de paiement pour la commande ${ref}.</p><p>Vérifiez que l’argent est bien arrivé, puis <a href="${link}">confirmez ou refusez</a>.</p>` })
      .catch((e) => console.error("[receipt] e-mail failed:", ref, e instanceof Error ? e.message : e));
  });
  return { ok: true };
}
