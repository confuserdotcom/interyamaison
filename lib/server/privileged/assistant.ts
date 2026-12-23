import "server-only";
import { randomUUID } from "node:crypto";
import type Anthropic from "@anthropic-ai/sdk";
import { fr } from "@/lib/admin/i18n/core";
import { callCost, maxCost, type Usage } from "@/lib/ai/cost";
import { CENT } from "@/lib/assistant/figures";
import { gate } from "@/lib/auth/access";
import { getAssurance, getStaff } from "@/lib/auth/session";
import type { Json } from "@/lib/db/types";
import { supabaseService } from "@/lib/supabase/service";
import { PHOTO_BUCKET } from "@/lib/uploads/photo";

/*
 * What the admin assistant remembers and what it costs (CON-333, ADR 0030).
 *
 * The gate: every function takes the person from their own session, never from its caller, and the
 * database checks that the conversation is theirs. Only the server writes: a message or a cost
 * written from a browser could not be trusted. Reading needs none of this: use the person's own
 * client, row-level security shows them their conversations and nobody else's.
 */

async function me(): Promise<string | null> {
  const staff = await getStaff();
  return staff && gate(staff, "team", await getAssurance()) === "ok" ? staff.id : null;
}

/**
 * Adds messages after message number `after` (0 at the start), all or none, and gives back the new
 * last number. `out_of_order` means another tab wrote first: read the conversation again.
 */
export async function appendMessages(
  conversation: string, after: number, messages: Pick<Anthropic.MessageParam, "role" | "content">[],
): Promise<{ last: number } | { error: "refused" | "not_found" | "closed" | "out_of_order" | "failed" }> {
  const id = await me();
  if (!id) return { error: "refused" };
  // the API also takes a plain string; stored as the block it stands for, so there is one shape to read
  const rows = messages.map((m) => ({ role: m.role, content: typeof m.content === "string" ? [{ type: "text", text: m.content }] : m.content }));
  const { data, error } = await supabaseService().rpc("assistant_append", {
    p_person: id, p_conversation: conversation, p_after: after, p_messages: rows as unknown as Json,
  });
  if (!error) return { last: data };
  if (error.message === "not_found" || error.message === "closed" || error.message === "out_of_order") return { error: error.message };
  console.error("[admin assistant] messages not saved:", error.message);
  return { error: "failed" };
}

/** photo links last an hour: long enough to look, short enough not to travel */
const PHOTO_TTL = 3600;
const PHOTO_PATH = /^assistant\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/;

/**
 * Keeps a photo the person added to an open conversation of their own (CON-335). `body` must come
 * from cleanCopy(): re-encoded, so it holds no GPS position and no phone name.
 */
export async function storePhoto(conversation: string, photo: { body: Buffer; width: number; height: number }): Promise<{ id: string; url: string } | null> {
  const person = await me();
  if (!person) return null;
  const sb = supabaseService();
  const { data: own } = await sb.from("assistant_conversations").select("id").eq("id", conversation).eq("owner_id", person).is("closed_at", null).maybeSingle();
  if (!own) return null;
  const path = `assistant/${own.id}/${randomUUID()}.webp`;
  const bucket = sb.storage.from(PHOTO_BUCKET);
  const { error: up } = await bucket.upload(path, photo.body, { contentType: "image/webp", upsert: false });
  if (up) { console.error("[admin assistant] photo not stored:", up.message); return null; }
  const { data, error } = await sb.from("assistant_attachments").insert({ conversation_id: own.id, path, width: photo.width, height: photo.height }).select("id").single();
  const { data: link } = error ? { data: null } : await bucket.createSignedUrl(path, PHOTO_TTL);
  if (error || !link) {
    console.error("[admin assistant] photo not kept:", error?.message ?? "no link");
    // a file no row points to would stay for ever
    if (error) await bucket.remove([path]).catch(() => undefined);
    return null;
  }
  return { id: data.id, url: link.signedUrl };
}

/** short links to photos; the paths must come from rows read with the person's own client */
export async function photoLinks(paths: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const list = paths.filter((p) => PHOTO_PATH.test(p));
  if (!list.length || !(await me())) return out;
  const { data } = await supabaseService().storage.from(PHOTO_BUCKET).createSignedUrls(list, PHOTO_TTL);
  for (const s of data ?? []) if (s.path && s.signedUrl) out.set(s.path, s.signedUrl);
  return out;
}

/** the day's caps in microusd, as the owner set them in Réglages, Assistant (CON-341); 0 stops every call */
async function dayCaps(): Promise<{ person: number; company: number }> {
  const { data, error } = await supabaseService().from("assistant_settings").select("person_day_cents, company_day_cents").eq("id", 1).single();
  if (error) throw new Error(error.message);
  return { person: data.person_day_cents * CENT, company: data.company_day_cents * CENT };
}

export type Refused = "person" | "company" | "unavailable";

/** what to tell the person, in French; the screen translates it */
export const REFUSED: Record<Refused, string> = {
  person: fr("Vous avez atteint votre budget du jour pour l'assistant. Il reprend demain ; tout le reste de l'admin fonctionne."),
  company: fr("L'atelier a atteint son budget du jour pour l'assistant. Il reprend demain ; tout le reste de l'admin fonctionne."),
  unavailable: fr("L'assistant n'est pas disponible pour le moment. Réessayez dans quelques minutes."),
};

type Held = { ok: true; id: string } | { ok: false; refused: Refused; message: string };
type Cost = { model: string; promptTokens: number; maxTokens: number };
type Asked = { p_person: string; p_model: string; p_max_cost: number; p_person_cap: number; p_company_cap: number };

/** asks the database with the person, the most the call can cost and the day's caps; no answer is a refusal */
async function underCaps(c: Cost, ask: (a: Asked) => PromiseLike<{ data: Json; error: { message: string } | null }>): Promise<Held> {
  const no = (refused: Refused) => ({ ok: false as const, refused, message: REFUSED[refused] });
  const id = await me();
  if (!id) return no("unavailable");
  const cost = maxCost(c.model, c.promptTokens, c.maxTokens);
  if (cost === null) {
    console.error(`[admin assistant] no price for ${c.model} in lib/ai/cost.ts, refusing`);
    return no("unavailable");
  }
  try {
    const caps = await dayCaps();
    const { data, error } = await ask({ p_person: id, p_model: c.model, p_max_cost: cost, p_person_cap: caps.person, p_company_cap: caps.company });
    if (error) throw new Error(error.message);
    const r = data as { id?: string; refused?: "person" | "company" };
    if (r.id) return { ok: true, id: r.id };
    return no(r.refused ?? "unavailable");
  } catch (e) {
    console.error("[admin assistant] spend check failed, refusing:", e instanceof Error ? e.message : e);
    return no("unavailable");
  }
}

/**
 * A new conversation, one per task; its model and prompt never change. Refused like the call it is made
 * for: a person over the day's caps leaves no empty conversation behind (CON-434).
 */
export function startConversation(c: Cost & { title: string; promptVersion: string }): Promise<Held> {
  return underCaps(c, (a) => supabaseService().rpc("assistant_start", { ...a, p_title: c.title.trim().slice(0, 120), p_prompt_version: c.promptVersion }));
}

/**
 * Ask before EVERY call to the model. Holds the most the call can cost against the day's caps, and
 * gives the `id` to settle afterwards. Refuses when a cap is reached, when the model has no price,
 * and when the check itself fails: every call costs money.
 */
export function holdCall(c: Cost & { conversation: string }): Promise<Held> {
  return underCaps(c, (a) => supabaseService().rpc("assistant_hold", { ...a, p_conversation: c.conversation }));
}

/**
 * What the call really used, once it has ended, with the `id` from `holdCall`; for one that was cut or
 * turned away, the most it can have used (lib/admin/assistant/cut.ts). When that is unknown, do not
 * call this: the estimate stays and the caps stay safe.
 * Never throws: the person already has their answer.
 */
export async function settleCall(
  id: string, c: { model: string; usage: Usage; tools: string[]; latencyMs: number; stopReason: string | null },
): Promise<void> {
  const cost = callCost(c.model, c.usage);
  if (cost === null) return;
  try {
    const { data, error } = await supabaseService().rpc("assistant_settle", {
      p_id: id, p_cost: cost,
      p_input: c.usage.input_tokens ?? 0,
      p_cache_read: c.usage.cache_read_input_tokens ?? 0,
      p_cache_write: c.usage.cache_creation_input_tokens ?? 0,
      p_output: c.usage.output_tokens,
      p_tools: c.tools, p_latency_ms: Math.round(c.latencyMs), p_stop_reason: c.stopReason ?? "",
    });
    if (error) throw new Error(error.message);
    if (!data) console.error(`[admin assistant] call ${id} was not open, nothing settled`);
  } catch (e) {
    console.error(`[admin assistant] call ${id} not settled, its estimate stays:`, e instanceof Error ? e.message : e);
  }
}
