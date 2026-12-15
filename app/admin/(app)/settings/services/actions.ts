"use server";
import { adminT } from "@/lib/admin/lang-server";
import { revalidatePath } from "next/cache";
import { requireCan, type FormState } from "@/lib/auth/session";
import { emailSender } from "@/lib/integrations/email";
import { supabaseService } from "@/lib/supabase/service";

export async function sendTestEmail(): Promise<FormState> {
  const me = await requireCan("catalogue.write");
  const t = await adminT();
  const sender = emailSender();
  if (!sender) return { error: t("Les e-mails ne sont pas encore branchés sur ce site.") };
  const log = (row: { ok: boolean; external_id?: string; detail?: { message: string } }) =>
    supabaseService().from("integration_events").insert({ service: "email", direction: "out", kind: "test", ...row });
  try {
    const { id } = await sender.send({ to: me.email, subject: "Test de l'admin Interya", text: "Les e-mails de l'admin fonctionnent.", html: "<p>Les e-mails de l'admin fonctionnent.</p>" });
    await log({ ok: true, external_id: id });
    revalidatePath("/admin/settings/services");
    return { ok: t("E-mail envoyé à {to}.", { to: me.email }) };
  } catch (e) {
    await log({ ok: false, detail: { message: String(e).slice(0, 500) } });
    revalidatePath("/admin/settings/services");
    return { error: t("L'envoi a échoué. Le détail est dans « Derniers échanges ».") };
  }
}
