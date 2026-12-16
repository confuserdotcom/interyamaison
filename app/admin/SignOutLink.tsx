import { adminT } from "@/lib/admin/lang-server";
import { linkLook } from "@/components/admin/ui/looks";
import { signOut } from "./(app)/signout/actions";

/** sign out as a quiet link-styled button (a form, so it works before JavaScript loads) */
export async function SignOutLink() {
  const t = await adminT();
  return (
    <form action={signOut}>
      <button className={`${linkLook} inline-flex min-h-11 items-center border-0 bg-transparent px-1 text-sm`}>{t("Se déconnecter")}</button>
    </form>
  );
}
