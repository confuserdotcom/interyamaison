import { linkLook } from "@/components/admin/ui/looks";
import { signOut } from "./(app)/signout/actions";

/** sign out as a quiet link-styled button (a form, so it works before JavaScript loads) */
export function SignOutLink() {
  return (
    <form action={signOut}>
      <button className={`${linkLook} inline-flex min-h-11 items-center border-0 bg-transparent px-1 text-sm`}>Se déconnecter</button>
    </form>
  );
}
