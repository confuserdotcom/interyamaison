"use server";
import { revalidatePath } from "next/cache";
import { ROLE_LABEL, type Role, isRole } from "@/lib/admin/permissions/matrix";
import { requireCan, type FormState } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseService } from "@/lib/supabase/service";

export type InviteState = FormState & { seq: number; link?: string; name?: string; values?: { name: string; email: string; role: string } };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const site = () => process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3112";

/** a one-time link the owner can send by WhatsApp; works without any email service */
async function inviteLink(email: string, name: string) {
  const { data, error } = await supabaseService().auth.admin.generateLink({ type: "invite", email, options: { data: { full_name: name } } });
  if (error || !data.user) throw error ?? new Error("no user");
  const url = new URL("/admin/auth/confirm", site());
  url.searchParams.set("token_hash", data.properties.hashed_token);
  url.searchParams.set("type", "invite");
  url.searchParams.set("next", "/admin/password");
  return { userId: data.user.id, link: url.toString() };
}

export async function invite(prev: InviteState, form: FormData): Promise<InviteState> {
  await requireCan("users.manage");
  const seq = prev.seq + 1;
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const name = String(form.get("name") ?? "").trim();
  const asked = form.get("role");
  const values = { name, email, role: String(asked ?? "staff") };
  if (!isRole(asked)) return { seq, values, error: "Choisissez un rôle." };
  const role: Role = asked;
  if (!name || name.length > 80) return { seq, values, error: "Entrez un nom (80 caractères au plus)." };
  if (!EMAIL.test(email)) return { seq, values, error: "Entrez une adresse e-mail valide." };
  let made: { userId: string; link: string };
  try {
    made = await inviteLink(email, name);
  } catch {
    return { seq, values, error: "Cette adresse a déjà un accès. Retrouvez-la dans la liste ci-dessus." };
  }
  const { error } = await supabaseService().from("profiles").insert({ id: made.userId, full_name: name, role });
  if (error) {
    await supabaseService().auth.admin.deleteUser(made.userId); // never leave a login without a profile
    return { seq, values, error: "Invitation annulée : la fiche n'a pas pu être créée. Réessayez." };
  }
  revalidatePath("/admin/settings/users");
  return { seq, link: made.link, name, ok: `Invitation prête pour ${name}.` };
}

function friendly(message: string) {
  return /active owner/.test(message) ? "Il faut toujours au moins un propriétaire actif." : "Modification impossible. Réessayez.";
}

export async function setRole(id: string, role: Role, version: number): Promise<FormState> {
  const me = await requireCan("users.manage");
  if (!UUID.test(id) || !isRole(role) || !Number.isInteger(version)) return { error: "Demande invalide." };
  if (id === me.id) return { error: "Un autre propriétaire doit changer votre rôle." };
  const { data, error } = await (await supabaseServer()).from("profiles").update({ role }).eq("id", id).eq("version", version).select("full_name").maybeSingle();
  if (error) return { error: friendly(error.message) };
  if (!data) return { error: "Modifié entre-temps. Rechargez la page." };
  revalidatePath("/admin/settings/users");
  return { ok: `${data.full_name} : ${ROLE_LABEL[role]}.` };
}

export async function setActive(id: string, active: boolean, version: number): Promise<FormState> {
  const me = await requireCan("users.manage");
  if (!UUID.test(id) || typeof active !== "boolean" || !Number.isInteger(version)) return { error: "Demande invalide." };
  if (id === me.id) return { error: "Vous ne pouvez pas couper votre propre accès." };
  const { data, error } = await (await supabaseServer()).from("profiles").update({ active }).eq("id", id).eq("version", version).select("full_name").maybeSingle();
  if (error) return { error: friendly(error.message) };
  if (!data) return { error: "Modifié entre-temps. Rechargez la page." };
  // second wall: also block the login itself (the profile flag already cuts access everywhere)
  const { error: banError } = await supabaseService().auth.admin.updateUserById(id, { ban_duration: active ? "none" : "876000h" });
  if (banError) console.error("[setActive] ban", banError.message);
  revalidatePath("/admin/settings/users");
  return { ok: active ? `Accès rétabli pour ${data.full_name}.` : `Accès coupé pour ${data.full_name}.` };
}
