"use server";
import { headers } from "next/headers";
import { after } from "next/server";
import { getBusiness } from "@/lib/businessFacts";
import { emailSender } from "@/lib/integrations/email";
import { type RequestInput, parseRequest } from "@/lib/requests/parse";
import { type SendResult, clientIp, ipHash, notifyNewRequest } from "@/lib/requests/submit";
import { newRequestPush } from "@/lib/push/messages";
import { notifyNow } from "@/lib/push/server";
import type { PrepareResult } from "@/lib/requests/uploads";

/**
 * The one way a request from the public site reaches the admin. Public on
 * purpose (anyone can send a request), so everything is checked here and in
 * submit_request(): input, robots, a rate limit per address.
 * "off" tells the form this deployment has no database yet: it then writes the
 * e-mail for the visitor, as the site always did.
 */
export async function sendRequest(input: RequestInput): Promise<SendResult> {
  const parsed = parseRequest(input ?? {});
  if (!parsed.ok) return { ok: false, error: "invalid", fields: Object.keys(parsed.errors) };
  // a robot is told it worked, and nothing is stored or sent
  if ("robot" in parsed) return { ok: true, number: null };

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return { ok: false, error: "off" };
  const { supabaseService } = await import("@/lib/supabase/service");
  const sb = supabaseService();
  const v = parsed.value;
  const ip = clientIp((await headers()).get("x-forwarded-for"));

  const { files, ...row } = v;
  const { data, error } = await sb.rpc("submit_request", {
    p: { ...row, ip_hash: ip ? ipHash(ip, key) : null },
  }).abortSignal(AbortSignal.timeout(8000));
  if (error || !data?.[0]) {
    if (error?.message === "rate_limited") return { ok: false, error: "rate" };
    console.error("[request] submit failed", error?.code, error?.message);
    return { ok: false, error: "failed" };
  }
  const saved = data[0];

  after(async () => {
    if (files.length) {
      const { claimFiles } = await import("@/lib/requests/uploads");
      await claimFiles(sb, saved.id, files);
    }
    const b = await getBusiness();
    // the confirmation to the client has a switch in Réglages, Automatisations
    const { data: auto } = await sb.from("automations").select("enabled").eq("id", "auto_reply").maybeSingle();
    await notifyNewRequest(saved, v, {
      sender: emailSender(),
      autoReply: auto?.enabled ?? true,
      atelier: { name: b.name, email: b.email },
      log: async (row) => sb.from("integration_events").insert({ service: "email", direction: "out", ...row }),
      event: async (row) => sb.from("request_events").insert(row),
    });
    if (!saved.spam) await notifyNow("new_request", newRequestPush({ number: saved.number, name: v.name, city: v.city }));
  });
  return { ok: true, number: saved.number };
}

/**
 * Upload links for the files picked in the pro form (plans, photos, cutting
 * files), asked for when the visitor sends. Limited per address like requests.
 */
export async function prepareUploads(files: { name: string; size: number }[]): Promise<PrepareResult> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return { ok: false, error: "off" };
  const [{ supabaseService }, { prepareSlots }] = await Promise.all([import("@/lib/supabase/service"), import("@/lib/requests/uploads")]);
  const ip = clientIp((await headers()).get("x-forwarded-for"));
  return prepareSlots(supabaseService(), files, ip ? ipHash(ip, key) : null);
}
