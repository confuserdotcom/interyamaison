"use client";
import { useEffect, useEffectEvent, useState, useSyncExternalStore } from "react";
import { useKitLang } from "@/lib/admin/lang-context";
import { type KitLang, kitText } from "./strings";

export const DRAFT_PAUSE_MS = 800;

/** what a draft's save answers. `conflict` says who changed it elsewhere: nothing was written */
export type DraftReply<R> = { ok: R; version: number } | { error: string; line?: number; field?: string } | { conflict: string };
export type DraftPhase = "saved" | "waiting" | "saving" | "failed" | "conflict";

type View<R> = { phase: DraftPhase; version: number; result: R | null; savedAt: number | null; error: string | null; line: number | null; field: string | null };
type Save<D, R> = (draft: D, version: number) => Promise<DraftReply<R>>;

const isOffline = () => navigator.onLine === false;

/**
 * One draft's saves, outside React so the last words typed still go when the page is left.
 *
 * One write at a time: what is typed meanwhile goes next, with the version the server just gave.
 * After a refusal it waits for a change (or Réessayer) instead of sending the same mistake again.
 * After a conflict it stops: only a reload shows what the other person wrote.
 */
class DraftSaver<D, R> {
  private view: View<R>;
  private listeners = new Set<() => void>();
  private draft: D;
  /** what the server has, as text: a draft is plain data */
  private saved: string;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private busy = false;

  constructor(draft: D, version: number, private save: Save<D, R>, private lang: KitLang) {
    this.draft = draft;
    this.saved = JSON.stringify(draft);
    this.view = { phase: "saved", version, result: null, savedAt: null, error: null, line: null, field: null };
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  snapshot = () => this.view;
  configure(save: Save<D, R>, lang: KitLang) {
    this.save = save;
    this.lang = lang;
  }
  private show(patch: Partial<View<R>>) {
    this.view = { ...this.view, ...patch };
    this.listeners.forEach((fn) => fn());
  }
  private get dirty() {
    return JSON.stringify(this.draft) !== this.saved;
  }

  change = (draft: D) => {
    this.draft = draft;
    if (this.view.phase === "conflict") return;
    clearTimeout(this.timer);
    if (this.busy) return; // it goes out when the server has answered
    if (!this.dirty) return this.show({ phase: "saved", error: null, line: null, field: null });
    this.show({ phase: "waiting", error: null, line: null, field: null });
    this.timer = setTimeout(() => void this.run(), DRAFT_PAUSE_MS);
  };

  /** now, without waiting for the pause: leaving the page, Réessayer, back online */
  flush = () => {
    clearTimeout(this.timer);
    if (!this.busy && this.dirty && this.view.phase !== "conflict") void this.run();
  };

  private async run() {
    this.busy = true;
    const t = kitText(this.lang);
    while (this.dirty) {
      const sent = this.draft;
      if (isOffline()) {
        this.show({ phase: "failed", error: t.offline, line: null, field: null });
        break;
      }
      this.show({ phase: "saving", error: null, line: null, field: null });
      let reply: DraftReply<R>;
      try {
        reply = await this.save(sent, this.view.version);
      } catch {
        reply = { error: isOffline() ? t.offline : t.noAnswer };
      }
      if ("conflict" in reply) {
        this.show({ phase: "conflict", error: reply.conflict });
        break;
      }
      if ("error" in reply) {
        this.show({ phase: "failed", error: reply.error, line: reply.line ?? null, field: reply.field ?? null });
        // typed since: the new draft deserves its own try, after the usual pause
        if (this.draft !== sent) this.timer = setTimeout(() => void this.run(), DRAFT_PAUSE_MS);
        break;
      }
      this.saved = JSON.stringify(sent);
      this.show({ phase: this.dirty ? "waiting" : "saved", version: reply.version, result: reply.ok, savedAt: Date.now() });
    }
    this.busy = false;
  }
}

/**
 * Saves a whole draft by itself, 800 ms after the last change (spec D8). For one field, use
 * `useInlineSave`. `draft` and `version` are where the page starts; later ones are ignored, so a
 * refresh never replaces what is being typed. Give the component a `key` per record.
 *
 * Act on the record (send it, print it) only while `clean` is true: that is what the server has.
 */
export function useDraftSave<D, R>({ draft, version, save, lang: forcedLang }: { draft: D; version: number; save: Save<D, R>; lang?: KitLang }) {
  const lang = useKitLang(forcedLang);
  const [saver] = useState(() => new DraftSaver<D, R>(draft, version, save, lang));
  useEffect(() => saver.configure(save, lang));
  const view = useSyncExternalStore(saver.subscribe, saver.snapshot, saver.snapshot);
  const online = useEffectEvent(() => { if (view.phase === "failed") saver.flush(); });
  useEffect(() => {
    const back = () => online();
    const hide = () => { if (document.visibilityState === "hidden") saver.flush(); };
    window.addEventListener("online", back);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("online", back);
      document.removeEventListener("visibilitychange", hide);
      saver.flush();
    };
  }, [saver]);
  const clean = view.phase === "saved";
  // after a conflict the person was told, and Recharger is the way out: no second question
  const guard = !clean && view.phase !== "conflict";
  useEffect(() => {
    if (!guard) return;
    // closing the tab cannot wait for the server: the browser asks before losing the last words
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [guard]);
  return { ...view, clean, change: saver.change, retry: saver.flush };
}
