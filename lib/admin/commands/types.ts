import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";
import type { Cap, Gate, Role } from "@/lib/auth/access";
import type { Database } from "@/lib/db/types";
import type { T, Vars } from "@/lib/admin/i18n/core";

/**
 * A command is one admin action written once, for every caller: the screens today, the assistant and
 * the MCP server later (CON-328, project "Admin assistant"). It takes typed input, never a form, and
 * answers with an Outcome, never a redirect or a throw for a case the caller must handle.
 */

/**
 * How much a change needs before it runs when the assistant asks for it (decided 2026-12-20, D1):
 * read changes nothing; undo applies at once and can be undone; tap waits for the person's tap
 * (prices, promotions, publishing, payments, invoices, anything sent to a client).
 */
export type Rung = "read" | "undo" | "tap";
export const RUNGS: readonly Rung[] = ["read", "undo", "tap"];

/** the person running the command and what they act with; built from the session by `commandCtx` */
export type Ctx = {
  staff: { id: string; role: Role } | null;
  /** second-step level, as Supabase reports it */
  aal: { current: string | null; next: string | null };
  /** the person's language, for the few readings that write whole sentences; French when left out */
  t?: T;
  /** the person's own client: row-level security applies to everything a command reads or writes */
  sb: SupabaseClient<Database>;
  /** what to refresh after a change: the shop's cache tag, an admin page */
  refresh: { tag: (name: string) => void; path: (path: string, type?: "page" | "layout") => void };
  /**
   * Work to do once the answer has gone back (Next's `after`): a message to the client, a stock
   * reservation. In the command, so every caller does it, not only the screen.
   */
  after: (work: () => unknown) => void;
};

/** why a command did not run; every message is ready to show (French, translated by the screen) */
export type Outcome<R, C = never> =
  | { ok: true; value: R }
  /** the person may not do this now: not signed in, not their role, or the second step is missing */
  | { ok: false; refused: Exclude<Gate, "ok"> }
  /** the input does not have the command's shape: a page left open on an old version, or a caller's bug */
  | { ok: false; malformed: string[] }
  /**
   * the input has the right shape but says something wrong; `fields` names the fields to correct.
   * `vars` fills the {placeholders} of `invalid`, so a screen translates the French first, then fills it.
   */
  | { ok: false; invalid: string; fields?: Record<string, string>; vars?: Vars }
  /** someone else changed the record since it was read: nothing was saved; `vars` as for `invalid` */
  | { ok: false; conflict: string; vars?: Vars }
  /** nothing was saved yet: the person must see this first and send it back to confirm */
  | { ok: false; confirm: C }
  /** the database or a service failed; safe to try again */
  | { ok: false; failed: string };

export type Command<I, R, C = never> = {
  /** `domain.verb`, stable: tools, logs and tests use it */
  name: string;
  cap: Cap;
  rung: Rung;
  /** what it does, in a few words, for the assistant's tool list and the journal */
  label: { fr: string; en: string };
  input: z.ZodType<I>;
  run: (ctx: Ctx, input: I) => Promise<Outcome<R, C>>;
  /**
   * Set on a command that sends something to a client (an e-mail, a WhatsApp message, a quote).
   * Such a command is `tap` and has a `preview`: the assistant shows what would go out, and only
   * the person's tap runs it (CON-330). registry.test.ts holds every such command to this.
   */
  sends?: true;
  /** what `run` would do with this input, worked out without doing it: nothing is sent or saved */
  preview?: (ctx: Ctx, input: I) => Promise<Outcome<unknown>>;
};

/** one place to declare a command, so its input and outcome types stay tied to its schema */
export const command = <I, R, C = never>(c: Command<I, R, C>) => c;

/** the registry holds commands of every shape */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyCommand = Command<any, any, any>;
