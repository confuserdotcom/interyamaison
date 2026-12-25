import { adminT } from "@/lib/admin/lang-server";
import { AuthFrame } from "../../AuthFrame";
import { OpenReset } from "./OpenReset";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Choisir un mot de passe") };
}

/**
 * Where Supabase's own "forgotten password" e-mail lands (CON-459). Supabase has checked the link by
 * then and puts the session after the `#`, which only the browser can read.
 */
export default async function Reset() {
  const t = await adminT();
  return (
    <AuthFrame title={t("Choisir un mot de passe")} lead={t("Ouverture…")}>
      <OpenReset />
    </AuthFrame>
  );
}
