"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { UI_COOKIE, parseUi, uiCookie, withLayout } from "@/lib/admin/ui-cookie";
import { writeView, type ViewQuery, type ViewSpec } from "@/lib/admin/views/query";

/**
 * Changes what a list shows by changing its address (ADR 0007): the server reads the new query
 * and sends the rows, so a copied link always opens the same view. `replace`, not `push`: a
 * filter click is not a page the Back button should step through.
 * A layout change is also kept in the `adm-ui` cookie, used when the address has no `view`.
 */
export function useViewNav(spec: ViewSpec, query: ViewQuery, path: string, page: string) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function go(next: Partial<ViewQuery>) {
    const qs = writeView(spec, { ...query, ...next });
    if (next.view && next.view !== query.view) {
      const raw = document.cookie.split("; ").find((c) => c.startsWith(`${UI_COOKIE}=`))?.slice(UI_COOKIE.length + 1);
      document.cookie = uiCookie(withLayout(parseUi(raw), page, next.view));
    }
    startTransition(() => router.replace(qs ? `${path}?${qs}` : path, { scroll: false }));
  }

  return { go, pending };
}
