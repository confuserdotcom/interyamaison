import type { EmailSender } from "@/lib/integrations/email";
import { firstName, textToHtml } from "@/lib/requests/templates";
import type { T } from "./i18n/core";

type Log = (row: { kind: string; ok: boolean; external_id?: string; detail?: Record<string, string> }) => Promise<unknown>;

/** the e-mail that carries a teammate's one-time link, in the language of the admin that invites */
export function inviteMail(name: string, link: string, t: T): { subject: string; text: string } {
  return {
    subject: t("Votre accès à l'admin Interya"),
    text: [
      t("Bonjour {name},", { name: firstName(name) }),
      t("Vous êtes invité à l'admin Interya. Ouvrez ce lien pour choisir votre mot de passe :"),
      link,
      t("Il marche une seule fois, pendant 24 heures. Ne le transférez à personne : il ouvre votre accès."),
    ].join("\n\n"),
  };
}

/**
 * Sends the invitation. True when the e-mail left, false when it failed, null without an e-mail
 * service. Never throws: the link is on the owner's screen anyway. The link opens the account, so
 * neither it nor the service's own words (which could quote it) go into the log.
 */
export async function mailInvite(p: { to: string; name: string; link: string }, d: { sender: EmailSender | null; t: T; log: Log }): Promise<boolean | null> {
  if (!d.sender) return null;
  const { subject, text } = inviteMail(p.name, p.link, d.t);
  try {
    const { id } = await d.sender.send({ to: p.to, subject, text, html: textToHtml(text) });
    await d.log({ kind: "invite", ok: true, external_id: id }).catch(() => {});
    return true;
  } catch {
    await d.log({ kind: "invite", ok: false }).catch(() => {});
    return false;
  }
}
