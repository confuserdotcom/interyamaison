import { ORDER_REF } from "@/lib/shop/order";
import { SITE_URL } from "@/lib/site";

/**
 * Where CMI sends the client's browser back after a web-shop card payment, as a form POST (or a
 * GET): on to the order page with a 303, so the page is always opened with a GET (CON-225). Only
 * the order, the language, ok or not, and what was recorded before paying (`avant`, centimes) are
 * passed on; whatever CMI posted is dropped. The result is never taken from here: the order page
 * reads what CMI's signed server call recorded (/api/cmi/boutique, ADR 0018).
 */
function back(req: Request) {
  const u = new URL(req.url);
  const ref = u.searchParams.get("ref") ?? "";
  const lang = u.searchParams.get("lang") === "en" ? "en" : "fr";
  if (!ORDER_REF.test(ref)) return new Response("Commande inconnue.", { status: 404 });
  const avant = u.searchParams.get("avant") ?? "";
  const q = u.searchParams.get("r") === "ok" ? `paye=1${/^\d{1,12}$/.test(avant) ? `&avant=${avant}` : ""}` : "paye=0";
  return Response.redirect(`${SITE_URL}/${lang}/commande/${ref}?${q}`, 303);
}

export const GET = back;
export const POST = back;
