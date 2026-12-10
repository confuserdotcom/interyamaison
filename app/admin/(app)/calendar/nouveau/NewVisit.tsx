"use client";
import { useRouter } from "next/navigation";
import { useCallback, useRef } from "react";
import { VisitForm } from "../../visits/VisitCard";

type Props = { clientId: string; requestId: string | null; city: string | null; team: { id: string; name: string }[]; tomorrow: string; back: string };

/**
 * The visit form on its own, for one client. Once it is saved (or closed) the agenda opens on the
 * week of the day that was typed, so the new visit is in view.
 */
export function NewVisit({ clientId, requestId, city, team, tomorrow, back }: Props) {
  const router = useRouter();
  const day = useRef<string | null>(null);
  const done = useCallback(() => {
    router.push(day.current ? `/admin/calendar?semaine=${day.current}` : back);
    router.refresh();
  }, [router, back]);
  return (
    <div
      onSubmitCapture={(e) => {
        const input = (e.target as HTMLFormElement).elements.namedItem("day");
        day.current = input instanceof HTMLInputElement && /^\d{4}-\d{2}-\d{2}$/.test(input.value) ? input.value : null;
      }}
    >
      <VisitForm key={requestId ?? "client"} requestId={requestId} clientId={clientId} team={team} address={null} city={city} tomorrow={tomorrow} onDone={done} />
    </div>
  );
}
