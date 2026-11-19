import { SITE_URL } from "@/lib/site";

/**
 * Where CMI sends the client's browser back after paying (a form POST, or a GET):
 * back to their pay page, which reads the result from the database. The result
 * itself is never taken from here: only CMI's signed call records a payment.
 */
function back(req: Request) {
  const u = new URL(req.url);
  const t = u.searchParams.get("t") ?? "";
  const r = u.searchParams.get("r") === "ok" ? "ok" : "echec";
  if (!/^[0-9a-f]{64}$/.test(t)) return new Response("Lien inconnu.", { status: 404 });
  return Response.redirect(`${SITE_URL}/payer/${t}?retour=${r}`, 303);
}

export const GET = back;
export const POST = back;
