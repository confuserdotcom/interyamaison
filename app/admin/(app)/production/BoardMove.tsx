"use client";
import { useActionState } from "react";
import { useT } from "@/app/admin/Providers";
import { quietLook } from "@/components/admin/ui";
import { Alert } from "../../Alert";
import { type ActState, setOrderStep } from "../orders/actions";

const start: ActState = { seq: 0 };

/** moves an order to the next stage: the same change as the order's own step form */
export function BoardMove({ id, version, next, due, label }: { id: string; version: number; next: string; due: string; label: string }) {
  const t = useT();
  const [state, act, busy] = useActionState(setOrderStep, start);
  return (
    <form action={act} className="flex flex-col items-end gap-2" data-board-move={next}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="seq" value={state.seq} />
      <input type="hidden" name="status" value={next} />
      <input type="hidden" name="due_on" value={due} />
      <button className={quietLook} disabled={busy}>{busy ? "…" : t(label)}</button>
      {state.error && <Alert kind="bad" className="text-left whitespace-normal">{t(state.error)}</Alert>}
    </form>
  );
}
