"use client";
import { useEffect, useId, useState, useSyncExternalStore } from "react";
import { useKitLang } from "@/lib/admin/lang-context";
import { type KitLang, kitText } from "./strings";
import { toast } from "./toast";
import { useOnline } from "./useOnline";

/** what a save answers: the admin's server actions already say `{ error }` or `{ ok }`, both work */
export type SaveReply = { ok?: unknown; error?: string | null } | void;

export type InlineSaveOptions<T> = {
  /** the value the server has now (the page's prop) */
  value: T;
  /** a server action, usually. Refuse with `{ error: "why, in plain words" }` */
  save: (next: T) => Promise<SaveReply>;
  /** the field's name, as in "Statut → En cours" */
  label: string;
  /** the value in words; a code such as "in_production" must never reach the toast */
  format?: (value: T) => string;
  /** for a value that is an object or an array; `Object.is` otherwise. Keep it outside the component */
  equal?: (a: T, b: T) => boolean;
  lang?: KitLang;
};

type Job<T> = { to: T; undo: boolean };
type View<T> = { value: T; saving: boolean; slow: boolean; reason: string | null };
type Config<T> = Omit<InlineSaveOptions<T>, "value" | "lang"> & { lang: KitLang };

const UNDO_MS = 6000;
const SLOW_MS = 300;
const isOffline = () => navigator.onLine === false;

/**
 * One field's saves, outside React so an undo pressed after the field left the page still works.
 *
 * Writes go one at a time. A change made while another is in flight (an undo, most often) shows
 * at once and is sent when the server has answered, so a fast click is never lost and two writes
 * never race (CON-178). Of several waiting changes only the last is sent.
 */
class FieldSaver<T> {
  private view: View<T>;
  private listeners = new Set<() => void>();
  /** what the server has, as far as we know */
  private saved: T;
  private prop: T;
  /** the page's value changed while a save was in flight: where to go back to if it fails */
  private newer: { value: T } | null = null;
  private next: Job<T> | null = null;
  private failed: Job<T> | null = null;
  private busy = false;

  constructor(
    value: T,
    private config: Config<T>,
    private toastId: string,
  ) {
    this.saved = this.prop = value;
    this.view = { value, saving: false, slow: false, reason: null };
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  snapshot = () => this.view;
  configure(config: Config<T>) {
    this.config = config;
  }

  /** the page came back with a value: take it, unless a save is in flight */
  sync(value: T) {
    if (this.same(value, this.prop)) return;
    this.prop = value;
    if (this.busy) {
      this.newer = { value };
      return;
    }
    this.saved = value;
    // what the person asked for is there now (saved in another tab, say): nothing left to retry
    if (this.failed && this.same(this.failed.to, value)) this.failed = null;
    this.show({ value, reason: this.failed ? this.view.reason : null });
  }

  set = (to: T) => {
    if (this.same(to, this.view.value)) {
      // the value it was rolled back to, picked on purpose: the person gave up on the failed one
      if (this.failed && !this.busy) this.settle(null, null);
      return;
    }
    this.request({ to, undo: false });
  };

  retry = () => {
    // offline the failed change stays where it is, ready for when the connection is back
    if (this.failed && !isOffline()) this.request(this.failed);
  };

  private same(a: T, b: T) {
    return (this.config.equal ?? Object.is)(a, b);
  }

  private show(patch: Partial<View<T>>) {
    this.view = { ...this.view, ...patch };
    this.listeners.forEach((fn) => fn());
  }

  private request(job: Job<T>) {
    // the undo on screen is about the change before this one: pressing it now would undo the wrong one
    toast.dismiss(this.toastId);
    this.next = job;
    this.failed = null;
    this.show({ value: job.to, saving: true, reason: null });
    if (!this.busy) void this.run();
  }

  private async run() {
    this.busy = true;
    const timer = setTimeout(() => this.show({ slow: true }), SLOW_MS);
    let done: (() => void) | null = null;
    while (this.next) {
      const job = this.next;
      this.next = null;
      done = null;
      // back to what the server already has, after a failure: nothing to send or to say
      if (this.same(job.to, this.saved)) continue;
      const from = this.saved;
      this.newer = null;
      const reason = await this.send(job.to);
      if (reason === null) {
        this.saved = job.to;
        done = () => this.sayDone(job, from);
      } else {
        this.saved = (this.newer as { value: T } | null)?.value ?? from;
        done = () => this.sayFailed(job, reason);
      }
    }
    clearTimeout(timer);
    this.busy = false;
    this.newer = null;
    this.settle(null, null);
    done?.();
  }

  /** null when saved, else the reason in plain words */
  private async send(to: T): Promise<string | null> {
    const t = kitText(this.config.lang);
    if (isOffline()) return t.offline;
    try {
      const r = await this.config.save(to);
      if (r && (r.error || r.ok === false)) return r.error || t.refused;
      return null;
    } catch {
      return isOffline() ? t.offline : t.noAnswer;
    }
  }

  private settle(failed: Job<T> | null, reason: string | null) {
    this.failed = failed;
    this.show({ value: this.saved, saving: false, slow: false, reason });
  }

  private sayDone(job: Job<T>, from: T) {
    const { lang, label, format = String } = this.config;
    const t = kitText(lang);
    if (job.undo) {
      toast(t.undone, { id: this.toastId });
      return;
    }
    toast(`${label} → ${format(job.to) || t.emptyValue}`, {
      id: this.toastId,
      duration: UNDO_MS,
      action: { label: t.undo, onAction: () => this.request({ to: from, undo: true }) },
    });
  }

  private sayFailed(job: Job<T>, reason: string) {
    this.settle(job, reason);
    // no field left to show it on (the row moved to another tab): say it where it can be seen,
    // and leave it there until the person has dealt with it
    if (this.listeners.size === 0) {
      const t = kitText(this.config.lang);
      toast.error(`${t.notSaved}${reason}`, { id: this.toastId, duration: Infinity, action: { label: t.retry, onAction: this.retry, dismiss: false } });
    }
  }
}

/**
 * Saves one field the moment it changes (spec D7): the new value shows at once, a toast says
 * "Statut → En cours" with "Annuler" for 6 s, and a refusal puts the old value back with
 * "Pas enregistré : <raison>" and Réessayer next to the field.
 *
 *   const status = useInlineSave({ value: order.status, label: "Statut", format: (s) => LABEL[s],
 *     save: (s) => setOrderStatus(order.id, s) });
 *
 * `InlineSelect` and `InlineInput` draw all of it; use the hook directly for another control and
 * show every state it returns: `value`, `slow` (spinner), `error` + `retry`, `offline` (disabled).
 *
 * - The `save` action must check the value with zod and the person's rights, as any action does.
 * - Never use it for a change that cannot be undone or that sends something to a client: that
 *   needs a confirm dialog, not an undo.
 * - In a list, key the row by its record id, so a refresh keeps the field and its pending change.
 */
export function useInlineSave<T>({ value, save, label, format, equal, lang: forcedLang }: InlineSaveOptions<T>) {
  const lang = useKitLang(forcedLang);
  const id = useId();
  const [field] = useState(() => new FieldSaver<T>(value, { save, label, format, equal, lang }, `inline-save-${id}`));
  // no deps: `save` and `format` are usually written inline, and the latest ones must be used
  useEffect(() => {
    field.configure({ save, label, format, equal, lang });
    field.sync(value);
  });
  const view = useSyncExternalStore(field.subscribe, field.snapshot, field.snapshot);
  const t = kitText(lang);
  return {
    value: view.value,
    set: field.set,
    saving: view.saving,
    /** in flight for more than 300 ms: show the spinner */
    slow: view.slow,
    /** the whole sentence, "Pas enregistré : <raison>"; null when there is nothing wrong */
    error: view.reason === null ? null : `${t.notSaved}${view.reason}`,
    retry: field.retry,
    /** disable the field: nothing can be saved until the connection is back */
    offline: !useOnline(),
  };
}
