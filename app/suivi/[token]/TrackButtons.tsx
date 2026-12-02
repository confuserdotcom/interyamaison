"use client";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { acceptOnLink, galleryOnLink, payOnLink, reviewOnLink, type TrackState } from "./actions";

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

/** stars as five radio buttons (keyboard and screen readers get them for free), a few words, consent to publish */
export function ReviewForm({ token, lang, words, starNames, initial }: {
  token: string; lang: string;
  words: { stars: string; text: string; publish: string; send: string; update: string };
  /** what a screen reader says for each star, 1 to 5 (plain text: a function can't cross to the browser) */
  starNames: string[];
  initial?: { stars: number; text: string | null; publish: boolean } | null;
}) {
  const [state, act, busy] = useActionState(reviewOnLink, start);
  const [stars, setStars] = useState(initial?.stars ?? 0);
  return (
    <form action={act} className="track-review" data-track-review-form>
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="lang" value={lang} />
      <fieldset className="track-stars">
        <legend>{words.stars}</legend>
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className={n <= stars ? "on" : undefined}>
            <input type="radio" name="stars" value={n} checked={stars === n} onChange={() => setStars(n)} required data-track-star={n} />
            <span aria-hidden="true">★</span>
            <span className="sr-only">{starNames[n - 1]}</span>
          </label>
        ))}
      </fieldset>
      <label className="track-field">
        <span>{words.text}</span>
        <textarea name="text" rows={4} maxLength={1500} defaultValue={initial?.text ?? ""} data-track-review-text />
      </label>
      <label className="track-check">
        <input type="checkbox" name="publish" defaultChecked={initial?.publish ?? false} data-track-review-publish />
        <span>{words.publish}</span>
      </label>
      <button className="btn btn-big" disabled={busy || !stars} data-track-review-send>{initial ? words.update : words.send}</button>
      {state.error && <p className="track-status track-status-bad" role="alert">{state.error}</p>}
    </form>
  );
}

/** yes or no to photos of the piece on the site; the current answer is pressed */
export function GalleryAnswer({ token, lang, ok, words }: { token: string; lang: string; ok: boolean | null; words: { yes: string; no: string } }) {
  const [state, act, busy] = useActionState(galleryOnLink, start);
  return (
    <form action={act} className="track-actions track-answer" data-track-gallery-form>
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="lang" value={lang} />
      <button className={ok === true ? "btn btn-big" : "btn btn-line"} name="ok" value="yes" aria-pressed={ok === true} disabled={busy} data-track-gallery="yes">{words.yes}</button>
      <button className={ok === false ? "btn btn-big" : "btn btn-line"} name="ok" value="no" aria-pressed={ok === false} disabled={busy} data-track-gallery="no">{words.no}</button>
      {state.error && <p className="track-status track-status-bad" role="alert">{state.error}</p>}
    </form>
  );
}
