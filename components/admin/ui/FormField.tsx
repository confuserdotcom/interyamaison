"use client";
import type { ReactNode } from "react";
import { Field, FieldDescription, FieldError, FieldLabel } from "@ui-sdk/react/field";
import { cn } from "@/lib/admin/cn";

/**
 * A label, a hint and an error around one control (ADR 0005). UI SDK ties them together:
 * the label names the control, the hint and the error describe it, and `invalid` sets
 * `aria-invalid`. Put a kit control inside (NumberField, SelectField draw their own `Field`,
 * so use this one for a control the kit does not wrap).
 *
 * `error` is the message a person reads; pass the server's refusal text. An empty or missing
 * `error` shows no error and no `aria-invalid`.
 */
export function FormField({
  label,
  hint,
  error,
  name,
  children,
  className,
}: {
  label: string;
  hint?: ReactNode;
  error?: string;
  name?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Field name={name} invalid={error ? true : undefined} className={cn("flex flex-col gap-1.5", className)}>
      <FieldLabel className="text-sm font-medium text-[var(--color-text-primary)]">{label}</FieldLabel>
      {children}
      {hint && <FieldDescription className="text-sm text-[var(--color-text-secondary)]">{hint}</FieldDescription>}
      <FieldError className="text-sm text-[var(--color-text-error)]">{() => error}</FieldError>
    </Field>
  );
}
