/** where the picture the visitor chose is kept in this browser, for the 3D view */
export const UPLOAD_KEY = "interya-upload";

/** shrinks a picture in the browser: faster to send, and small enough to keep for the 3D view */
export async function shrink(file: Blob, max: number, quality = 0.86): Promise<{ blob: Blob; width: number; height: number }> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const g = c.getContext("2d")!;
  // a see-through picture would turn black as a JPEG
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  const blob = await new Promise<Blob>((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(new Error("blob"))), "image/jpeg", quality));
  return { blob, width: c.width, height: c.height };
}

export const toDataUrl = (b: Blob) => new Promise<string>((ok, ko) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => ko(r.error); r.readAsDataURL(b); });

/** sends a picture to the atelier's private store, with nothing read from it; its address on the site, or null when it could not be kept */
export async function keepPicture(blob: Blob): Promise<string | null> {
  const fd = new FormData();
  fd.append("image", new File([blob], "photo.jpg", { type: "image/jpeg" }));
  fd.append("read", "0");
  const r = await fetch("/api/vision", { method: "POST", body: fd });
  return r.ok ? ((await r.json()) as { upload: string | null }).upload : null;
}
