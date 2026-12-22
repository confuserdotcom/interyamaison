// Writes a mirror's parts (lib/mirrorParts.ts) as a USDZ, the file an iPhone's AR Quick Look opens
// (ADR 0036). Written by hand rather than with three's USDZExporter: that one draws every texture
// on a browser canvas, and this runs on the server. One USDA layer, the scans beside it, in an
// uncompressed zip whose files each start on a 64-byte boundary, as USDZ requires:
// https://openusd.org/release/spec_usdz.html
import { zipSync } from "three/examples/jsm/libs/fflate.module.js";
import type { Look, Part, Scan } from "@/lib/mirrorParts";
import type { Scans } from "./glb";
import { type Placement, linear, triangles } from "./mesh";

const f = (n: number) => (Math.abs(n) < 1e-7 ? "0" : String(Math.round(n * 1e6) / 1e6));
const tuples = (a: Float32Array, size: number) => {
  const out: string[] = [];
  for (let i = 0; i < a.length; i += size) out.push(`(${Array.from(a.subarray(i, i + size), f).join(", ")})`);
  return out.join(", ");
};
const colour = (hex: string) => `(${linear(hex).map(f).join(", ")})`;
/** a USD prim name: letters, digits and underscores */
const ident = (s: string) => s.replace(/[^A-Za-z0-9_]/g, "_");

function material(look: Look, scans: Scans): string {
  const path = `/Materials/${ident(look.name)}`;
  const has = (s: Scan | undefined): s is Scan => !!s && !!scans[s];
  const lines: string[] = [];
  const reader = `
        def Shader "Reader"
        {
            uniform token info:id = "UsdPrimvarReader_float2"
            string inputs:varname = "st"
            float2 inputs:fallback = (0, 0)
            float2 outputs:result
        }`;
  const tex = (name: string, scan: Scan, raw: boolean) => `
        def Shader "${name}"
        {
            uniform token info:id = "UsdUVTexture"
            asset inputs:file = @textures/${scan}.jpg@
            float2 inputs:st.connect = <${path}/Reader.outputs:result>
            token inputs:sourceColorSpace = "${raw ? "raw" : "sRGB"}"
            token inputs:wrapS = "repeat"
            token inputs:wrapT = "repeat"${raw ? `
            float4 inputs:scale = (2, 2, 2, 1)
            float4 inputs:bias = (-1, -1, -1, 0)` : `
            float4 inputs:scale = (${[...linear(look.color), 1].map(f).join(", ")})`}
            float3 outputs:rgb
        }`;
  lines.push(has(look.map) ? `            color3f inputs:diffuseColor.connect = <${path}/Diffuse.outputs:rgb>` : `            color3f inputs:diffuseColor = ${colour(look.color)}`);
  if (has(look.normalMap)) lines.push(`            normal3f inputs:normal.connect = <${path}/Normal.outputs:rgb>`);
  if (look.emissive) lines.push(`            color3f inputs:emissiveColor = ${colour(look.emissive)}`);
  lines.push(`            float inputs:metallic = ${f(look.metalness)}`, `            float inputs:roughness = ${f(look.roughness)}`, "            int inputs:useSpecularWorkflow = 0");
  const textured = has(look.map) || has(look.normalMap);
  return `
    def Material "${ident(look.name)}"
    {
        token outputs:surface.connect = <${path}/Surface.outputs:surface>

        def Shader "Surface"
        {
            uniform token info:id = "UsdPreviewSurface"
${lines.join("\n")}
            token outputs:surface
        }${textured ? reader : ""}${has(look.map) ? tex("Diffuse", look.map, false) : ""}${has(look.normalMap) ? tex("Normal", look.normalMap, true) : ""}
    }`;
}

function mesh(part: Part, i: number): string {
  const t = triangles(part.geometry);
  const st = t.uvs ? `
            texCoord2f[] primvars:st = [${tuples(t.uvs, 2)}] (
                interpolation = "vertex"
            )` : "";
  return `
        def Mesh "${ident(part.name)}_${i}" (
            prepend apiSchemas = ["MaterialBindingAPI"]
        )
        {
            int[] faceVertexCounts = [${Array(t.indices.length / 3).fill(3).join(", ")}]
            int[] faceVertexIndices = [${Array.from(t.indices).join(", ")}]
            rel material:binding = </Materials/${ident(part.look.name)}>
            normal3f[] normals = [${tuples(t.normals, 3)}] (
                interpolation = "vertex"
            )
            point3f[] points = [${tuples(t.positions, 3)}]${st}
            uniform token subdivisionScheme = "none"
        }`;
}

/** the USDA layer: the mirror, anchored to a wall (or the floor), and its materials */
export function toUsda(parts: Part[], placement: Placement, scans: Scans = {}): string {
  const looks = new Map(parts.map((p) => [p.look.name, p.look]));
  return `#usda 1.0
(
    customLayerData = {
        string creator = "Interya mirror (lib/ar/usdz.ts)"
    }
    defaultPrim = "Root"
    metersPerUnit = 1
    upAxis = "Y"
)

def Xform "Root"
{
    def Scope "Scenes" (
        kind = "sceneLibrary"
    )
    {
        def Xform "Scene" (
            customData = {
                bool preliminary_collidesWithEnvironment = 0
                string sceneName = "Scene"
            }
            sceneName = "Scene"
        )
        {
            token preliminary:anchoring:type = "plane"
            token preliminary:planeAnchoring:alignment = "${placement === "wall" ? "vertical" : "horizontal"}"
${parts.map(mesh).join("\n")}
        }
    }
}

def "Materials"
{${[...looks.values()].map((l) => material(l, scans)).join("\n")}
}
`;
}

/** the USDZ: the layer first, then each scan it uses, every file's data on a 64-byte boundary */
export function toUsdz(parts: Part[], placement: Placement, scans: Scans = {}): Uint8Array {
  const used = new Set(parts.flatMap((p) => [p.look.map, p.look.normalMap]).filter((s): s is Scan => !!s && !!scans[s]));
  const files: [string, Uint8Array][] = [["model.usda", new TextEncoder().encode(toUsda(parts, placement, scans))]];
  for (const s of used) files.push([`textures/${s}.jpg`, scans[s]!]);
  // a zip's local header is 30 bytes, the name, then an extra field: padded so the data lands on 64
  const entries: Record<string, [Uint8Array, { extra: Record<number, Uint8Array>; mtime: Date }]> = {};
  let offset = 0;
  // a fixed date: the same mirror is always the same bytes, so a cache can keep it
  const mtime = new Date(Date.UTC(2026, 0, 1));
  for (const [name, data] of files) {
    const header = 30 + new TextEncoder().encode(name).length;
    // the extra field is its own 4-byte head plus the padding
    const pad = (64 - ((offset + header + 4) % 64)) % 64;
    entries[name] = [data, { extra: { 0x3039: new Uint8Array(pad) }, mtime }];
    offset += header + 4 + pad + data.byteLength;
  }
  return zipSync(entries, { level: 0 });
}
