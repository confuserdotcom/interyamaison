import { expect, test } from "vitest";
import { checksFor, dxfChecks, dxfPreview, svgChecks } from "./cutfile";
import { cleanName, extOf, PATH_RE, sniff } from "./files";

const dxf = (units: number | null, ents: string[]) =>
  [
    "0", "SECTION", "2", "HEADER",
    ...(units == null ? [] : ["9", "$INSUNITS", "70", String(units)]),
    "0", "ENDSEC",
    "0", "SECTION", "2", "ENTITIES",
    ...ents,
    "0", "ENDSEC", "0", "EOF",
  ].join("\n");

const line = (x1: number, y1: number, x2: number, y2: number) =>
  ["0", "LINE", "8", "0", "10", String(x1), "20", String(y1), "11", String(x2), "21", String(y2)].join("\n");
const rect = (w: number, h: number, closed = true) =>
  ["0", "LWPOLYLINE", "90", "4", "70", closed ? "1" : "0",
    "10", "0", "20", "0", "10", String(w), "20", "0", "10", String(w), "20", String(h), "10", "0", "20", String(h)].join("\n");
const circle = (x: number, y: number, r: number) => ["0", "CIRCLE", "10", String(x), "20", String(y), "40", String(r)].join("\n");
const bytes = (s: string) => new TextEncoder().encode(s);

test("a closed panel in mm: size, no warnings", () => {
  const c = dxfChecks(dxf(4, [rect(600, 400), circle(300, 200, 50)]));
  expect(c).toMatchObject({ w_mm: 600, h_mm: 400, units: "mm", shapes: 2, open: 0, warnings: [] });
});

test("units: cm and inches scale to mm; none is read as mm with a warning", () => {
  expect(dxfChecks(dxf(5, [rect(60, 40)]))).toMatchObject({ w_mm: 600, h_mm: 400, units: "cm" });
  expect(dxfChecks(dxf(1, [rect(10, 5)]))).toMatchObject({ w_mm: 254, h_mm: 127, units: "in" });
  const c = dxfChecks(dxf(null, [rect(600, 400)]));
  expect(c.w_mm).toBe(600);
  expect(c.warnings).toContain("no_units");
});

test("lines that chain into a loop are closed; a gap is an open contour", () => {
  const square = [line(0, 0, 100, 0), line(100, 0, 100, 100), line(100, 100, 0, 100), line(0, 100, 0, 0)];
  expect(dxfChecks(dxf(4, square))).toMatchObject({ open: 0, warnings: [] });
  const gap = [line(0, 0, 100, 0), line(100, 0, 100, 100), line(100, 100, 0, 100), line(0, 100, 0, 10)];
  const c = dxfChecks(dxf(4, gap));
  expect(c.open).toBe(1);
  expect(c.warnings).toContain("open_contours");
  expect(dxfChecks(dxf(4, [rect(100, 50, false)])).warnings).toContain("open_contours");
});

test("bigger than a panel in both orientations, tiny, empty, text, blocks", () => {
  expect(dxfChecks(dxf(4, [rect(2400, 1200)])).warnings).not.toContain("too_big");
  expect(dxfChecks(dxf(4, [rect(1200, 2400)])).warnings).not.toContain("too_big");
  expect(dxfChecks(dxf(4, [rect(3000, 500)])).warnings).toContain("too_big");
  expect(dxfChecks(dxf(4, [rect(3, 2)])).warnings).toContain("tiny");
  const t = dxfChecks(dxf(4, ["0\nTEXT\n10\n0\n20\n0\n1\nHello", "0\nINSERT\n2\nLOGO\n10\n0\n20\n0"]));
  expect(t.warnings).toEqual(expect.arrayContaining(["empty", "text", "blocks"]));
});

test("an arc's box follows its sweep, not its full circle", () => {
  // quarter arc of r=100 from 0° to 90°: box is 100 × 100
  const c = dxfChecks(dxf(4, [["0", "ARC", "10", "0", "20", "0", "40", "100", "50", "0", "51", "90"].join("\n")]));
  expect(c.w_mm).toBeCloseTo(100, 0);
  expect(c.h_mm).toBeCloseTo(100, 0);
});

test("preview: one path in mm with the box as viewBox", () => {
  const p = dxfPreview(dxf(5, [rect(10, 5)]));
  expect(p?.d.startsWith("M")).toBe(true);
  expect(p?.d).toContain("Z");
  expect(p?.viewBox.split(" ").map(Number)[2]).toBeGreaterThan(100);
  expect(dxfPreview(dxf(4, []))).toBeNull();
});

test("svg: real units, px, viewBox, text, image and script", () => {
  expect(svgChecks('<svg width="300mm" height="20cm"><rect/></svg>')).toMatchObject({ w_mm: 300, h_mm: 200, units: "mm", warnings: [] });
  const px = svgChecks('<svg viewBox="0 0 960 480"><path d="M0 0"/></svg>');
  expect(px.w_mm).toBeCloseTo(254, 0);
  expect(px.warnings).toContain("px_units");
  const bad = svgChecks('<svg width="10mm" height="10mm"><text>a</text><image href="x.png"/><script>x()</script></svg>');
  expect(bad.warnings).toEqual(expect.arrayContaining(["empty", "text", "raster", "script"]));
});

test("checksFor never throws and leaves images alone", () => {
  expect(checksFor("image", bytes("x"))).toBeNull();
  expect(checksFor("dxf", bytes("garbage"))?.warnings).toContain("empty");
  expect(checksFor("pdf", bytes("%PDF-1.4 /Type /Page /Type /Pages"))?.pages).toBe(1);
});

test("files: extension, sniffing, path, name", () => {
  expect(extOf("Plan.JPEG")).toBe("jpg");
  expect(extOf("cut.dxf")).toBe("dxf");
  expect(extOf("job.gcode")).toBeNull();
  expect(extOf("job.nc")).toBeNull();
  expect(extOf("noext")).toBeNull();
  expect(sniff(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]), "png")).toBe(true);
  expect(sniff(bytes("%PDF-1.7"), "png")).toBe(false);
  expect(sniff(bytes(dxf(4, [])), "dxf")).toBe(true);
  expect(sniff(bytes("AutoCAD Binary DXF\r\n\u001a\u0000"), "dxf")).toBe(false);
  expect(sniff(bytes('<?xml version="1.0"?>\n<svg xmlns="x">'), "svg")).toBe(true);
  expect(PATH_RE.test("req/0b8f2c1e-3a4d-4e5f-8a9b-0c1d2e3f4a5b/0.dxf")).toBe(true);
  expect(PATH_RE.test("req/0b8f2c1e-3a4d-4e5f-8a9b-0c1d2e3f4a5b/5.dxf")).toBe(false);
  expect(PATH_RE.test("req/../x/0.dxf")).toBe(false);
  expect(cleanName("C:\\Users\\a\\plan\u0007.pdf")).toBe("plan.pdf");
});
