import type { ReactNode } from "react";

/**
 * Label above, help under the label, error under the field. The input is passed as a render
 * function so it gets the ids that tie the help and error to it. The kit's `FormField` does the
 * same for client forms; this one also works in a server component.
 */
export function Field({ id, label, help, error, children }: {
  id: string;
  label: string;
  help?: ReactNode;
  error?: string;
  children: (a: { id: string; "aria-describedby"?: string; "aria-invalid"?: true }) => ReactNode;
}) {
  const helpId = help ? `${id}-help` : undefined;
  const errId = error ? `${id}-err` : undefined;
  const describedBy = [helpId, errId].filter(Boolean).join(" ") || undefined;
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-[var(--color-text-primary)]">{label}</label>
      {help && <p className="text-sm text-[var(--color-text-secondary)]" id={helpId}>{help}</p>}
      {children({ id, "aria-describedby": describedBy, ...(error ? { "aria-invalid": true as const } : {}) })}
      {error && <p className="field-error text-sm text-[var(--color-text-error)]" id={errId}>{error}</p>}
    </div>
  );
}
