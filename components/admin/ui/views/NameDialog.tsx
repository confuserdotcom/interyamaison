"use client";
import { useKitLang } from "@/lib/admin/lang-context";

import { useState, type FormEvent, type ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@ui-sdk/react/alert-dialog";
import { TextInput } from "@astryxdesign/core/TextInput";
import { cn } from "@/lib/admin/cn";
import { NAME_MAX, ViewName } from "@/lib/admin/views/saved";
import { kitText } from "../strings";
import { viewText, type ViewLang } from "./strings";

const btn =
  "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[var(--radius-element)] border px-4 text-sm font-medium outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)] disabled:cursor-not-allowed disabled:opacity-50 md:min-h-9";

/**
 * Asks for a view's name (save, rename). Same frame as ConfirmDialog (a sheet on a phone, a card
 * on a desk), but it stays open when the server says no, with the reason under the field, and
 * Enter saves. The name is tidied and checked here with the server's own rule (`ViewName`).
 */
export function NameDialog({
  open,
  onOpenChange,
  title,
  description,
  initial = "",
  submitLabel,
  onSubmit,
  lang: forcedLang,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  initial?: string;
  submitLabel: string;
  /** resolves to an error to show, or nothing when it worked (the dialog then closes) */
  onSubmit: (name: string) => Promise<string | void>;
  lang?: ViewLang;
}) {
  const lang = useKitLang(forcedLang);
  const t = viewText(lang);
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // a new opening starts from the current name, not what was typed last time
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) {
      setName(initial);
      setError(null);
    }
  }
  const valid = ViewName.safeParse(name).success;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    const problem = await onSubmit(ViewName.parse(name)).finally(() => setBusy(false));
    if (problem) setError(problem);
    else onOpenChange(false);
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogBackdrop className="fixed inset-0 z-40 bg-black/40 transition-opacity duration-150 starting:opacity-0 motion-reduce:transition-none" />
      <AlertDialogContent
        className={cn(
          "fixed z-50 border border-[var(--color-border)] bg-[var(--color-background-popover)] p-5 text-[var(--color-text-primary)] shadow-[var(--shadow-med)] outline-none",
          "inset-x-0 bottom-0 rounded-t-[var(--radius-container)] pb-[max(1.25rem,env(safe-area-inset-bottom))]",
          "sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[min(28rem,calc(100vw-2rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[var(--radius-container)] sm:pb-5",
          // rises 12 px into place; on a desk the start keeps the -50% that centres it (see ConfirmDialog)
          "transition-[opacity,translate] duration-150 starting:translate-y-3 sm:starting:-translate-y-[calc(50%-0.75rem)] starting:opacity-0 motion-reduce:transition-none",
        )}
        data-view-name-dialog
      >
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-1.5">
            <AlertDialogTitle className="text-base font-semibold">{title}</AlertDialogTitle>
            {description && <AlertDialogDescription className="text-sm text-[var(--color-text-secondary)]">{description}</AlertDialogDescription>}
          </div>
          <TextInput
            label={t.name}
            value={name}
            onChange={(v: string) => {
              setName(v.slice(0, NAME_MAX + 20));
              setError(null);
            }}
            placeholder={t.namePlaceholder}
            hasAutoFocus
            htmlName="name"
            enterKeyHint="done"
            status={error ? { type: "error", message: error } : undefined}
            statusVariant="detached"
            width="100%"
          />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <AlertDialogClose className={cn(btn, "border-[var(--color-border)] bg-transparent text-[var(--color-text-primary)] hover:bg-[var(--color-overlay-hover)]")}>
              {kitText(lang).cancel}
            </AlertDialogClose>
            <button
              type="submit"
              disabled={!valid || busy}
              className={cn(btn, "border-transparent bg-[var(--color-accent)] text-[var(--color-on-accent)] hover:opacity-90")}
              data-view-name-submit
            >
              {submitLabel}
            </button>
          </div>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
