"use client";
import type { ReactNode } from "react";
import {
  NumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
} from "@ui-sdk/react/number-input";
import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/admin/cn";
import { FormField } from "./FormField";
import { type KitLang, kitText } from "./strings";

/** The units the admin shows next to a number. The text is what a person reads. */
export const UNIT = { dh: "DH", dhPerM2: "DH/m²", dhPerM: "DH/m", percent: "%", days: "jours", hours: "h" } as const;

const button =
  "inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center text-[var(--color-icon-secondary)] outline-none select-none hover:bg-[var(--color-overlay-hover)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-accent)] disabled:cursor-not-allowed disabled:opacity-50 md:min-h-9 md:min-w-9";

/**
 * A number with a unit after it (DH, DH/m², %), step buttons and a label, hint and error.
 * UI SDK holds the number, steps it with ArrowUp/ArrowDown and the buttons, and clamps it to
 * `min`/`max` on Enter or blur. With a `name` it submits the number as is (no thousands
 * separator), so a server action reads it with `Number(formData.get(name))`.
 *
 * `unit` is plain text drawn after the number. For a percentage stored as 15 (not 0.15) pass
 * `unit="%"`, not a percent format.
 */
export function NumberField({
  label,
  unit,
  hint,
  error,
  name,
  value,
  defaultValue,
  onValueChange,
  min,
  max,
  step = 1,
  required,
  disabled,
  lang = "fr",
  controlProps,
  className,
}: {
  label: string;
  unit?: ReactNode;
  hint?: ReactNode;
  error?: string;
  name?: string;
  value?: number | null;
  defaultValue?: number;
  onValueChange?: (value: number | null) => void;
  min?: number;
  max?: number;
  step?: number;
  required?: boolean;
  disabled?: boolean;
  lang?: KitLang;
  /** extra data-* hooks on the text input, so e2e selectors keep working */
  controlProps?: Record<`data-${string}`, string | boolean | undefined>;
  className?: string;
}) {
  const t = kitText(lang);
  return (
    <FormField label={label} hint={hint} error={error} name={name} className={className}>
      <NumberInput
        value={value}
        defaultValue={defaultValue}
        onValueChange={onValueChange}
        min={min}
        max={max}
        step={step}
        required={required}
        disabled={disabled}
        locale={lang === "fr" ? "fr-MA" : "en"}
        // a plain number in the hidden input: "1 250" with a narrow space would not parse on the server
        format={{ useGrouping: false, maximumFractionDigits: step < 1 ? 2 : 0 }}
      >
        <NumberInputGroup
          className={cn(
            "inline-flex w-full max-w-64 items-stretch overflow-hidden rounded-[var(--radius-element)] border border-[var(--color-border)] bg-[var(--color-background-card)]",
            "focus-within:outline-2 focus-within:outline-[var(--color-accent)]",
            "data-[invalid]:border-[var(--color-border-error)]",
          )}
        >
          <NumberInputDecrement aria-label={t.decrease} className={cn(button, "border-r border-[var(--color-border)]")}>
            <Minus aria-hidden size={16} />
          </NumberInputDecrement>
          <NumberInputControl
            className="min-h-11 min-w-0 flex-1 rounded-none border-0 bg-transparent px-3 shadow-none text-end text-base text-[var(--color-text-primary)] tabular-nums outline-none md:min-h-9 md:text-sm"
            inputMode={step < 1 ? "decimal" : "numeric"}
            autoComplete="off"
            {...controlProps}
          />
          {unit && (
            <span aria-hidden className="inline-flex items-center pe-3 text-sm text-[var(--color-text-secondary)]">
              {unit}
            </span>
          )}
          <NumberInputIncrement aria-label={t.increase} className={cn(button, "border-l border-[var(--color-border)]")}>
            <Plus aria-hidden size={16} />
          </NumberInputIncrement>
        </NumberInputGroup>
      </NumberInput>
    </FormField>
  );
}
