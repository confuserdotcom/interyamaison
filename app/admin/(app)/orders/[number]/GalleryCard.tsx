"use client";
import { useT } from "@/app/admin/Providers";
import { Globe, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Alert } from "../../../Alert";
import { publishPhoto, setGalleryOk, unpublishPhoto } from "../galleryActions";

export type GalleryPhoto = { id: string; url: string | null; label: string; published: boolean; fr: string | null; en: string | null };

/**
 * "Our work" on the site: what the client said, then the photos of this delivered order the
 * team puts there. Without a yes, nothing can be published; a no takes everything down.
 */
export function GalleryCard({ orderId, number, ok, by, at, photos }: {
  orderId: string; number: string; ok: boolean | null; by: "client" | "team" | null; at: string | null; photos: GalleryPhoto[];
}) {
  const t = useT();
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, setError] = useState<string>();
  const [open, setOpen] = useState<string | null>(null);
  const live = photos.filter((p) => p.published).length;

  const act = (f: () => Promise<{ error?: string }>, done?: () => void) => start(async () => {
    setError(undefined);
    const r = await f();
    if (r.error) return setError(r.error);
    done?.();
    router.refresh();
  });

  const answer = ok === null ? t("Le client n'a pas encore répondu.")
    : `${ok ? t("Le client a dit oui") : t("Le client a dit non")}${by === "client" ? t(" sur son lien de suivi") : by === "team" ? t(" (noté par l'équipe)") : ""}${at ? t(", le {date}", { date: at }) : ""}.`;

  return (
    <section className="card stack" aria-labelledby="h-gallery" data-gallery={ok === null ? "unasked" : ok ? "yes" : "no"}>
      <div className="card-head">
        <h2 id="h-gallery">{t("Nos réalisations")}</h2>
        <span className="meta">{live ? t("{n} sur le site", { n: live }) : ""}</span>
      </div>
      <p className="meta">{t("Les photos de cette commande peuvent aller sur la page « Nos réalisations », sans nom ni ville, seulement si le client est d'accord. Il peut répondre sur son lien de suivi.")}</p>
      <p data-gallery-answer>{answer}</p>
      <div className="row-wrap">
        {ok !== true && (
          <button type="button" className="btn btn-quiet btn-small" disabled={busy} data-gallery-ok="yes"
            onClick={() => act(() => setGalleryOk(orderId, true, number))}>{t("Le client a dit oui")}</button>
        )}
        {ok !== false && (
          <button type="button" className="btn btn-quiet btn-small" disabled={busy} data-gallery-ok="no"
            onClick={() => act(() => setGalleryOk(orderId, false, number))}>
            {live ? t("Le client a dit non : tout retirer") : t("Le client a dit non")}
          </button>
        )}
      </div>
      {error && <Alert kind="bad">{error}</Alert>}
      {ok === true && (photos.length === 0 ? (
        <p className="meta">{t("Aucune photo pour l'instant : ajoutez-en une dans « Photos ».")}</p>
      ) : (
        <ul className="photo-grid" aria-label={t("Photos de la commande")}>
          {photos.map((p) => (
            <li key={p.id} data-gallery-photo={p.published ? "live" : "off"}>
              {p.url ? (
                // eslint-disable-next-line @next/next/no-img-element -- a short-lived private link, not a site image
                <span className="photo-frame"><img src={p.url} alt={p.label} width={300} height={300} loading="lazy" /></span>
              ) : <span className="photo-frame photo-missing">{t("Photo introuvable")}</span>}
              {p.published ? (
                <>
                  <span className="meta"><Globe aria-hidden="true" strokeWidth={1.75} className="icon-inline" /> {t("Sur le site")}{p.fr ? ` : « ${p.fr} »` : ""}</span>

                  <button type="button" className="btn btn-quiet btn-small" disabled={busy} data-gallery-unpublish
                    onClick={() => act(() => unpublishPhoto(p.id, number))}>{t("Retirer du site")}</button>
                </>
              ) : open === p.id ? (
                <form className="stack-s" data-gallery-form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    act(() => publishPhoto(p.id, String(f.get("fr") ?? ""), String(f.get("en") ?? ""), number), () => setOpen(null));
                  }}>
                  <label className="field">
                    <span>{t("Légende")} <small>{t("(facultatif)")}</small></span>
                    <input name="fr" maxLength={140} placeholder={t("Miroir arche, laiton")} data-gallery-fr />
                  </label>
                  <label className="field">
                    <span>{t("En anglais")} <small>{t("(facultatif)")}</small></span>
                    <input name="en" maxLength={140} placeholder={t("Arched mirror, brass")} lang="en" data-gallery-en />
                  </label>
                  <button className="btn btn-small" disabled={busy} data-gallery-publish>{busy ? t("Envoi…") : t("Mettre sur le site")}</button>
                  <button type="button" className="btn btn-quiet btn-small" onClick={() => setOpen(null)}><X aria-hidden="true" strokeWidth={1.75} />{t("Annuler")}</button>
                </form>
              ) : (
                <button type="button" className="btn btn-quiet btn-small" disabled={busy || !p.url} data-gallery-pick
                  onClick={() => { setError(undefined); setOpen(p.id); }}>{t("Mettre sur le site")}</button>
              )}
            </li>
          ))}
        </ul>
      ))}
    </section>
  );
}
