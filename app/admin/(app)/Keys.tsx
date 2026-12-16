"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Kbd } from "@astryxdesign/core/Kbd";
import { Sheet } from "@/components/admin/ui";
import { chord, KEYS_EVENT, typing } from "@/components/admin/ui/useListKeys";
import { CHORD_MS, goKeys, KEYS_TEXT, readKey, SHEET } from "@/lib/admin/keys";
import { placesFor } from "@/lib/admin/nav";
import type { Role } from "@/lib/auth/access";
import { useAdminLang } from "../Providers";

/**
 * The admin's global keys (CON-93, lib/admin/keys.ts): "g" then a letter goes to a page, "?"
 * opens the sheet listing every key. The list keys live in useListKeys; "/" and Cmd-K in
 * CommandK; "[" in Shell. None fires while typing in a field.
 */
export function Keys({ role }: { role: Role }) {
  const router = useRouter();
  const { lang } = useAdminLang();
  const t = KEYS_TEXT[lang];
  const [open, setOpen] = useState(false);
  const go = useMemo(() => goKeys(placesFor(role)), [role]);

  useEffect(() => {
    const show = () => setOpen(true);
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const live = Date.now() - chord.at < CHORD_MS;
      const a = readKey({ key: e.key, metaKey: e.metaKey, ctrlKey: e.ctrlKey, altKey: e.altKey, typing: typing(e.target) }, live);
      // any key after "g" ends the chord, whether it named a page or not; after this event, so
      // the list keys (another listener on the same event) still see it and stay put
      if (live && e.key !== "Shift") setTimeout(() => { chord.at = 0; });
      if (!a) return;
      if (a.kind === "chord") chord.at = Date.now();
      else if (a.kind === "help") { e.preventDefault(); setOpen(true); }
      else if (a.kind === "go") {
        const to = go.find((g) => g.letter === e.key.toLowerCase());
        if (!to) return;
        e.preventDefault();
        router.push(to.href);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener(KEYS_EVENT, show);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(KEYS_EVENT, show);
    };
  }, [go, router]);

  const groups = [
    ...SHEET.map((g) => ({ title: g[lang], lines: g.lines.map((l) => ({ keys: l.keys, text: l[lang] })) })),
    ...(go.length ? [{ title: t.go, lines: go.map((g) => ({ keys: ["g", g.letter], text: lang === "en" ? g.en : g.label })) }] : []),
  ];

  return (
    <Sheet open={open} onOpenChange={setOpen} title={t.title} width={560}>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 sm:grid-cols-2" data-keys-sheet>
        {groups.map((g) => (
          <section key={g.title} aria-label={g.title} className={g.title === t.go ? "sm:col-span-2" : undefined}>
            {/* the section's aria-label names the group; a plain line here, so the sheet's own h3 style stays out */}
            <p aria-hidden="true" className="mb-2 text-xs font-medium uppercase tracking-wide text-[var(--color-text-secondary)]">{g.title}</p>
            <dl className={g.title === t.go ? "grid gap-x-6 gap-y-2 sm:grid-cols-2" : "grid gap-y-2"}>
              {g.lines.map((l) => (
                <div key={l.keys.join(" ") + l.text} className="flex items-center justify-between gap-3 text-sm">
                  <dt className="min-w-0">{l.text}</dt>
                  <dd className="flex shrink-0 items-center gap-1">
                    {l.keys.map((k, i) => (
                      <span key={k} className="flex items-center gap-1">
                        {i > 0 && <span className="text-xs text-[var(--color-text-secondary)]">{t.then}</span>}
                        <Kbd keys={k} />
                      </span>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </Sheet>
  );
}
