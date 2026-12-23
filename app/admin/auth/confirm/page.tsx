import { redirect } from "next/navigation";
import { adminT } from "@/lib/admin/lang-server";
import { safeNext } from "@/lib/auth/access";
import { AuthFrame } from "../../AuthFrame";
import { openLink } from "./actions";
import { OpenButton } from "./OpenButton";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Ouvrir l'admin") };
}

/**
 * Where an invitation or a new-password link lands. Opening the page uses nothing up: WhatsApp and
 * mail scanners open every link themselves to draw a preview, and the token works once. Only the
 * button sends it (CON-324).
 */
export default async function Confirm({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const t = await adminT();
  const q = await searchParams;
  const one = (k: string) => (typeof q[k] === "string" ? q[k] : "");
  if (!one("token_hash") || !one("type")) redirect("/admin/login?link=expired");
  const invited = one("type") === "invite";
  return (
    <AuthFrame
      title={invited ? t("Bienvenue dans l'admin Interya") : t("Ouvrir l'admin")}
      lead={invited ? t("Touchez le bouton pour ouvrir votre accès, puis choisissez votre mot de passe.") : t("Touchez le bouton pour continuer.")}
    >
      <form action={openLink}>
        <input type="hidden" name="token_hash" value={one("token_hash")} />
        <input type="hidden" name="type" value={one("type")} />
        <input type="hidden" name="next" value={safeNext(one("next"))} />
        <OpenButton />
      </form>
    </AuthFrame>
  );
}
