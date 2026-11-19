"use client";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { acceptOnLink, payOnLink, type TrackState } from "./actions";

const start: TrackState = { seq: 0 };

/** two taps: "accept", then a plain confirmation with the amount */
export function AcceptQuote({ token, quote, lang, labels }: {
  token: string; quote: string; lang: string;
  labels: { accept: string; confirm: string; cancel: string; note: string };
}) {
  const [open, setOpen] = useState(false);
  const [state, act, busy] = useActionState(acceptOnLink, start);
  if (!open) {
    return <button type="button" className="btn btn-big" data-track-accept onClick={() => setOpen(true)}>{labels.accept}</button>;
  }
  return (
    <form action={act} className="track-confirm" data-track-confirm>
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="quote" value={quote} />
      <input type="hidden" name="lang" value={lang} />
      <p>{labels.note}</p>
      <button className="btn btn-big" disabled={busy} data-track-confirm-go>{labels.confirm}</button>
      <button type="button" className="btn btn-line" disabled={busy} onClick={() => setOpen(false)}>{labels.cancel}</button>
      {state.error && <p className="track-status track-status-bad" role="alert">{state.error}</p>}
    </form>
  );
}

export function PayButton({ token, lang, label }: { token: string; lang: string; label: string }) {
  const [state, act, busy] = useActionState(payOnLink, start);
  return (
    <form action={act} data-track-pay>
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="lang" value={lang} />
      <button className="btn btn-big" disabled={busy}>{label}</button>
      {state.error && <p className="track-status track-status-bad" role="alert">{state.error}</p>}
    </form>
  );
}

/** the page reads the thread again every minute while open, and when the client comes back to it */
export function Refresh({ every = 60_000 }: { every?: number }) {
  const router = useRouter();
  useEffect(() => {
    const tick = () => { if (document.visibilityState === "visible") router.refresh(); };
    const id = window.setInterval(tick, every);
    document.addEventListener("visibilitychange", tick);
    return () => { window.clearInterval(id); document.removeEventListener("visibilitychange", tick); };
  }, [router, every]);
  return null;
}
