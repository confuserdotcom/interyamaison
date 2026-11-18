import type { ReactNode } from "react";

/**
 * Label above, help under the label, error under the field. The input is passed
 * as a render function so it gets the ids that tie the help and error to it.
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
    <div className="field">
      <label htmlFor={id} className="label">{label}</label>
      {help && <p className="help" id={helpId}>{help}</p>}
      {children({ id, "aria-describedby": describedBy, ...(error ? { "aria-invalid": true as const } : {}) })}
      {error && <p className="field-error" id={errId}>{error}</p>}
    </div>
  );
}
