import { quoteFile } from "@/app/admin/(app)/quotes/pdf";
import { supabasePublic } from "@/lib/supabase/public";
import { supabaseService } from "@/lib/supabase/service";

/** the quote the client's link shows, as its PDF; nothing else is reachable from here */
export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const none = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  if (!/^[0-9a-f]{64}$/.test(token)) return none();
  const sb = supabasePublic();
  if (!sb) return none();
  const { data } = await sb.rpc("client_view", { p_token: token });
  const id = (data as { state?: string; quote?: { id?: string } } | null)?.state === "open" ? (data as { quote?: { id?: string } }).quote?.id : null;
  if (!id) return none();
  // the view said which quote this link may see; the service key only reads that one
  const pdf = await quoteFile(supabaseService() as never, { id });
  if (!pdf) return none();
  return new Response(new Uint8Array(pdf.data), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${pdf.name}"`,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
