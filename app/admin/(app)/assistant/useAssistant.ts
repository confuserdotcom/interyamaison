"use client";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAdminLang } from "@/app/admin/Providers";
import { type PanelStop, type StreamEvent, type Turn, applyEvent, ended, takeEvents } from "@/lib/admin/assistant/panel";
import { fr } from "@/lib/admin/i18n/core";
import { addPhoto, openConversation, readCard } from "./actions";

/** a photo chosen in the browser, already made smaller; `id` once the server keeps it */
export type Picked = { key: string; blob: Blob; url: string; id?: string };

const CUT = fr("La connexion a coupé. Réessayez.");
const HTTP: Record<string, PanelStop> = { login: "login", mfa: "mfa", "mfa-setup": "mfa-setup", denied: "denied", off: "off", bad: "bad", not_found: "not_found", closed: "closed", unavailable: "unavailable", cap_person: "cap_person", cap_company: "cap_company" };
const newKey = () => crypto.randomUUID();

/**
 * One conversation as the panel shows it (CON-335): asks the route, follows its stream, and keeps
 * what is needed to try again. The words and rows come from lib/admin/assistant/panel.ts.
 */
export function useAssistant() {
  const { lang } = useAdminLang();
  const page = usePathname();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  /** a past conversation that can only be read */
  const [over, setOver] = useState(false);
  const conversation = useRef<string | undefined>(undefined);
  const live = useRef<AbortController | null>(null);
  /** the photos of each turn, for "Réessayer" */
  const picked = useRef(new Map<string, Picked[]>());

  const patch = useCallback((key: string, f: (t: Turn) => Turn) => setTurns((all) => all.map((t) => (t.key === key ? f(t) : t))), []);
  const forget = useCallback(() => {
    for (const list of picked.current.values()) for (const p of list) URL.revokeObjectURL(p.url);
    picked.current.clear();
  }, []);
  useEffect(() => () => { live.current?.abort(); forget(); }, [forget]);

  const run = useCallback(async (key: string, text: string, photos: Picked[]) => {
    const stop = new AbortController();
    live.current = stop;
    setBusy(true);
    const fail = (reason: PanelStop, message: string) => patch(key, (t) => ({ ...ended(t), state: "failed", stop: { reason, message } }));
    try {
      for (const p of photos) {
        if (p.id) continue;
        const form = new FormData();
        form.set("photo", new File([p.blob], "photo.jpg", { type: p.blob.type }));
        form.set("title", text);
        if (conversation.current) form.set("conversation", conversation.current);
        const r = await addPhoto(form).catch(() => ({ error: CUT }) as Awaited<ReturnType<typeof addPhoto>>);
        if (stop.signal.aborted) return;
        if (r.conversation) conversation.current = r.conversation;
        if (!r.photo) return fail(r.stop ?? "photo", r.error ?? CUT);
        p.id = r.photo.id;
      }
      const res = await fetch("/api/admin/assistant", {
        method: "POST", headers: { "content-type": "application/json" }, signal: stop.signal,
        body: JSON.stringify({ text, lang, page, conversation: conversation.current, photos: photos.flatMap((p) => (p.id ? [p.id] : [])) }),
      });
      if (!res.ok || !res.body) {
        const e = (await res.json().catch(() => null)) as { error?: string; message?: string } | null;
        return fail(HTTP[e?.error ?? ""] ?? "failed", e?.message ?? CUT);
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let rest = "", over = false;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        const got = takeEvents(rest + value);
        rest = got.rest;
        for (const e of got.events as StreamEvent[]) {
          if (e.type === "conversation") conversation.current = e.id;
          if (e.type === "done" || e.type === "stop") over = true;
        }
        patch(key, (t) => got.events.reduce(applyEvent, t));
      }
      if (!over) fail("network", CUT);
    } catch {
      if (!stop.signal.aborted) fail("network", CUT);
    } finally {
      // a newer question, or a new conversation, may have taken over
      if (live.current === stop) { live.current = null; setBusy(false); }
    }
  }, [lang, page, patch]);

  const ask = useCallback((text: string, photos: Picked[] = []) => {
    const key = newKey();
    picked.current.set(key, photos);
    setTurns((all) => [...all, { key, text, photos: photos.map((p) => ({ id: p.key, url: p.url })), parts: [], state: "waiting" }]);
    void run(key, text, photos);
  }, [run]);

  const retry = useCallback((turn: Turn) => {
    if (turn.text === null) return;
    patch(turn.key, (t) => ({ ...t, parts: [], state: "waiting", stop: undefined }));
    void run(turn.key, turn.text, picked.current.get(turn.key) ?? []);
  }, [patch, run]);

  const stop = useCallback(() => {
    live.current?.abort();
    live.current = null;
    setBusy(false);
    setTurns((all) => all.map((t) => (t.state === "waiting" ? { ...ended(t), state: "stopped" } : t)));
  }, []);

  const reset = useCallback(() => {
    stop();
    forget();
    conversation.current = undefined;
    setTurns([]);
    setOver(false);
  }, [forget, stop]);

  /** a chip: rows straight from the command, no model */
  const show = useCallback(async (id: string, label: string, tool: string, input: unknown) => {
    const key = newKey();
    setTurns((all) => [...all, { key, text: null, label, photos: [], parts: [{ type: "tool", id, name: tool, input, state: "running" }], state: "waiting" }]);
    const r = await readCard(tool, input).catch(() => ({ error: CUT }) as Awaited<ReturnType<typeof readCard>>);
    patch(key, (t) => applyEvent(t, { type: "result", id, name: tool, error: !r.card, card: r.card }));
    patch(key, (t) => (r.card ? { ...t, state: "done" } : { ...t, state: "failed", stop: { reason: "bad", message: r.error ?? CUT } }));
  }, [patch]);

  /** opens a past conversation; gives back a message when it could not */
  const load = useCallback(async (id: string): Promise<string | null> => {
    const r = await openConversation(id).catch(() => ({ error: CUT }) as Awaited<ReturnType<typeof openConversation>>);
    if (!r.turns) return r.error ?? CUT;
    reset();
    conversation.current = id;
    setTurns(r.turns);
    setOver(!!r.over);
    return null;
  }, [reset]);
  const reload = useCallback(() => (conversation.current ? load(conversation.current) : Promise.resolve(null)), [load]);

  return { turns, busy, over, ask, retry, stop, reset, show, load, reload };
}
