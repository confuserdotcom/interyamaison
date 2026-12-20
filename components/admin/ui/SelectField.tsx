"use client";
import { useKitLang } from "@/lib/admin/lang-context";
import type { ReactNode } from "react";
import { Select, SelectContent, SelectItem, SelectItemIndicator, SelectItemText, SelectTrigger, SelectValue } from "@ui-sdk/react/select";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/admin/cn";
import { FormField } from "./FormField";
import { type KitLang, kitText } from "./strings";

export type SelectOption = { value: string; label: string; disabled?: boolean };

/**
 * One choice from a list, with a label, a hint and an error (ADR 0005). UI SDK does the
 * keyboard (Enter/Space/arrows open it, typing jumps to a match, Esc closes it) and, with a
 * `name`, submits the chosen value in the form like a native select.
 *
 * Every option is at least 44 px high on a phone. Keep the list short; for a long one use a
 * combobox instead.
 */
export function SelectField({
  label,
  options,
  hint,
  error,
  name,
  value,
  defaultValue,
  onValueChange,
  placeholder,
  required,
  disabled,
  lang: forcedLang,
  triggerProps,
  className,
}: {
  label: string;
  options: SelectOption[];
  hint?: ReactNode;
  error?: string;
  name?: string;
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string | null) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  lang?: KitLang;
  /** extra data-* hooks on the trigger button, so e2e selectors keep working */
  triggerProps?: Record<`data-${string}`, string | boolean | undefined>;
  className?: string;
}) {
  const lang = useKitLang(forcedLang);
  const t = kitText(lang);
  return (
    <FormField label={label} hint={hint} error={error} name={name} className={className}>
      <Select
        items={options}
        value={value}
        defaultValue={defaultValue}
        onValueChange={onValueChange}
        placeholder={placeholder ?? t.choose}
        required={required}
        disabled={disabled}
      >
        <SelectTrigger
          className={cn(
            "inline-flex min-h-11 w-full max-w-64 cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-element)] border border-[var(--color-border)] bg-[var(--color-background-card)] px-3 text-start text-base text-[var(--color-text-primary)] outline-none md:min-h-9 md:text-sm",
            "focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-[var(--color-accent)] disabled:cursor-not-allowed disabled:opacity-50",
            "data-[invalid]:border-[var(--color-border-error)] data-[placeholder]:text-[var(--color-text-secondary)]",
          )}
          {...triggerProps}
        >
          <SelectValue />
          <ChevronDown aria-hidden size={16} className="shrink-0 text-[var(--color-icon-secondary)]" />
        </SelectTrigger>
        <SelectContent
          sideOffset={6}
          className="z-50 m-0 min-w-[var(--anchor-width)] overflow-y-auto overscroll-contain rounded-[var(--radius-container)] border border-[var(--color-border)] bg-[var(--color-background-popover)] p-1 text-sm text-[var(--color-text-primary)] shadow-[var(--shadow-med)] outline-none max-h-[var(--available-height)] origin-[var(--transform-origin)] transition-[opacity,scale] duration-150 starting:scale-[0.97] starting:opacity-0 motion-reduce:transition-none"
        >
          {options.map((o) => (
            <SelectItem
              key={o.value}
              value={o.value}
              disabled={o.disabled}
              className="relative flex min-h-11 cursor-pointer items-center justify-between gap-2.5 rounded-[var(--radius-element)] px-2.5 outline-none select-none md:min-h-9 data-[highlighted]:bg-[var(--color-overlay-hover)] data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50"
            >
              <SelectItemText>{o.label}</SelectItemText>
              <SelectItemIndicator>
                <Check aria-hidden size={16} />
              </SelectItemIndicator>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FormField>
  );
}
