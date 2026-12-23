import type Anthropic from "@anthropic-ai/sdk";
import { after } from "next/server";
import { z } from "zod";
import { commandCtx } from "@/lib/admin/commands/ctx";
import { assistantOpen } from "@/lib/admin/assistant/access";
import { type CutCall, usageOfCut } from "@/lib/admin/assistant/cut";
import { fromHere, readBody } from "@/lib/admin/assistant/door";
import { type LoopEvent, MAX_TOKENS, STOPPED, runTurn } from "@/lib/admin/assistant/loop";
import { PROMPT_VERSION, situation } from "@/lib/admin/assistant/prompt";
import { MAX_PHOTOS } from "@/lib/admin/assistant/photos";
import { requestFor, weigh } from "@/lib/admin/assistant/request";
import { runTool } from "@/lib/admin/assistant/tools";
import { fr } from "@/lib/admin/i18n/core";
import { adminT } from "@/lib/admin/lang-server";
import { MODEL, claude } from "@/lib/ai/claude";
import { gate } from "@/lib/auth/access";
import { getAssurance, getStaff } from "@/lib/auth/session";
import { REFUSED, appendMessages, holdCall, settleCall, startConversation } from "@/lib/server/privileged/assistant";

/*
 * The admin assistant (CON-334, ADR 0030): one message from a signed-in person, answered as a stream
 * of server-sent events. The first is `conversation` with the id to send next time; then the events
 * of lib/admin/assistant/loop.ts, ending with `done` or `stop`. A refusal before the stream is JSON
 * with a `message` to show.
 *
 * It lives under /api, which proxy.ts does not filter: the check below is the gate.
 */

export const maxDuration = 300;

const body = z.object({
  /** left out to start a new conversation */
  conversation: z.uuid().optional(),
  text: z.string().trim().min(1).max(4000),
  page: z.string().max(200).optional(),
  /** photos already stored in this conversation (app/admin/(app)/assistant/actions.ts) */
  photos: z.array(z.uuid()).max(MAX_PHOTOS).optional(),
});
/** sent with the message: the language cookie is for /admin only, so it never reaches this address */
const language = z.object({ lang: z.enum(["fr", "en"]) });

export async function POST(req: Request) {
  // both before anything else, so a page of another site or a stranger costs no more than this
  const here = fromHere(req.headers);
  const { value: sent, tooLong } = here ? await readBody(req) : { value: null, tooLong: false };
  const t = await adminT(language.safeParse(sent).data?.lang);
  const no = (status: number, error: string, message: string) => Response.json({ error, message: t(message) }, { status, headers: { "cache-control": "no-store" } });
  if (!here) return no(403, "origin", fr("Demande refusée : elle ne vient pas de l'admin."));
  if (tooLong) return no(413, "bad", fr("Message vide ou trop long."));

  const me = await getStaff();
  const g = gate(me, "team", me ? await getAssurance() : undefined);
  if (!me || g !== "ok") return no(g === "login" ? 401 : 403, g, g === "login" ? fr("Session expirée. Reconnectez-vous.") : fr("Entrez d'abord votre code à 6 chiffres."));
  const ai = assistantOpen(me.role) ? claude() : null;
  if (!ai) return no(503, "off", STOPPED.off);
  const parsed = body.safeParse(sent);
  if (!parsed.success) return no(400, "bad", fr("Message vide ou trop long."));
  const { text, page, photos = [] } = parsed.data;

  const ctx = { ...(await commandCtx("assistant")), t };
  // Cookies cannot be written once the stream has begun, and a session renewed without its cookie
  // signs the person out. So a session that would end during the stream is renewed now.
  const { data: { session } } = await ctx.sb.auth.getSession();
  if (session?.expires_at && session.expires_at * 1000 < Date.now() + (maxDuration + 120) * 1000) await ctx.sb.auth.refreshSession();

  const now = new Date();
  const turnWith = (attached: number): Anthropic.MessageParam[] => [{ role: "user", content: [{ type: "text", text }] }, situation({ name: me.name, role: me.role, lang: t.lang, page, photos: attached, now })];
  const costOf = (messages: Anthropic.MessageParam[]) => ({ model, promptTokens: weigh(messages), maxTokens: MAX_TOKENS });

  let conversation = parsed.data.conversation;
  let model = MODEL;
  let history: Anthropic.MessageParam[] = [];
  if (conversation) {
    // read as the person: someone else's conversation does not exist for them
    const [{ data: c }, stored] = await Promise.all([
      ctx.sb.from("assistant_conversations").select("model, prompt_version, closed_at").eq("id", conversation).maybeSingle(),
      messagesOf(ctx.sb, conversation),
    ]);
    if (!c) return no(404, "not_found", fr("Conversation introuvable."));
    // the API refuses a conversation whose beginning changed
    if (c.closed_at || c.prompt_version !== PROMPT_VERSION) return no(409, "closed", fr("Cette conversation est terminée. Commencez-en une nouvelle."));
    if (!stored) return no(503, "unavailable", REFUSED.unavailable);
    model = c.model;
    history = stored;
  } else {
    const made = await startConversation({ title: text, promptVersion: PROMPT_VERSION, ...costOf(turnWith(0)) });
    if (!made.ok) return made.refused === "unavailable" ? no(503, "unavailable", made.message) : no(429, `cap_${made.refused}`, made.message);
    conversation = made.id;
  }

  const id = conversation;
  // counted as the person: a photo of another conversation is not theirs to mention
  const { count: attached } = photos.length
    ? await ctx.sb.from("assistant_attachments").select("id", { count: "exact", head: true }).eq("conversation_id", id).in("id", photos)
    : { count: 0 };
  const stopped = new AbortController();
  req.signal.addEventListener("abort", () => stopped.abort(), { once: true });
  // a stopped call is settled once the person is gone: keep the function alive until then
  let ended = () => {};
  const end = new Promise<void>((r) => { ended = r; });
  after(() => end);
  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(out) {
      const send = (e: LoopEvent | { type: "conversation"; id: string }) => {
        if (stopped.signal.aborted) return;
        try { out.enqueue(enc.encode(`data: ${JSON.stringify(e)}\n\n`)); } catch { stopped.abort(); }
      };
      send({ type: "conversation", id });
      try {
        let spent = (): ReturnType<typeof usageOfCut> => null;
        await runTurn(history, history.length, turnWith(attached ?? 0), {
          call: async (messages, onText) => {
            const start = Date.now();
            const tries: CutCall["tries"] = [];
            const s = ai.messages.stream(requestFor(model, messages), {
              signal: stopped.signal,
              // runs once for each try, the SDK's own retries included
              middleware: [async (request, next) => {
                const n = tries.push(null) - 1;
                const res = await next(request);
                tries[n] = res.status;
                return res;
              }],
            });
            spent = () => usageOfCut({ tries, message: s.currentMessage, latencyMs: Date.now() - start });
            s.on("text", onText);
            return s.finalMessage();
          },
          spent: () => spent(),
          hold: (messages) => holdCall({ conversation: id, ...costOf(messages) }),
          settle: (call, c) => settleCall(call, { model, ...c }),
          save: (after, messages) => appendMessages(id, after, messages),
          tool: (name, input) => runTool(name, input, ctx),
          emit: (e) => send(e.type === "stop" ? { ...e, message: t(e.message) } : e),
          signal: stopped.signal,
        });
      } catch (e) {
        console.error("[admin assistant]", e instanceof Error ? e.message : e);
        send({ type: "stop", reason: "failed", message: t(STOPPED.failed) });
      }
      try { out.close(); } catch { /* the person left */ }
      ended();
    },
    cancel() { stopped.abort(); },
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store, no-transform", "x-accel-buffering": "no" } });
}

/** the whole conversation in order, or null when it could not be read in full */
async function messagesOf(sb: Awaited<ReturnType<typeof commandCtx>>["sb"], conversation: string): Promise<Anthropic.MessageParam[] | null> {
  const all: Anthropic.MessageParam[] = [];
  // the database gives at most 1000 rows at a time
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from("assistant_messages").select("role, content").eq("conversation_id", conversation).order("seq").range(from, from + 999);
    if (error) { console.error("[admin assistant] conversation not read:", error.message); return null; }
    all.push(...(data as unknown as Anthropic.MessageParam[]));
    if (data.length < 1000) return all;
  }
}
