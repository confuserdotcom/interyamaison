"use client";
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

  const answer = ok === null ? "Le client n'a pas encore répondu."
    : `${ok ? "Le client a dit oui" : "Le client a dit non"}${by === "client" ? " sur son lien de suivi" : by === "team" ? " (noté par l'équipe)" : ""}${at ? `, le ${at}` : ""}.`;

  return (
    <section className="card stack" aria-labelledby="h-gallery" data-gallery={ok === null ? "unasked" : ok ? "yes" : "no"}>
      <div className="card-head">
        <h2 id="h-gallery">Nos réalisations</h2>
        <span className="meta">{live ? `${live} sur le site` : ""}</span>
      </div>
      <p className="meta">Les photos de cette commande peuvent aller sur la page « Nos réalisations », sans nom ni ville, seulement si le client est d&apos;accord. Il peut répondre sur son lien de suivi.</p>
      <p data-gallery-answer>{answer}</p>
      <div className="row-wrap">
        {ok !== true && (
          <button type="button" className="btn btn-quiet btn-small" disabled={busy} data-gallery-ok="yes"
            onClick={() => act(() => setGalleryOk(orderId, true, number))}>Le client a dit oui</button>
        )}
        {ok !== false && (
          <button type="button" className="btn btn-quiet btn-small" disabled={busy} data-gallery-ok="no"
            onClick={() => act(() => setGalleryOk(orderId, false, number))}>
            {live ? "Le client a dit non : tout retirer" : "Le client a dit non"}
          </button>
        )}
      </div>
      {error && <Alert kind="bad">{error}</Alert>}
      {ok === true && (photos.length === 0 ? (
        <p className="meta">Aucune photo pour l&apos;instant : ajoutez-en une dans « Photos ».</p>
      ) : (
        <ul className="photo-grid" aria-label="Photos de la commande">
          {photos.map((p) => (
            <li key={p.id} data-gallery-photo={p.published ? "live" : "off"}>
              {p.url ? (
                // eslint-disable-next-line @next/next/no-img-element -- a short-lived private link, not a site image
                <span className="photo-frame"><img src={p.url} alt={p.label} width={300} height={300} loading="lazy" /></span>
              ) : <span className="photo-frame photo-missing">Photo introuvable</span>}
              {p.published ? (
                <>
                  <span className="meta"><Globe aria-hidden="true" strokeWidth={1.75} className="icon-inline" /> Sur le site{p.fr ? ` : « ${p.fr} »` : ""}</span>
                  <button type="button" className="btn btn-quiet btn-small" disabled={busy} data-gallery-unpublish
                    onClick={() => act(() => unpublishPhoto(p.id, number))}>Retirer du site</button>
                </>
              ) : open === p.id ? (
                <form className="stack-s" data-gallery-form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    act(() => publishPhoto(p.id, String(f.get("fr") ?? ""), String(f.get("en") ?? ""), number), () => setOpen(null));
                  }}>
                  <label className="field">
                    <span>Légende <small>(facultatif)</small></span>
                    <input name="fr" maxLength={140} placeholder="Miroir arche, laiton" data-gallery-fr />
                  </label>
                  <label className="field">
                    <span>En anglais <small>(facultatif)</small></span>
                    <input name="en" maxLength={140} placeholder="Arched mirror, brass" lang="en" data-gallery-en />
                  </label>
                  <button className="btn btn-small" disabled={busy} data-gallery-publish>{busy ? "Envoi…" : "Mettre sur le site"}</button>
                  <button type="button" className="btn btn-quiet btn-small" onClick={() => setOpen(null)}><X aria-hidden="true" strokeWidth={1.75} />Annuler</button>
                </form>
              ) : (
                <button type="button" className="btn btn-quiet btn-small" disabled={busy || !p.url} data-gallery-pick
                  onClick={() => { setError(undefined); setOpen(p.id); }}>Mettre sur le site</button>
              )}
            </li>
          ))}
        </ul>
      ))}
    </section>
  );
}
