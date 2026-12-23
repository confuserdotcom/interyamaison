import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { adminT } from "@/lib/admin/lang-server";

/**
 * An order, a quote or a client that does not exist: the menu stays, and the way out is a button.
 * Without this file Next showed "This page could not be found." alone on a black screen, with no way
 * back on an installed phone app.
 */
export default async function AdminNotFound() {
  const t = await adminT();
  return (
    <div data-not-found>
      <EmptyState
        headingLevel={1}
        title={t("Cette page n'existe pas.")}
        description={t("Le numéro est peut-être mal écrit, ou l'élément a été supprimé.")}
        actions={
          <>
            <Button label={t("Rechercher")} variant="primary" href="/admin/search" />
            <Button label={t("Aujourd'hui")} variant="secondary" href="/admin" />
          </>
        }
      />
    </div>
  );
}
