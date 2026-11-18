import { signOut } from "./(app)/signout/actions";

/** sign out as a quiet link-styled button (a form, so it works before JavaScript loads) */
export function SignOutLink() {
  return (
    <form action={signOut}>
      <button className="link link-btn">Se déconnecter</button>
    </form>
  );
}
