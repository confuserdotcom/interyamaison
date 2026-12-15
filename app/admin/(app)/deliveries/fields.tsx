"use client";
import { useT } from "@/app/admin/Providers";
import { type ReactNode, useId } from "react";
import { cn } from "@/lib/admin/cn";
/** CON-130: the card look lives in the kit now; pages importing this path keep working */
export { choiceCardLook } from "@/components/admin/ui/choice-cards";

/**
 * The pieces of the delivery form (CON-135), shared by the order page and the "plan together"
 * sheet on Commandes so both read the same: label above, every field the same height, hint
 * under, one gap between rows. Native inputs and selects on purpose: on a phone they open the
 * system date and list pickers.
 */

/** label, control, optional hint; the render prop hands the control its id and hint id */
export function Field({
  label,
  optional,
  hint,
  className,
  children,
}: {
  label: string;
  optional?: boolean;
  hint?: ReactNode;
  className?: string;
  children: (a: { id: string; "aria-describedby"?: string }) => ReactNode;
}) {
  const t = useT();
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      {/* one span inside: the old `.adm label` rule makes a label a grid, which would put
          "(facultatif)" on a line of its own and push this field below its neighbour */}
      <label htmlFor={id} className="text-sm font-medium text-[var(--color-text-primary)]">
        <span>
          {label}
          {optional && <span className="font-normal text-[var(--color-text-secondary)]"> {t("(facultatif)")}</span>}
        </span>
      </label>
      {children({ id, "aria-describedby": hint ? hintId : undefined })}
      {hint && <p id={hintId} className="text-sm text-[var(--color-text-secondary)]">{hint}</p>}
    </div>
  );
}

/** two fields side by side from a small tablet up, one column on a phone; tops aligned */
export const pairLook = "grid items-start gap-4 sm:grid-cols-2";

