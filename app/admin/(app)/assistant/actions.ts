"use server";
import { z } from "zod";
import { assistantOpen } from "@/lib/admin/assistant/access";
import { READINGS } from "@/lib/admin/assistant/cards";
import type { Card } from "@/lib/admin/assistant/core";
import { type PanelStop, type Photo, type Turn, replay } from "@/lib/admin/assistant/panel";
import { PROMPT_VERSION } from "@/lib/admin/assistant/prompt";
import { MAX_TOKENS } from "@/lib/admin/assistant/loop";
import { weigh } from "@/lib/admin/assistant/request";
import { runTool } from "@/lib/admin/assistant/tools";
import { commandCtx } from "@/lib/admin/commands/ctx";
import { fr } from "@/lib/admin/i18n/core";
import { adminT } from "@/lib/admin/lang-server";
import { MODEL } from "@/lib/ai/claude";
import { requireCan } from "@/lib/auth/session";
import { cleanCopy } from "@/lib/gallery/publish";
import { sniff } from "@/lib/requests/files";
import { photoLinks, startConversation, storePhoto } from "@/lib/server/privileged/assistant";

/*
 * What the assistant's panel asks for without a model (CON-335): rows from a chip, "show more" or a
 * past conversation, the list of past conversations, and photos. None of these costs a token.
 * Messages are French, translated by the panel. Questions go to /api/admin/assistant.
 */

const OFF = fr("L'assistant n'est pas activé pour le moment. Le reste de l'admin fonctionne.");
const LATER = fr("La lecture n'a pas abouti. Réessayez.");

/** the person, when the assistant is on for them */
const allowed = async () => assistantOpen((await requireCan("team")).role);

export async function readCard(tool: string, input: unknown): Promise<{ card?: Card; error?: string }> {
  if (!(await allowed())) return { error: OFF };
  if (!READINGS.has(tool)) return { error: LATER };
  // the same path as the model's own call: the person's rights, only commands that read
  const a = await runTool(tool, input, { ...(await commandCtx()), t: await adminT() });
  if (a.card) return { card: a.card };
  return { error: a.refused?.why === "denied" ? fr("Votre rôle ne permet pas de lire ceci.") : LATER };
}

export type Past = { id: string; title: string; at: string };

export async function pastConversations(): Promise<{ list?: Past[]; error?: string }> {
  if (!(await allowed())) return { error: OFF };
  const { sb } = await commandCtx();
  // the policy gives back this person's own, nobody else's; one whose first answer failed holds nothing to read
  const { data, error } = await sb.from("assistant_conversations").select("id, title, created_at, assistant_messages!inner(id)")
    .order("created_at", { ascending: false }).limit(1, { referencedTable: "assistant_messages" }).limit(50);
  if (error) return { error: LATER };
  return { list: data.map((c) => ({ id: c.id, title: c.title, at: c.created_at })) };
}

/** `over`: it can be read but not continued (closed, or begun with an older version of the prompt) */
export async function openConversation(id: string): Promise<{ turns?: Turn[]; over?: boolean; error?: string }> {
  if (!(await allowed())) return { error: OFF };
  if (!z.uuid().safeParse(id).success) return { error: LATER };
  const { sb } = await commandCtx();
  const [c, m, p] = await Promise.all([
    sb.from("assistant_conversations").select("prompt_version, closed_at").eq("id", id).maybeSingle(),
    sb.from("assistant_messages").select("role, content, created_at").eq("conversation_id", id).order("seq").limit(1000),
    sb.from("assistant_attachments").select("id, path, created_at").eq("conversation_id", id).order("created_at"),
  ]);
  if (c.error || m.error || p.error) return { error: LATER };
  if (!c.data) return { error: fr("Conversation introuvable.") };
  const links = await photoLinks(p.data.map((x) => x.path));
  const photos = p.data.flatMap((x) => { const url = links.get(x.path); return url ? [{ id: x.id, url, created_at: x.created_at }] : []; });
  return { turns: replay(m.data, photos), over: !!c.data.closed_at || c.data.prompt_version !== PROMPT_VERSION };
}

/** the browser made it smaller already; anything bigger than this did not come from the panel */
const MAX_BYTES = 3.5 * 1024 * 1024;

/**
 * Keeps one photo; starts the conversation when there is none yet, named after the message it comes with.
 * `stop` says that a cap of the day is reached: trying again would say the same.
 */
export async function addPhoto(form: FormData): Promise<{ conversation?: string; photo?: Photo; error?: string; stop?: PanelStop }> {
  if (!(await allowed())) return { error: OFF };
  const file = form.get("photo"), title = String(form.get("title") ?? "").trim(), given = form.get("conversation");
  const bad = fr("Cette image n'a pas pu être lue. Prenez la photo en JPEG ou PNG.");
  if (!(file instanceof File) || !file.size || file.size > MAX_BYTES || !title) return { error: bad };
  if (given !== null && !z.uuid().safeParse(given).success) return { error: LATER };
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!(sniff(bytes, "jpg") || sniff(bytes, "png") || sniff(bytes, "webp"))) return { error: bad };
  const clean = await cleanCopy(Buffer.from(bytes)).catch(() => null);
  if (!clean) return { error: bad };
  const failed = fr("La photo n'est pas partie. Réessayez.");
  let conversation = String(given);
  if (given === null) {
    // the question comes after its photos: ask for the least any call can cost
    const made = await startConversation({ title, promptVersion: PROMPT_VERSION, model: MODEL, promptTokens: weigh([]), maxTokens: MAX_TOKENS });
    if (!made.ok) return made.refused === "unavailable" ? { error: failed } : { error: made.message, stop: `cap_${made.refused}` };
    conversation = made.id;
  }
  const photo = await storePhoto(conversation, clean);
  // the conversation is given back even so: trying again must not start another one
  return photo ? { conversation, photo } : { conversation, error: failed };
}
