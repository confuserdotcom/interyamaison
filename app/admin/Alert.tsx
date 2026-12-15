"use client";
import { CircleAlert, CircleCheck } from "lucide-react";
import { cn } from "@/lib/admin/cn";
import { useT } from "./Providers";

/**
 * A sentence that answers a form: an error says what happened and how to fix it; success repeats
 * the verb in the past. `alert alert-<kind>` stay as names the browser tests find it by.
 *
 * A plain-text message is shown in the person's language here, once, so a server action can
 * return its French (marked `fr("…")` where it is written, ADR 0017) and every form that shows it
 * gets the English for free.
 */
export function Alert({ kind, children, className }: { kind: "bad" | "ok"; children: React.ReactNode; className?: string }) {
  const t = useT();
  const Icon = kind === "bad" ? CircleAlert : CircleCheck;
  return (
    <p
      className={cn(
        `alert alert-${kind} flex items-start gap-2.5 rounded-[var(--radius-element)] border px-3 py-2.5 text-sm`,
        kind === "bad"
          ? "border-[var(--color-border-error)] bg-[var(--color-error-muted)] text-[var(--color-on-error-muted)]"
          : "border-[var(--color-border-success)] bg-[var(--color-success-muted)] text-[var(--color-on-success-muted)]",
        className,
      )}
      role={kind === "bad" ? "alert" : "status"}
    >
      <Icon aria-hidden="true" className="mt-px size-[18px] flex-none" strokeWidth={1.75} />
      <span className="min-w-0">{typeof children === "string" ? t(children) : children}</span>
    </p>
  );
}
