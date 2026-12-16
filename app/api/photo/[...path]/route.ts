import { PHOTO_BUCKET, PHOTO_PATH_RE } from "@/lib/uploads/photo";
import { supabaseService } from "@/lib/supabase/service";

/**
 * A client's photo, by its site address (CON-209, ADR 0019): a redirect to a signed
 * link that lasts five minutes. The bucket itself is private. Whoever holds the
 * address (the client in the studio, the team in the admin, the atelier's e-mail)
 * sees the picture; nobody can list the bucket or guess a path.
 */
const TTL = 300;

export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const path = (await params).path.join("/");
  if (!PHOTO_PATH_RE.test(path)) return new Response(null, { status: 404 });
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return new Response(null, { status: 404 });
  const { data, error } = await supabaseService().storage.from(PHOTO_BUCKET).createSignedUrl(path, TTL);
  if (error || !data) return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(null, {
    status: 302,
    headers: {
      Location: data.signedUrl,
      // the browser may reuse the redirect while the link it points to still works; no shared cache keeps it
      "Cache-Control": `private, max-age=${TTL - 60}`,
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex",
    },
  });
}
