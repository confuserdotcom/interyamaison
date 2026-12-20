"use client";
import { useKitLang } from "@/lib/admin/lang-context";
import type { ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@ui-sdk/react/alert-dialog";
import { cn } from "@/lib/admin/cn";
import { type KitLang, kitText } from "./strings";

const btn =
  "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[var(--radius-element)] border px-4 text-sm font-medium outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)] disabled:cursor-not-allowed disabled:opacity-50 md:min-h-9";

/**
 * A question that must be answered before an action runs (ADR 0005): "Block this client?",
 * "Publish these prices?". Focus starts on Cancel, Tab stays inside, Esc cancels, and a tap
 * outside does nothing. The dialog closes itself on either answer; `onConfirm` may return a
 * promise, which keeps the dialog open (and both buttons disabled) until it settles.
 *
 * Use `tone="danger"` when the action is hard to undo. Say what will happen in `description`.
 * The confirm button carries `data-agent-confirm`, so the agent bridge never presses it.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel,
  tone = "default",
  onConfirm,
  lang: forcedLang,
  confirmProps,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "default" | "danger";
  onConfirm: () => void | Promise<void>;
  lang?: KitLang;
  /** extra data-* hooks on the confirm button, so e2e selectors keep working */
  confirmProps?: Record<`data-${string}`, string | boolean | undefined>;
  /** more content between the description and the buttons (a before/after list, say) */
  children?: ReactNode;
}) {
  const lang = useKitLang(forcedLang);
  const t = kitText(lang);
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogBackdrop className="fixed inset-0 z-40 bg-black/40 transition-opacity duration-150 starting:opacity-0 motion-reduce:transition-none" />
      <AlertDialogContent
        className={cn(
          "fixed z-50 flex flex-col gap-4 border border-[var(--color-border)] bg-[var(--color-background-popover)] p-5 text-[var(--color-text-primary)] shadow-[var(--shadow-med)] outline-none",
          // phone: a sheet from the bottom, near the thumb; desk: a centred card
          "inset-x-0 bottom-0 rounded-t-[var(--radius-container)] pb-[max(1.25rem,env(safe-area-inset-bottom))]",
          "sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[min(28rem,calc(100vw-2rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[var(--radius-container)] sm:pb-5",
          // it rises 12 px into place. On a desk the start keeps the -50% that centres it: a plain
          // translate-y-3 replaced it, and the card slid half its height (CON-186)
          "transition-[opacity,translate,scale] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] starting:translate-y-3 sm:starting:-translate-y-[calc(50%-0.75rem)] sm:starting:scale-[0.97] starting:opacity-0 motion-reduce:transition-opacity motion-reduce:starting:translate-y-0 sm:motion-reduce:starting:-translate-y-1/2 motion-reduce:starting:scale-100",
        )}
      >
        <div className="flex flex-col gap-1.5">
          <AlertDialogTitle className="text-base font-semibold">{title}</AlertDialogTitle>
          {description && <AlertDialogDescription className="text-sm text-[var(--color-text-secondary)]">{description}</AlertDialogDescription>}
        </div>
        {children}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <AlertDialogClose className={cn(btn, "border-[var(--color-border)] bg-transparent text-[var(--color-text-primary)] hover:bg-[var(--color-overlay-hover)]")}>
            {cancelLabel ?? t.cancel}
          </AlertDialogClose>
          <AlertDialogClose
            value="confirm"
            action={() => onConfirm()}
            data-agent-confirm=""
            className={cn(
              btn,
              // danger is an outline in the error colour: it reads in both themes without a solid red
              tone === "danger"
                ? "border-[var(--color-border-error)] bg-transparent text-[var(--color-text-error)] hover:bg-[var(--color-overlay-hover)]"
                : "border-transparent bg-[var(--color-accent)] text-[var(--color-on-accent)] hover:opacity-90",
            )}
            {...confirmProps}
          >
            {confirmLabel ?? t.confirm}
          </AlertDialogClose>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
