"use client";
import { useT } from "@/app/admin/Providers";
import { useRef, useState, useTransition } from "react";
import { approvePhoto, rejectPhoto } from "./sheet-actions";

/** label: what the picture shows, in words, and where it comes from ("Chêne, 80 × 120 cm · render") */
type Props = { slug: string; url: string; shot: string; label?: string; live: boolean };

/**
 * One proposed picture: publish it on the product, or remove it. The server reads what the picture
 * shows from its file name and the details beside it; the browser only sends which file, and its size.
 */
export function SheetCard({ slug, url, shot, label, live }: Props) {
  const t = useT();
  const img = useRef<HTMLImageElement>(null);
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>({});
  const [busy, start] = useTransition();
  const send = (act: typeof approvePhoto) => start(async () => {
    const f = new FormData();
    f.set("slug", slug); f.set("url", url);
    f.set("w", String(img.current?.naturalWidth || 0)); f.set("h", String(img.current?.naturalHeight || 0));
    setMsg(await act(f));
  });
  return (
    <figure className="sheet-card stack-s">
      {/* eslint-disable-next-line @next/next/no-img-element -- admin preview of a Storage file, any size */}
      <img ref={img} src={url} alt={`${shot}${label ? ` ${label}` : ""}`} loading="lazy" />
      <figcaption className="meta">{shot}{label ? ` · ${label}` : ""}{live ? t(" · en ligne") : ""}</figcaption>
      <div className="list-actions">
        <button type="button" className="btn btn-small" disabled={busy || live} onClick={() => send(approvePhoto)}>{t("Publier")}</button>
        <button type="button" className="btn btn-quiet btn-small" disabled={busy} onClick={() => send(rejectPhoto)}>{t("Retirer")}</button>
      </div>
      {(msg.ok || msg.error) && <p className={msg.error ? "help" : "meta"} role="status">{t(msg.error ?? msg.ok ?? "")}</p>}
    </figure>
  );
}
