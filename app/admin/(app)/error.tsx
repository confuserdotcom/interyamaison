"use client";
import { useT } from "@/app/admin/Providers";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { useEffect } from "react";
import { report } from "@/lib/observability/report";

/**
 * An admin screen that breaks: the menu around it stays, the error goes to Sentry, and the
 * person can retry or go back to the dashboard (CON-105). The admin is in French only.
 */
export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useT();
  useEffect(() => report(error), [error]);
  return (
    <div data-error-page role="alert">
      <EmptyState
        headingLevel={1}
        title={t("Cet écran n’a pas pu s’afficher.")}
        description={t("L’erreur est enregistrée. Réessayez ; si elle revient, notez ce que vous faisiez et signalez-le.")}
        actions={
          <>
            <Button label={t("Réessayer")} variant="primary" onClick={() => retry()} />
            <Button label={t("Aujourd'hui")} variant="secondary" href="/admin" />
          </>
        }
      />
    </div>
  );
}
