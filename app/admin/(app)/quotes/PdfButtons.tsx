"use client";
import { useT } from "@/app/admin/Providers";
import { Download, FileText, Share2 } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { Alert } from "../../Alert";

const noop = () => () => {};
/** phones that can hand a file to WhatsApp or Mail; read after hydration, so the server renders without it */
const canShareFiles = () =>
  typeof navigator !== "undefined" && !!navigator.canShare?.({ files: [new File([""], "x.pdf", { type: "application/pdf" })] });

/** hands the PDF itself to the phone's share sheet; true once it went out, false when the sheet was closed */
export async function sharePdf(href: string, name: string): Promise<boolean> {
  try {
    const r = await fetch(href, { cache: "no-store" });
    if (!r.ok || r.headers.get("content-type") !== "application/pdf") throw new Error(String(r.status));
    await navigator.share({ files: [new File([await r.blob()], name, { type: "application/pdf" })], title: name });
    return true;
  } catch (e) {
    // closing the share sheet is not an error
    if (e instanceof DOMException && e.name === "AbortError") return false;
    throw e;
  }
}
export const useCanSharePdf = () => useSyncExternalStore(noop, canShareFiles, () => false);

/**
 * The quote's PDF: open it, save it, or (on a phone) share the file itself.
 * `onShared` runs once the share sheet reports success, so a draft can be
 * marked sent; a cancelled share changes nothing.
 */
export function PdfButtons({ href, name, disabled, onShared }: { href: string; name: string; disabled?: string | null; onShared?: () => void }) {
  const t = useT();
  const share = useCanSharePdf();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function shareFile() {
    setError(undefined);
    setBusy(true);
    try {
      if (await sharePdf(href, name)) onShared?.();
    } catch {
      setError(t("Le PDF n'a pas pu être partagé. Réessayez, ou téléchargez-le."));
    } finally {
      setBusy(false);
    }
  }

  if (disabled) {
    return (
      <div className="reply-bar">
        <button type="button" className="btn btn-quiet" disabled title={disabled}><FileText aria-hidden="true" strokeWidth={1.75} />{t("Voir le PDF")}</button>
      </div>
    );
  }
  return (
    <>
      <div className="reply-bar" data-pdf>
        {share && (
          <button type="button" className="btn btn-quiet" onClick={shareFile} disabled={busy} data-pdf-share>
            <Share2 aria-hidden="true" strokeWidth={1.75} />{busy ? t("Préparation…") : t("Partager le PDF")}
          </button>
        )}
        <a className="btn btn-quiet" href={href} target="_blank" rel="noopener" data-pdf-view><FileText aria-hidden="true" strokeWidth={1.75} />{t("Voir le PDF")}</a>
        <a className="btn btn-quiet" href={`${href}?telecharger`} download={name} data-pdf-save><Download aria-hidden="true" strokeWidth={1.75} />{t("Télécharger")}</a>
      </div>
      {error && <Alert kind="bad">{error}</Alert>}
    </>
  );
}
