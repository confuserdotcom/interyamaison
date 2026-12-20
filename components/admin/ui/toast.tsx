"use client";
import { useKitLang } from "@/lib/admin/lang-context";
import { Toast, ToastAction, ToastClose, ToastDescription, ToastRegion, ToastTitle, toast as sdkToast } from "@ui-sdk/react/toast";
import { X } from "lucide-react";
import { type KitLang, kitText } from "./strings";

/**
 * Say what happened, in a few words, after the action that caused it (ADR 0005). Call it from
 * any client code: `toast("Client bloqué", { action: { label: "Annuler", onAction: undo } })`.
 * It is announced to screen readers without taking focus, and goes away on its own. Put an
 * Undo action on it whenever the change can be undone. A refusal is not a toast: show it as an
 * error next to the field that caused it, where it stays. When an action failed and the toast is
 * the only place that says so, use `toast.error(...)`: it gets a red edge and the warning sound,
 * where a plain toast plays the success one (SoundEffects, CON-348).
 *
 * `<Toaster />` must be mounted once (AdminProviders does it).
 */
export const toast = sdkToast;

export function Toaster({ lang: forcedLang }: { lang?: KitLang }) {
  const lang = useKitLang(forcedLang);
  const t = kitText(lang);
  return (
    <ToastRegion
      className="adm-toasts fixed inset-x-0 bottom-0 z-[60] flex flex-col items-center gap-2 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pointer-events-none sm:inset-x-auto sm:right-4 sm:bottom-4 sm:items-end sm:p-0"
    >
      {() => (
        <Toast
          className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-[var(--radius-container)] border border-[var(--color-border)] bg-[var(--color-background-popover)] p-3 pl-4 text-sm text-[var(--color-text-primary)] shadow-[var(--shadow-med)] transition-[opacity,translate,scale] duration-[260ms] ease-[cubic-bezier(0.23,1,0.32,1)] starting:translate-y-3 starting:scale-[0.97] starting:opacity-0 data-[type=error]:border-l-4 data-[type=error]:border-l-[var(--color-error)] data-[type=warning]:border-l-4 data-[type=warning]:border-l-[var(--color-icon-warning)] motion-reduce:transition-opacity motion-reduce:starting:translate-y-0 motion-reduce:starting:scale-100"
        >
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <ToastTitle className="font-medium" />
            <ToastDescription className="text-[var(--color-text-secondary)]" />
          </div>
          <ToastAction className="inline-flex min-h-11 cursor-pointer items-center rounded-[var(--radius-element)] px-3 font-medium text-[var(--color-accent)] outline-none hover:bg-[var(--color-overlay-hover)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-[var(--color-accent)] md:min-h-9" />
          <ToastClose
            aria-label={t.close}
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-[var(--radius-element)] text-[var(--color-icon-secondary)] outline-none hover:bg-[var(--color-overlay-hover)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-[var(--color-accent)] md:min-h-9 md:min-w-9"
          >
            <X aria-hidden size={16} />
          </ToastClose>
        </Toast>
      )}
    </ToastRegion>
  );
}
