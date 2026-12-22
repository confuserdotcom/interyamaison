// The mirror a phone opens in augmented reality (CON-386, ADR 0036): /ar/mirror.glb for Android's
// Scene Viewer, /ar/mirror.usdz for an iPhone's Quick Look, the mirror read from the studio's link
// (lib/mirror.ts fromQuery, which clamps every value). Made on request, a few milliseconds, then
// kept by the browser and Vercel's CDN for a year: the address names the whole mirror and
// AR_VERSION (lib/ar/open.ts), so a changed file is always a new address. No price, no data.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { NextRequest } from "next/server";
import sharp from "sharp";
import { toGlb, type Scans } from "@/lib/ar/glb";
import { arModel } from "@/lib/ar/mesh";
import { toUsdz } from "@/lib/ar/usdz";
import { fromQuery } from "@/lib/mirror";
import type { Scan } from "@/lib/mirrorParts";

const TYPES = { "mirror.glb": "model/gltf-binary", "mirror.usdz": "model/vnd.usdz+zip" } as const;

/** a scan's longest side in a file: the colour sharp enough for a close look, the relief lighter */
const SIDE: Record<Scan, number> = { "oak-color": 1024, "walnut-color": 1024, "oak-normal": 512, "walnut-normal": 512, "brushed-normal": 512 };

// the studio's scans (public/materials/*.webp, next.config.ts traces them into this function), as
// JPEG: the only picture both formats read. Made once per instance.
const scans = new Map<Scan, Promise<Uint8Array | null>>();
function scan(s: Scan): Promise<Uint8Array | null> {
  if (!scans.has(s)) {
    scans.set(s, readFile(join(process.cwd(), "public/materials", `${s}.webp`))
      .then((b) => sharp(b).resize(SIDE[s], SIDE[s], { fit: "inside" }).jpeg({ quality: 82, mozjpeg: true }).toBuffer())
      .then((b) => new Uint8Array(b))
      // a missing scan: the frame wears its plain colour, the mirror still opens
      .catch(() => null));
  }
  return scans.get(s)!;
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ file: string }> }) {
  const { file } = await ctx.params;
  if (!Object.hasOwn(TYPES, file)) return new Response("Not found", { status: 404 });
  const name = file as keyof typeof TYPES;
  const { parts, placement } = arModel(fromQuery(req.nextUrl.searchParams));
  const needed = [...new Set(parts.flatMap((p) => [p.look.map, p.look.normalMap]).filter((s): s is Scan => !!s))];
  const got: Scans = {};
  for (const [i, bytes] of (await Promise.all(needed.map(scan))).entries()) if (bytes) got[needed[i]] = bytes;
  const body = name === "mirror.glb" ? toGlb(parts, got) : toUsdz(parts, placement, got);
  return new Response(body as Uint8Array<ArrayBuffer>, {
    headers: {
      "Content-Type": TYPES[name],
      "Content-Length": String(body.byteLength),
      "Cache-Control": "public, max-age=31536000, immutable",
      // Scene Viewer fetches the file from Google's app, not from this page
      "Access-Control-Allow-Origin": "*",
    },
  });
}
