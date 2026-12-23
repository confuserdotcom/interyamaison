"use client";
import { useT } from "@/app/admin/Providers";
import { BellOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { FormSection, Sheet, cardLook, metaLook } from "@/components/admin/ui";
import { Alert } from "../../Alert";
import { DeviceRow, TestButton } from "./DeviceRow";
import { PrefsForm } from "./PrefsForm";
import { PushDevice } from "./PushDevice";
import { type NotificationsData, loadNotifications } from "./actions";

/** Shared notifications body: used inside the top-bar panel and on `/admin/notifications`. */
export function NotificationsContent({ data, onChanged }: { data: NotificationsData; onChanged?: () => void }) {
  const t = useT();
  if (!data.enabled) {
    return (
      <div className={`${cardLook} flex-row items-start gap-3 text-sm text-[var(--color-text-secondary)]`} data-push-off>
        <BellOff aria-hidden="true" strokeWidth={1.75} className="mt-0.5 size-5 shrink-0 text-[var(--color-icon-secondary)]" />
        <span>{t("Les notifications ne sont pas encore activées pour l'atelier. Les e-mails continuent d'arriver comme avant.")}</span>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <PushDevice publicKey={data.publicKey} endpoints={data.endpoints} onChanged={onChanged} />
      {data.devices.length > 0 && (
        <FormSection title={t("Vos appareils")}>
          <ul className="m-0 flex list-none flex-col divide-y divide-[var(--color-border)] p-0">
            {data.devices.map((s) => (
              <DeviceRow key={s.id} id={s.id} label={s.label} since={s.created_at} onChanged={onChanged} />
            ))}
          </ul>
          <TestButton />
        </FormSection>
      )}
      <PrefsForm prefs={data.prefs} manager={data.manager} owner={data.owner} />
    </div>
  );
}

/** Top-bar panel for notifications: opens over any admin page without leaving it. */
export function NotificationsSheet({ open, onOpenChange, title }: { open: boolean; onOpenChange: (open: boolean) => void; title: string }) {
  const t = useT();
  const router = useRouter();
  const [data, setData] = useState<NotificationsData | null>(null);
  const [error, setError] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const next = await loadNotifications();
      setError(false);
      setData(next);
    } catch {
      setError(true);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    let active = true;
    loadNotifications().then(
      (next) => { if (active) { setError(false); setData(next); } },
      () => { if (active) setError(true); },
    );
    return () => { active = false; };
  }, [open]);

  const handleChanged = useCallback(() => {
    void refresh();
    router.refresh();
  }, [refresh, router]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={title} purpose="info" width={540}>
      <div data-notif-panel className="flex flex-col gap-4">
        <p className={metaLook}>{t("Les alertes de l'atelier sur votre téléphone. Chacun choisit les siennes.")}</p>
        {error ? (
          <Alert kind="bad">{t("Impossible de charger les notifications. Réessayez.")}</Alert>
        ) : !data ? (
          <p role="status" className={metaLook}>{t("Chargement…")}</p>
        ) : (
          <NotificationsContent data={data} onChanged={handleChanged} />
        )}
      </div>
    </Sheet>
  );
}
