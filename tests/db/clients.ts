import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const url = () => process.env.TEST_SUPABASE_URL!;

export const anon = (): SupabaseClient => createClient(url(), process.env.TEST_SUPABASE_ANON_KEY!, opts);
export const service = (): SupabaseClient => createClient(url(), process.env.TEST_SUPABASE_SERVICE_KEY!, opts);

export async function signedIn(email: string, password: string): Promise<SupabaseClient> {
  const c = anon();
  const { error } = await c.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return c;
}

/** a confirmed user with a profile; unique per call so runs never collide */
export async function makeUser(role: "manager" | "staff", name: string = role) {
  const email = `${role}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@interya.test`;
  const password = "test-password-123456";
  const s = service();
  const { data, error } = await s.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  const { error: e2 } = await s.from("profiles").insert({ id: data.user.id, full_name: name, role });
  if (e2) throw e2;
  return { id: data.user.id, email, password };
}
