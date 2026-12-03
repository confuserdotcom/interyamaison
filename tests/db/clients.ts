import { createClient, type SupabaseClient } from "@supabase/supabase-js";
// plain JS helper shared with the browser test
import { totp } from "../../scripts/e2e/totp.mjs";

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const url = () => process.env.TEST_SUPABASE_URL!;

export const anon = (): SupabaseClient => createClient(url(), process.env.TEST_SUPABASE_ANON_KEY!, opts);
export const service = (): SupabaseClient => createClient(url(), process.env.TEST_SUPABASE_SERVICE_KEY!, opts);

export type TestUser = { id: string; email: string; password: string; totp?: string };

/** password login; with `totp`, also the second step, so the session is aal2 */
export async function signedIn(u: Pick<TestUser, "email" | "password" | "totp">, opts2: { secondStep?: boolean } = {}): Promise<SupabaseClient> {
  const c = anon();
  const { error } = await c.auth.signInWithPassword({ email: u.email, password: u.password });
  if (error) throw error;
  if (u.totp && opts2.secondStep !== false) await secondStep(c, u.totp);
  return c;
}

async function secondStep(c: SupabaseClient, secret: string) {
  const { data } = await c.auth.mfa.listFactors();
  const f = data!.totp.find((x) => x.status === "verified")!;
  const { error } = await c.auth.mfa.challengeAndVerify({ factorId: f.id, code: totp(secret) });
  if (error) throw error;
}

/** a confirmed user with a profile; owner, manager and accountant also get an authenticator, as in real life */
export async function makeUser(role: "owner" | "manager" | "staff" | "artisan" | "accountant", name: string = role): Promise<TestUser> {
  const email = `${role}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@interya.test`;
  const password = "test-password-123456";
  const s = service();
  const { data, error } = await s.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  const { error: e2 } = await s.from("profiles").insert({ id: data.user.id, full_name: name, role });
  if (e2) throw e2;
  const user: TestUser = { id: data.user.id, email, password };
  if (role === "owner" || role === "manager" || role === "accountant") {
    const c = await signedIn(user);
    const { data: f, error: e3 } = await c.auth.mfa.enroll({ factorType: "totp", friendlyName: "test" });
    if (e3) throw e3;
    const { error: e4 } = await c.auth.mfa.challengeAndVerify({ factorId: f.id, code: totp(f.totp.secret) });
    if (e4) throw e4;
    user.totp = f.totp.secret;
  }
  return user;
}
