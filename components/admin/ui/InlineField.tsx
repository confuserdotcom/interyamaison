"use client";
import { type ReactNode, useRef, useState } from "react";
import { Input } from "@ui-sdk/react/input";
import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/admin/cn";
import { useKitLang } from "@/lib/admin/lang-context";
import { FormField } from "./FormField";
import { fieldLook } from "./looks";
import { SelectField, type SelectOption } from "./SelectField";
import { type KitLang, kitText } from "./strings";
import { type SaveReply, useInlineSave } from "./useInlineSave";

type Saver = Pick<ReturnType<typeof useInlineSave>, "slow" | "error" | "retry" | "offline">;

/** what every field that saves itself shows around its control: the spinner, and Réessayer */
function Frame({ saver, label, lang, className, children }: { saver: Saver; label: string; lang: KitLang; className?: string; children: ReactNode }) {
  const t = kitText(lang);
  const box = useRef<HTMLDivElement>(null);
  return (
    <div ref={box} className={cn("relative flex min-w-0 flex-col items-start", className)} data-inline-field data-failed={saver.error ? "" : undefined}>
      {children}
      {/* on the label's line, so nothing moves when it comes and goes */}
      {saver.slow && (
        <span role="status" className="absolute top-0.5 right-0 text-[var(--color-icon-secondary)]" data-inline-saving>
          <LoaderCircle aria-hidden size={16} className="animate-spin motion-reduce:animate-none" />
          <span className="sr-only">{t.saving}</span>
        </span>
      )}
      {saver.error && (
        <button
          type="button"
          disabled={saver.offline}
          aria-label={`${t.retry}${lang === "fr" ? " " : ""}: ${label}`}
          onClick={() => {
            // this button goes away with the error: hand the focus to the field, not to the page
            box.current?.querySelector<HTMLElement>("[data-inline-control]")?.focus();
            saver.retry();
          }}
          className="inline-flex min-h-11 cursor-pointer items-center text-sm font-medium text-[var(--color-text-primary)] underline underline-offset-4 outline-none focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] disabled:cursor-not-allowed disabled:opacity-50 md:min-h-9"
          data-inline-retry
        >
          {t.retry}
        </button>
      )}
    </div>
  );
}

type Common<T> = {
  label: string;
  value: T;
  save: (next: T) => Promise<SaveReply>;
  className?: string;
  lang?: KitLang;
};

/** a choice that saves itself (spec D7): status, owner. See `useInlineSave` for what it does and when not to use it */
export function InlineSelect<V extends string>({ label, value, save, options, className, lang: forcedLang }: Common<V> & { options: (SelectOption & { value: V })[] }) {
  const lang = useKitLang(forcedLang);
  const saver = useInlineSave<V>({ value, save, label, lang, format: (v) => options.find((o) => o.value === v)?.label ?? v });
  return (
    <Frame saver={saver} label={label} lang={lang} className={className}>
      <SelectField
        label={label}
        options={options}
        value={saver.value}
        onValueChange={(v) => v !== null && saver.set(v as V)}
        error={saver.error ?? undefined}
        disabled={saver.offline}
        lang={lang}
        triggerProps={{ "data-inline-control": "" }}
        // the kit's select stops at 256 px; here it fills the rail like every other field
        className="w-full min-w-0 [&_button]:max-w-none"
      />
    </Frame>
  );
}

/**
 * A line of text or a date that saves itself when the person presses Enter or leaves it, never on
 * each key. Escape drops what was typed. Empty shows "Ajouter…".
 */
export function InlineInput({ label, value, save, type = "text", format, maxLength, placeholder, className, lang: forcedLang }: Common<string> & {
  type?: "text" | "date";
  /** the value in words for the toast: a date as "18 déc." */
  format?: (value: string) => string;
  maxLength?: number;
  placeholder?: string;
}) {
  const lang = useKitLang(forcedLang);
  const saver = useInlineSave<string>({ value, save, label, lang, format });
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    setDraft(null);
    saver.set(draft);
  };
  return (
    <Frame saver={saver} label={label} lang={lang} className={className}>
      <FormField label={label} error={saver.error ?? undefined} className="w-full min-w-0">
        <Input
          type={type}
          value={draft ?? saver.value}
          onValueChange={setDraft}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            } else if (e.key === "Escape" && draft !== null) {
              // the first Escape is for the text; the next one may close the pane around it
              e.stopPropagation();
              setDraft(null);
            }
          }}
          // while something is typed the field only goes read-only: disabling it would drop the
          // focus, and the text with it
          disabled={saver.offline && draft === null}
          readOnly={saver.offline}
          maxLength={maxLength}
          placeholder={placeholder ?? kitText(lang).add}
          className={cn(fieldLook, "min-w-0 text-[var(--color-text-primary)] disabled:cursor-not-allowed disabled:opacity-50 data-[invalid]:border-[var(--color-border-error)]")}
          data-inline-control=""
        />
      </FormField>
    </Frame>
  );
}
