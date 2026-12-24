"use server";
import { type T } from "@/lib/admin/i18n/core";
import { mailInvite } from "@/lib/admin/inviteMail";
import { adminT } from "@/lib/admin/lang-server";
import { revalidatePath } from "next/cache";
import { ROLE_LABEL, type Role, isRole } from "@/lib/admin/permissions/matrix";
import { requireCan, type FormState } from "@/lib/auth/session";
import { emailSender } from "@/lib/integrations/email";
import { logEmail } from "@/lib/server/privileged/serviceLog";
import { createInvite, createProfile, resetCode as removeCodes, setLoginBlocked } from "@/lib/server/privileged/team";
import { supabaseServer } from "@/lib/supabase/server";

export type InviteState = FormState & { seq: number; link?: string; name?: string; mailed?: boolean | null; values?: { name: string; email: string; role: string } };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const site = () => process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3112";

/** a one-time link: e-mailed when the site can, and always shown to the owner, to send by WhatsApp */
async function inviteLink(email: string, name: string) {
  const { userId, token } = await createInvite(email, name);
  const url = new URL("/admin/auth/confirm", site());
  url.searchParams.set("token_hash", token);
  url.searchParams.set("type", "invite");
  url.searchParams.set("next", "/admin/password");
  return { userId, link: url.toString() };
}

export async function invite(prev: InviteState, form: FormData): Promise<InviteState> {
  await requireCan("users.manage");
  const t = await adminT();
  const seq = prev.seq + 1;
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const name = String(form.get("name") ?? "").trim();
  const asked = form.get("role");
  const values = { name, email, role: String(asked ?? "staff") };
  if (!isRole(asked)) return { seq, values, error: t("Choisissez un rôle.") };
  const role: Role = asked;
  if (!name || name.length > 80) return { seq, values, error: t("Entrez un nom (80 caractères au plus).") };
  if (!EMAIL.test(email)) return { seq, values, error: t("Entrez une adresse e-mail valide.") };
  let made: { userId: string; link: string };
  try {
    made = await inviteLink(email, name);
  } catch {
    return { seq, values, error: t("Cette adresse a déjà un accès. Retrouvez-la dans la liste ci-dessus.") };
  }
  if (!(await createProfile(made.userId, name, role))) return { seq, values, error: t("Invitation annulée : la fiche n'a pas pu être créée. Réessayez.") };
  const mailed = await mailInvite({ to: email, name, link: made.link }, { sender: emailSender(), t, log: logEmail });
  revalidatePath("/admin/settings/users");
  return { seq, link: made.link, name, mailed, ok: mailed ? t("Invitation envoyée à {email}.", { email }) : t("Invitation prête pour {name}.", { name }) };
}

function friendly(message: string, t: T) {
  return /active owner/.test(message) ? t("Il faut toujours au moins un propriétaire actif.") : t("Modification impossible. Réessayez.");
}

export async function setRole(id: string, role: Role, version: number): Promise<FormState> {
  const me = await requireCan("users.manage");
  const t = await adminT();
  if (!UUID.test(id) || !isRole(role) || !Number.isInteger(version)) return { error: t("Demande invalide.") };
  if (id === me.id) return { error: t("Un autre propriétaire doit changer votre rôle.") };
  const { data, error } = await (await supabaseServer()).from("profiles").update({ role }).eq("id", id).eq("version", version).select("full_name").maybeSingle();
  if (error) return { error: friendly(error.message, t) };
  if (!data) return { error: t("Modifié entre-temps. Rechargez la page.") };
  revalidatePath("/admin/settings/users");
  return { ok: t("{name} : {role}.", { name: data.full_name, role: t(ROLE_LABEL[role]) }) };
}

export async function setActive(id: string, active: boolean, version: number): Promise<FormState> {
  const me = await requireCan("users.manage");
  const t = await adminT();
  if (!UUID.test(id) || typeof active !== "boolean" || !Number.isInteger(version)) return { error: t("Demande invalide.") };
  if (id === me.id) return { error: t("Vous ne pouvez pas couper votre propre accès.") };
  const { data, error } = await (await supabaseServer()).from("profiles").update({ active }).eq("id", id).eq("version", version).select("full_name").maybeSingle();
  if (error) return { error: friendly(error.message, t) };
  if (!data) return { error: t("Modifié entre-temps. Rechargez la page.") };
  // second wall: also block the login itself (the profile flag already cuts access everywhere)
  await setLoginBlocked(id, !active);
  revalidatePath("/admin/settings/users");
  return { ok: active ? t("Accès rétabli pour {name}.", { name: data.full_name }) : t("Accès coupé pour {name}.", { name: data.full_name }) };
}

/**
 * A teammate lost or changed their phone (CON-312): their 6-digit code is removed, and at their next
 * sign-in the admin asks them to set up a new one. Never one's own: another owner does it, so a
 * slip cannot leave the person doing it without a code in the middle of their session.
 */
export async function resetCode(id: string): Promise<FormState> {
  const me = await requireCan("users.manage");
  const t = await adminT();
  if (!UUID.test(id)) return { error: t("Demande invalide.") };
  if (id === me.id) return { error: t("Un autre propriétaire doit réinitialiser votre code.") };
  const { data: person } = await (await supabaseServer()).from("profiles").select("full_name").eq("id", id).maybeSingle();
  if (!person) return { error: t("Cette personne n'est plus dans l'équipe. Rechargez la page.") };
  const removed = await removeCodes(id);
  if (removed === null) return { error: t("Le code n'a pas pu être réinitialisé. Réessayez.") };
  revalidatePath("/admin/settings/users");
  return { ok: t("Code réinitialisé pour {name}. À sa prochaine connexion, l'admin lui fera créer un nouveau code.", { name: person.full_name }) };
}

