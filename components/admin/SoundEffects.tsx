"use client";

import { useEffect } from "react";
import { toast } from "@/components/admin/ui/toast";
import { type SoundName, play, unlockSound } from "@/lib/admin/sound";

/** what a toast sounds like: a refusal warns, a result that is still coming says nothing yet */
export function toastSound(type: string): SoundName | null {
  if (type === "error" || type === "warning") return "caution";
  if (type === "loading") return null;
  return "success";
}

/**
 * Mounted once by AdminProviders. Unlocks sound on the first click or key press, then gives
 * the kit its sounds from one place, so no page has to think of them:
 * - every new toast (or a toast that changes its message): success, or caution for a refusal;
 * - a switch turned on or off;
 * - a press on a control that is switched off (aria-disabled), which otherwise does nothing;
 * - a phone alert that arrives while the admin is open: the service worker (public/admin-sw.js)
 *   tells the open tabs, and only alerts that arrive after the page opened are heard (CON-350).
 * Sheets play their own (Sheet.tsx); the big moments call `play("celebration")` where they happen.
 */
export function SoundEffects() {
  useEffect(() => {
    const unlock = () => unlockSound();
    window.addEventListener("pointerdown", unlock, { capture: true, once: true });
    window.addEventListener("keydown", unlock, { capture: true, once: true });

    // the toasts already showing when the page opens (none, usually) are not news
    const heard = new Set(toast.toasts().map((x) => `${x.id}:${x.version}`));
    const stop = toast.subscribe(() => {
      for (const x of toast.toasts()) {
        const key = `${x.id}:${x.version}`;
        if (heard.has(key)) continue;
        heard.add(key);
        const s = toastSound(x.type);
        if (s) play(s);
      }
    });

    const onClick = (e: MouseEvent) => {
      const el = e.target instanceof Element ? e.target.closest<HTMLElement>('[role="switch"], [aria-disabled="true"]') : null;
      if (!el) return;
      if (el.getAttribute("aria-disabled") === "true") { play("disabled"); return; }
      // read the switch once React has flipped it
      requestAnimationFrame(() => {
        const on = el.getAttribute("aria-checked") ?? String((el as HTMLInputElement).checked);
        play(on === "true" ? "toggle-on" : "toggle-off");
      });
    };
    document.addEventListener("click", onClick, true);

    const sw = typeof navigator !== "undefined" ? navigator.serviceWorker : undefined;
    const onMessage = (e: MessageEvent) => {
      if ((e.data as { type?: string } | null)?.type === "admin-notification") play("notification");
    };
    sw?.addEventListener("message", onMessage);

    return () => {
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("keydown", unlock, true);
      document.removeEventListener("click", onClick, true);
      sw?.removeEventListener("message", onMessage);
      stop();
    };
  }, []);
  return null;
}
