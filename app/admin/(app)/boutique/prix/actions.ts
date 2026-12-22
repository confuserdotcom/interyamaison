"use server";
import { fr } from "@/lib/admin/i18n/core";
import { adminT } from "@/lib/admin/lang-server";
import { commandCtx } from "@/lib/admin/commands/ctx";
import { execute } from "@/lib/admin/commands/execute";
import { previewPrices as previewCommand } from "@/lib/admin/commands/prices/previewPrices";
import { publishPrices as publishCommand } from "@/lib/admin/commands/prices/publishPrices";
import { restorePrices as restoreCommand } from "@/lib/admin/commands/prices/restorePrices";
import { screenMessage } from "@/lib/admin/commands/screen";
import type { Outcome } from "@/lib/admin/commands/types";
import { requireCan } from "@/lib/auth/session";
import type { ExampleResult } from "@/lib/shop/rateExamples";

export type PublishResult = { ok: true; version: number } | { ok: false; error: string };
export type PreviewResult = { ok: true; examples: ExampleResult[]; changes: number } | { ok: false; error: string };

// The price editor's actions run the prices.* commands (CON-329); the rules live there.

/** a message the page shows through `t`; one with {placeholders} is translated here, before it is filled */
async function message(o: Exclude<Outcome<unknown>, { ok: true }>, stale?: string): Promise<string> {
  if ("invalid" in o && o.vars) return (await adminT())(o.invalid, o.vars);
  return screenMessage(o, stale);
}

/** the example pieces priced before (what is live) and after (the draft), by priceFor on the server */
export async function previewPrices(draft: unknown): Promise<PreviewResult> {
  await requireCan("catalogue.write");
  const o = await execute(previewCommand, { rates: draft }, await commandCtx());
  if (o.ok) return { ok: true, examples: o.value.examples, changes: o.value.changes.length };
  return { ok: false, error: await message(o, fr("Ces tarifs ne sont pas valides. Rien n'a été enregistré.")) };
}

/** put a draft on the site: the role and second step are checked here and again in the database function */
export async function publishPrices(draft: unknown, expectedVersion: number, note: string): Promise<PublishResult> {
  await requireCan("catalogue.write");
  const o = await execute(publishCommand, { rates: draft, expectedVersion, note }, await commandCtx());
  return o.ok ? { ok: true, version: o.value.version } : { ok: false, error: await message(o) };
}

/** publish an old set again, as a new one: the history only grows */
export async function restorePrices(setId: string, expectedVersion: number): Promise<PublishResult> {
  await requireCan("catalogue.write");
  const o = await execute(restoreCommand, { setId, expectedVersion }, await commandCtx());
  return o.ok ? { ok: true, version: o.value.version } : { ok: false, error: await message(o, fr("Jeu de prix inconnu.")) };
}
