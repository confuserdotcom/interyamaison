"use server";
import { cookies, headers } from "next/headers";
import { after } from "next/server";
import { getBusiness } from "@/lib/businessFacts";
import { emailSender } from "@/lib/integrations/email";
import { deviceKey } from "@/lib/requests/device";
import { type RequestInput, parseRequest } from "@/lib/requests/parse";
import { requestLimitKey } from "@/lib/requests/rate";
import { type SendResult, clientIp, ipHash, notifyNewRequest } from "@/lib/requests/submit";
import { newRequestPush } from "@/lib/push/messages";
import { notifyNow } from "@/lib/push/server";
import { automationEnabled } from "@/lib/server/privileged/automations";
import { checkRequestRate, submitPublicRequest } from "@/lib/server/privileged/publicRequests";
import type { PrepareResult } from "@/lib/server/privileged/requestFiles";
import { logEmail } from "@/lib/server/privileged/serviceLog";
import { noteOnRequest } from "@/lib/server/privileged/timeline";

/**
 * The one way a request from the public site reaches the admin. Public on
 * purpose (anyone can send a request), so everything is checked here and in
 * submit_request(): input, robots, and rate limits: 5 an hour per browser, 30 per address,
 * 500 for the whole site (CON-402: phones sharing a mobile address no longer block each other).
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
  const v = parsed.value;
  const ip = clientIp((await headers()).get("x-forwarded-for"));

  const { files, ...row } = v;
  const addr = ip ? ipHash(ip, key) : null;
  const gate = await checkRequestRate(addr);
  if (gate === "limited") return { ok: false, error: "rate" };
  if (gate === "failed") return { ok: false, error: "failed" };
  const { data, error } = await submitPublicRequest(row, requestLimitKey(gate, addr, ipHash(deviceKey(await cookies()), key)));
  if (error || !data?.[0]) {
    if (error?.message === "rate_limited") return { ok: false, error: "rate" };
    console.error("[request] submit failed", error?.code, error?.message);
    return { ok: false, error: "failed" };
  }
  const saved = data[0];

  after(async () => {
    if (files.length) {
      const { claimFiles } = await import("@/lib/server/privileged/requestFiles");
      await claimFiles(saved.id, files);
    }
    const b = await getBusiness();
    // the confirmation to the client has a switch in Réglages, Automatisations
    const autoReply = (await automationEnabled("auto_reply")) ?? true;
    await notifyNewRequest(saved, v, {
      sender: emailSender(),
      autoReply,
      atelier: { name: b.name, email: b.email },
      log: logEmail,
      event: noteOnRequest,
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
  const { prepareSlots } = await import("@/lib/server/privileged/requestFiles");
  const ip = clientIp((await headers()).get("x-forwarded-for"));
  return prepareSlots(files, ip ? ipHash(ip, key) : null);
}
