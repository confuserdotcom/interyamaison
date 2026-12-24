import { createECDH, randomBytes } from "node:crypto";
import { revalidateTag } from "next/cache";
import webpush from "web-push";

/** Trial branch only (CON-444): what the admin does behind a login, callable without one. Never merge this. */
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const what = new URL(req.url).searchParams.get("do");
  if (what === "refresh") { revalidateTag("shop", { expire: 0 }); return Response.json({ refreshed: "shop" }); }
  if (what === "push") {
    const browser = createECDH("prime256v1"); browser.generateKeys();
    const k = webpush.generateVAPIDKeys();
    const d = webpush.generateRequestDetails(
      { endpoint: "https://push.example/1", keys: { p256dh: browser.getPublicKey("base64url"), auth: randomBytes(16).toString("base64url") } },
      JSON.stringify({ title: "Essai", body: "Une commande" }), { vapidDetails: { subject: "mailto:admin@localhost", ...k } });
    return Response.json({ bytes: (d.body as Buffer).length, encoding: d.headers["Content-Encoding"], signed: String(d.headers.Authorization).startsWith("vapid t=") });
  }
  if (what === "error") throw new Error("trial: does Sentry hear this?");
  return Response.json({ cwd: process.cwd() });
}
