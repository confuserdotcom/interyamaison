/** Supabase URL and anon key, or null when this deployment has none (the public site then uses lib/business.ts). */
export function supabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return url && anon ? { url, anon } : null;
}
