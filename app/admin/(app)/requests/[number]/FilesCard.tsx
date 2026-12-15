import { adminT } from "@/lib/admin/lang-server";
import "server-only";
import { Download, ExternalLink, TriangleAlert } from "lucide-react";
import { supabaseService } from "@/lib/supabase/service";
import { type Checks, WARNING_FR, dxfPreview } from "@/lib/requests/cutfile";
import { BUCKET } from "@/lib/requests/files";

export type RequestFile = { id: string; path: string; name: string; kind: string; size: number; checks: unknown };

/** links last an hour: long enough to look, short enough not to travel */
const TTL = 3600;
const KIND = { image: "Photo", pdf: "PDF", svg: "SVG", dxf: "DXF" } as Record<string, string>;
const mb = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} Ko` : `${(n / 1024 / 1024).toFixed(1).replace(".", ",")} Mo`);
const mm = (x: number) => (x >= 1000 ? `${(x / 10).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} cm` : `${x.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} mm`);

/** the DXF drawn as our own SVG path (numbers only): the client's file itself is never put in the page */
async function preview(path: string) {
  const { data } = await supabaseService().storage.from(BUCKET).download(path);
  if (!data) return null;
  try { return dxfPreview(await data.text(), 20000); } catch { return null; }
}

/**
 * The files the client sent with the request, and what the server read in
 * them: size in real units, open contours, text to convert. Read-only: the
 * atelier prepares the machine program itself, nothing here runs a file.
 */
export async function FilesCard({ files }: { files: RequestFile[] }) {
  const t = await adminT();
  if (!files.length) return null;
  const store = supabaseService().storage.from(BUCKET);
  const [views, downloads, previews] = await Promise.all([
    store.createSignedUrls(files.filter((f) => f.kind !== "dxf").map((f) => f.path), TTL).then((r) => r.data ?? [], () => []),
    Promise.all(files.map((f) => store.createSignedUrl(f.path, TTL, { download: f.name }).then((r) => r.data?.signedUrl ?? null, () => null))),
    Promise.all(files.map((f) => (f.kind === "dxf" ? preview(f.path) : Promise.resolve(null)))),
  ]);
  const view = new Map(views.filter((v) => v.path && v.signedUrl).map((v) => [v.path!, v.signedUrl]));

  return (
    <section className="card stack" aria-labelledby="h-files" data-files={files.length}>
      <h2 id="h-files">{t("Fichiers joints")}</h2>
      <ul className="req-files">
        {files.map((f, i) => {
          const c = (f.checks ?? null) as Checks | null;
          const p = previews[i], src = view.get(f.path), dl = downloads[i];
          return (
            <li key={f.id} className="req-file" data-file-kind={f.kind}>
              <div className="req-file__pic">
                {p ? (
                  <svg viewBox={p.viewBox} role="img" aria-label={t("Aperçu du dessin {name}", { name: f.name })} preserveAspectRatio="xMidYMid meet" data-dxf-preview>
                    <path d={p.d} fill="none" stroke="currentColor" strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
                  </svg>
                ) : src && f.kind !== "pdf" ? (
                  // eslint-disable-next-line @next/next/no-img-element -- a signed link to a private file; an <img> never runs an SVG's scripts
                  <img src={src} alt={t("Aperçu de {name}", { name: f.name })} loading="lazy" />
                ) : (
                  <span className="req-file__kind">{KIND[f.kind] ?? f.kind}</span>
                )}
              </div>
              <div className="req-file__body">
                <p className="req-file__name"><strong>{f.name}</strong></p>
                <p className="meta">{KIND[f.kind] ?? f.kind}, {mb(f.size)}</p>
                {c && (c.w_mm != null || c.pages != null || c.shapes != null) && (
                  <dl className="facts">
                    {c.w_mm != null && c.h_mm != null && (
                      <div><dt>{t("Taille")}</dt><dd data-size-mm={`${c.w_mm}x${c.h_mm}`}>{mm(c.w_mm)} × {mm(c.h_mm)}{c.units && c.units !== "mm" ? ` ${t("(fichier en {units})", { units: c.units })}` : ""}</dd></div>
                    )}
                    {c.shapes != null && <div><dt>{t("Formes")}</dt><dd>{c.shapes}{c.open ? t.n(c.open, ", dont {n} ouverte", ", dont {n} ouvertes") : ""}
</dd></div>}
                    {c.pages != null && <div><dt>{t("Pages")}</dt><dd>{c.pages}</dd></div>}
                  </dl>
                )}
                {c && c.warnings.length > 0 && (
                  <ul className="req-file__warn" data-warnings={c.warnings.join(" ")}>
                    {c.warnings.map((w) => (
                      <li key={w}><TriangleAlert aria-hidden="true" strokeWidth={1.75} />{WARNING_FR[w] ?? w}</li>
                    ))}
                  </ul>
                )}
                <p className="row">
                  {dl && <a className="btn btn-quiet" href={dl} data-file-download><Download aria-hidden="true" strokeWidth={1.75} />{t("Télécharger")}</a>}
                  {f.kind === "pdf" && src && (
                    <a className="link" href={src} target="_blank" rel="noopener">{t("Ouvrir")}<ExternalLink aria-hidden="true" className="inline-icon" /></a>
                  )}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="muted">{t("Les fichiers sont lus, jamais exécutés. Le programme machine se prépare à l'atelier.")}</p>
    </section>
  );
}
