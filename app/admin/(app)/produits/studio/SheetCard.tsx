"use client";
import { useRef, useState, useTransition } from "react";
import { approvePhoto, rejectPhoto } from "./sheet-actions";

type Props = { slug: string; url: string; shot: string; finish?: string; live: boolean };

/** one proposed picture: publish it on the product, or remove it */
export function SheetCard({ slug, url, shot, finish, live }: Props) {
  const img = useRef<HTMLImageElement>(null);
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>({});
  const [busy, start] = useTransition();
  const send = (act: typeof approvePhoto) => start(async () => {
    const f = new FormData();
    f.set("slug", slug); f.set("url", url); f.set("shot", shot); if (finish) f.set("finish", finish);
    f.set("w", String(img.current?.naturalWidth || 0)); f.set("h", String(img.current?.naturalHeight || 0));
    setMsg(await act(f));
  });
  return (
    <figure className="sheet-card stack-s">
      {/* eslint-disable-next-line @next/next/no-img-element -- admin preview of a Storage file, any size */}
      <img ref={img} src={url} alt={`${shot}${finish ? ` ${finish}` : ""}`} loading="lazy" />
      <figcaption className="meta">{shot}{finish ? ` · ${finish}` : ""}{live ? " · en ligne" : ""}</figcaption>
      <div className="list-actions">
        <button type="button" className="btn btn-small" disabled={busy || live} onClick={() => send(approvePhoto)}>Publier</button>
        <button type="button" className="btn btn-quiet btn-small" disabled={busy} onClick={() => send(rejectPhoto)}>Retirer</button>
      </div>
      {(msg.ok || msg.error) && <p className={msg.error ? "help" : "meta"} role="status">{msg.error ?? msg.ok}</p>}
    </figure>
  );
}
