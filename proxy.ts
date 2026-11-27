import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";

/** pages a logged-out visitor may open */
const OPEN = ["/admin/login", "/admin/forgot", "/admin/auth/"];

/**
 * First filter only: refreshes the Supabase session cookie and sends logged-out
 * visitors to the login page. Every page and action still checks the person itself.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return response;
  const sb = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  // refreshes the session; the token's signature is checked locally (asymmetric keys) or by Supabase Auth (older shared-secret projects)
  const { data } = await sb.auth.getClaims();
  const user = data?.claims?.sub ? data.claims : null;
  const path = request.nextUrl.pathname;
  if (!user && !OPEN.some((p) => path === p.replace(/\/$/, "") || path.startsWith(p.endsWith("/") ? p : p + "/"))) {
    const to = request.nextUrl.clone();
    to.pathname = "/admin/login";
    to.search = "";
    const r = NextResponse.redirect(to);
    // keep any refreshed or cleared auth cookies on the redirect too
    for (const c of response.cookies.getAll() as { name: string; value: string }[]) r.cookies.set(c);
    return r;
  }
  return response;
}

export const config = { matcher: ["/admin", "/admin/:path*"] };
