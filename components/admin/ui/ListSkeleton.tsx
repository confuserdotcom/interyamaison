"use client";
import { useKitLang } from "@/lib/admin/lang-context";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { kitText, type AdminLang } from "@/lib/admin/ui/strings";

/**
 * What a list looks like while it loads: rows of the right height, not a spinner, so the
 * page does not jump when data arrives (principle 8). For a route's `loading.tsx`.
 */
export function ListSkeleton({ rows = 6, lang: forcedLang }: { rows?: number; lang?: AdminLang }) {
  const lang = useKitLang(forcedLang);
  return (
    <div role="status" aria-label={kitText(lang).loading} className="flex flex-col gap-3">
      <Skeleton height={36} width="min(320px, 100%)" />
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton height={40} width={40} radius="rounded" index={i} />
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton height={14} width="60%" index={i} />
            <Skeleton height={12} width="35%" index={i} />
          </div>
        </div>
      ))}
    </div>
  );
}
