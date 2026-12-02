/**
 * The files a client may send with a request: plans, photos, cutting files.
 * Shared by the form (what it accepts) and the server (what it keeps). The
 * extension decides the kind; the first bytes must then agree with it.
 * Machine programs (G-code: .nc, .tap, .gcode) are never accepted.
 */
export const MAX_FILES = 5;
export const MAX_BYTES = 20 * 1024 * 1024;
export const BUCKET = "request-files";

export const EXTS = {
  jpg: { kind: "image", mime: "image/jpeg" },
  png: { kind: "image", mime: "image/png" },
  webp: { kind: "image", mime: "image/webp" },
  heic: { kind: "image", mime: "image/heic" },
  pdf: { kind: "pdf", mime: "application/pdf" },
  svg: { kind: "svg", mime: "image/svg+xml" },
  dxf: { kind: "dxf", mime: "application/dxf" },
} as const;
export type Ext = keyof typeof EXTS;
export type FileKind = (typeof EXTS)[Ext]["kind"];

/** for the file picker */
export const ACCEPT = ".jpg,.jpeg,.png,.webp,.heic,.pdf,.svg,.dxf";

export function extOf(name: string): Ext | null {
  const m = /\.([a-z0-9]{2,5})$/i.exec(name.trim());
  if (!m) return null;
  const e = m[1].toLowerCase();
  const x = e === "jpeg" ? "jpg" : e;
  return Object.hasOwn(EXTS, x) ? (x as Ext) : null;
}

/** where a file lives in the bucket: an unguessable folder per form, then its place in the list */
export const PATH_RE = /^req\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-4]\.(jpg|png|webp|heic|pdf|svg|dxf)$/;
export const filePath = (folder: string, i: number, ext: Ext) => `req/${folder}/${i}.${ext}`;
export const extOfPath = (path: string) => path.slice(path.lastIndexOf(".") + 1) as Ext;

/** a file name as people see it: no folders, no control characters, not too long */
export function cleanName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  return base.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(-200) || "fichier";
}

const starts = (b: Uint8Array, sig: number[], at = 0) => sig.every((x, i) => b[at + i] === x);
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

/** the start of a text file, or null when it looks binary */
export function textHead(b: Uint8Array, n = 4096): string | null {
  const head = b.subarray(0, n);
  if (head.includes(0)) return null;
  return new TextDecoder("utf-8", { fatal: false }).decode(head).replace(/^﻿/, "");
}

/** do the first bytes match what the extension says? */
export function sniff(b: Uint8Array, ext: Ext): boolean {
  switch (ext) {
    case "jpg": return starts(b, [0xff, 0xd8, 0xff]);
    case "png": return starts(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case "webp": return starts(b, ascii("RIFF")) && starts(b, ascii("WEBP"), 8);
    case "heic": return starts(b, ascii("ftyp"), 4);
    case "pdf": return starts(b, ascii("%PDF-"));
    case "svg": { const t = textHead(b); return !!t && /<svg[\s>]/i.test(t); }
    // text DXF: pairs of lines, the first section opens with "0 / SECTION"
    // (a "999" comment line may come first)
    case "dxf": { const t = textHead(b, 512); return !!t && /^\s*(999\s*\r?\n[^\n]*\n\s*)?0\s*\r?\n\s*SECTION\s*\r?\n/.test(t); }
  }
}
