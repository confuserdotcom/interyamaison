// What the catalogue scripts share: the keys from .env.local, and reading the products table.
// Keys are never printed. The service key is needed because inactive products count too.
import { existsSync } from "node:fs";

for (const f of [".env.local", ".env"]) if (existsSync(f)) process.loadEnvFile(f);

export const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

export function needKeys(why) {
  if (SB_URL && KEY) return;
  console.error(`${why} needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local`);
  process.exit(2);
}

export const auth = () => ({ apikey: KEY, Authorization: `Bearer ${KEY}` });

/** every product row, active or not, as { id, version, slug, position, data } */
export async function readProducts() {
  const res = await fetch(`${SB_URL}/rest/v1/products?select=id,version,slug,position,data&order=slug`, { headers: auth(), signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`products: HTTP ${res.status} ${(await res.text()).slice(0, 160)}`);
  return res.json();
}

/** writes a product's data only if nobody changed the row since it was read (same version check as the admin) */
export async function writeProductData(row, data) {
  const res = await fetch(`${SB_URL}/rest/v1/products?id=eq.${encodeURIComponent(row.id)}&version=eq.${row.version}`, {
    method: "PATCH", headers: { ...auth(), "Content-Type": "application/json", Prefer: "return=representation" },
    body: JSON.stringify({ data }), signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw new Error(`${row.slug}: HTTP ${res.status} ${(await res.text()).slice(0, 160)}`);
  if (!(await res.json()).length) throw new Error(`${row.slug}: changed by someone else meanwhile, run again`);
}

/**
 * The Cache-Control of an uploaded picture. The storage API keeps this header as it is sent: a bare
 * "31536000" is not a lifetime, and every cache ignores it (CON-442). supabase-js adds "max-age=" itself.
 */
export const YEAR_CACHE = "max-age=31536000";

/** the public address of a file in the products bucket */
export const publicUrl = (path) => `${SB_URL}/storage/v1/object/public/products/${path}`;
