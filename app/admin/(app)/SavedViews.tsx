"use client";
import { useKitLang } from "@/lib/admin/lang-context";

import { Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SideNavItem } from "@astryxdesign/core/SideNav";
import { ActionMenu, ConfirmDialog, toast } from "@/components/admin/ui";
import { NameDialog } from "@/components/admin/ui/views/NameDialog";
import { viewText, type ViewLang } from "@/components/admin/ui/views";
import { deleteView, renameView, shareView } from "@/lib/admin/views/actions";
import { VIEW_PAGES, isViewPage } from "@/lib/admin/views/pages";
import { isSavedHere, savedHref } from "@/lib/admin/views/saved";

/** a saved view as the layout reads it (RLS already left out what this person may not see) */
export type SavedView = { id: string; page: string; name: string; query: unknown; shared: boolean; mine: boolean };

/** the saved views that sit under a sidebar entry, with the one on screen marked */
export function savedFor(href: string, views: readonly SavedView[], path: string, params: URLSearchParams) {
  return views.flatMap((v) => {
    if (!isViewPage(v.page)) return [];
    const p = VIEW_PAGES[v.page];
    if (p.href !== href) return [];
    return [{ ...v, href: savedHref(p.spec, p.href, v.query), here: path === p.href && isSavedHere(p.spec, params, v.query) }];
  });
}

/**
 * One saved view under its page in the sidebar (CON-90): "Clients › À relancer". The owner gets
 * a "…" menu to rename, share with the team or delete it; a colleague's shared view only opens.
 */
export function SavedViewItem({ view, lang: forcedLang }: { view: SavedView & { href: string; here: boolean }; lang?: ViewLang }) {
  const lang = useKitLang(forcedLang);
  const t = viewText(lang);
  const router = useRouter();
  const [renaming, setRenaming] = useState(false);
  const [removing, setRemoving] = useState(false);

  async function share() {
    const r = await shareView(view.id, !view.shared, lang);
    (r.ok ? toast : toast.error)(r.ok ? (view.shared ? t.privateNow(view.name) : t.sharedNow(view.name)) : r.error);
  }
  async function rename(name: string) {
    const r = await renameView(view.id, name, lang);
    return r.ok ? undefined : r.error;
  }
  async function remove() {
    const r = await deleteView(view.id, lang);
    (r.ok ? toast : toast.error)(r.ok ? t.removed(view.name) : r.error);
    // leave the deleted view's address for the page itself, which stays as it is
    if (r.ok && view.here) router.replace(VIEW_PAGES[view.page as keyof typeof VIEW_PAGES].href);
  }

  return (
    <>
      <SideNavItem
        label={view.name}
        href={view.href}
        isSelected={view.here}
        data-saved-view={view.id}
        endContent={
          view.shared ? (
            <span className="inline-flex text-[var(--color-icon-secondary)]" title={t.sharedMark} data-saved-shared>
              <Users aria-hidden="true" size={14} strokeWidth={1.75} />
              <span className="sr-only">, {t.sharedMark}</span>
            </span>
          ) : undefined
        }
        actions={
          view.mine ? (
            <ActionMenu
              label={t.viewActions(view.name)}
              lang={lang}
              items={[
                { id: "rename", label: t.rename, onClick: () => setRenaming(true) },
                { id: "share", label: view.shared ? t.unshare : t.share, onClick: () => void share() },
                { type: "divider" },
                { id: "delete", label: t.remove, variant: "destructive", onClick: () => setRemoving(true) },
              ]}
            />
          ) : undefined
        }
      />
      {view.mine && (
        <>
          <NameDialog open={renaming} onOpenChange={setRenaming} title={t.renameTitle} initial={view.name} submitLabel={t.save} onSubmit={rename} lang={lang} />
          <ConfirmDialog
            open={removing}
            onOpenChange={setRemoving}
            title={t.removeTitle(view.name)}
            description={t.removeHint}
            confirmLabel={t.remove}
            tone="danger"
            onConfirm={remove}
            lang={lang}
            confirmProps={{ "data-saved-delete": true }}
          />
        </>
      )}
    </>
  );
}
