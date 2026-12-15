"use server";
import { z } from "zod";
import { getBusiness } from "@/lib/businessFacts";
import { emailSender } from "@/lib/integrations/email";
import { overLimit } from "@/lib/requests/rate";
import { supabaseService } from "@/lib/supabase/service";
import { headers } from "next/headers";
import { SITE_URL } from "@/lib/site";
import { photoRef } from "@/lib/uploads/photo";

const leadSchema = z.object({
  kind: z.enum(["contact", "photo", "assistant"]),
  name: z.string().trim().min(2).max(80),
  phone: z.string().trim().regex(/^\+?[\d\s.-]{8,20}$/),
  message: z.string().trim().max(1500).optional(),
  upload: z.string().max(400).optional(),
  analysis: z.record(z.string(), z.unknown()).optional(),
  website: z.string().max(0).optional(),
});

export type LeadResult = { ok: true; stored: boolean } | { ok: false; field?: "name" | "phone"; rate?: true };

/** a request the atelier answers by hand: a contact message, or a photo to quote */
export async function sendLead(input: unknown): Promise<LeadResult> {
  const r = leadSchema.safeParse(input);
  if (!r.success) {
    const f = r.error.issues[0]?.path[0];
    return { ok: false, field: f === "name" || f === "phone" ? f : undefined };
  }
  // CON-100: before any work, a script flooding the contact form is held here (10 per address, 2000 overall per hour)
  // CON-211: a failed check refuses too, so the limit holds when the database struggles
  if (await overLimit("lead_rate", (await headers()).get("x-forwarded-for"))) return { ok: false, rate: true };
  const l = r.data;
  let stored = false;
  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const { error } = await supabaseService().from("leads").insert({
      kind: l.kind, name: l.name, phone: l.phone, message: l.message || null, upload: photoRef(l.upload), analysis: (l.analysis ?? null) as never,
    });
    stored = !error;
    if (error) console.error("[sendLead]", error.message);
  }
  const mail = emailSender();
  if (mail) {
    const b = await getBusiness();
    const text = `Nouvelle demande (${l.kind})\n\n${l.name} — ${l.phone}\n\n${l.message ?? ""}${photoRef(l.upload) ? `\n\nImage : ${SITE_URL}${photoRef(l.upload)}` : ""}`;
    await mail.send({ to: b.email, subject: `Demande ${l.kind} — ${l.name}`, text, html: `<pre style="font:14px/1.5 system-ui">${text.replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" })[c]!)}</pre>` })
      .catch((e) => console.error("[sendLead] email:", e instanceof Error ? e.message : e));
  }
  return { ok: true, stored };
}
