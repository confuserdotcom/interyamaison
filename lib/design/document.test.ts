import { describe, expect, it } from "vitest";
import { DOC_VERSION, ROT_MAX, canHold, fromAddress, toAddress, type DesignDocument } from "./document";
import { parseDocument } from "./parseDocument";
import { MAX_PIECES } from "@/lib/placement";
import { MIRROR_LINKS, PIECE_LINKS } from "@/lib/linkFormat.fixtures";
import { fromQuery, toQuery } from "@/lib/mirror";
import { type PieceKind, pieceFromQuery, pieceToQuery } from "@/lib/shop/pieces";
import { pieceHome, placePiece, wallOf } from "@/lib/placement";
import { DEFAULT_WALL_SIZE, wallParam } from "@/lib/rooms";

// What the studio wrote into the address before CON-17, copied from useStudioState so the
// document can be checked against it: the same link must come out, character for character.
function addressBefore(link: string): string {
  const query = new URLSearchParams(link);
  const extra = new URLSearchParams();
  const upload = query.get("upload"), from = query.get("from");
  if (upload) extra.set("upload", upload);
  if (from) extra.set("from", from);
  const base = addressBeforeWithout(query);
  return extra.size ? `${base}&${extra}` : base;
}
function addressBeforeWithout(query: URLSearchParams): string {
  const kind = query.get("type") ?? "mirror";
  const spec = fromQuery(query);
  if (!["neon", "art", "wood", "wallpaper"].includes(kind)) return toQuery(spec);
  const piece = pieceFromQuery(kind as PieceKind, query);
  const linkPlace = query.has("x") && query.has("y") ? { x: +query.get("x")! || 0, y: +query.get("y")! || 0 } : null;
  const place = placePiece(piece, linkPlace ?? pieceHome(piece) ?? { x: 0, y: 0 }, wallOf({ ww: spec.ww, wh: spec.wh }));
  const r = +(query.get("rot") ?? 0);
  const rot = place ? (Number.isFinite(r) ? Math.max(-15, Math.min(15, Math.round(r))) : 0) : 0;
  const sized = spec.ww !== DEFAULT_WALL_SIZE.ww || spec.wh !== DEFAULT_WALL_SIZE.wh ? `&ww=${spec.ww}&wh=${spec.wh}` : "";
  const room = `r=${spec.room}&c=${wallParam(spec.wall)}${sized}`;
  const at = place ? `&x=${place.x}&y=${place.y}${rot ? `&rot=${rot}` : ""}` : "";
  return `${pieceToQuery(piece)}&${room}${at}`;
}

const UPLOAD = "https://abc.supabase.co/storage/v1/object/public/uploads/2026/x.jpg";

const ALL_LINKS = [
  ...MIRROR_LINKS,
  ...PIECE_LINKS.map(([, link]) => link),
  // placed and tilted pieces, and a piece pushed off the wall
  "type=neon&text=salam&w=90&r=living&c=cream&x=40&y=120&rot=7",
  "type=art&art=boat&w=60&h=80&frame=oak&r=bedroom&c=c5734f&ww=300&wh=240&x=-50&y=100&rot=-3",
  "type=wood&style=screen&wood=walnut&w=200&h=240&r=hall&x=9999&y=-50",
  "type=neon&text=hi&w=90&x=0&y=150&rot=40",
  "type=neon&text=hi&w=90&x=0&y=150&rot=abc",
  // where the design started: a catalogue product, the client's stored picture (CON-61)
  "type=art&art=peony&w=60&h=80&from=tableau-pivoine",
  `type=art&w=60&h=80&img=${encodeURIComponent(UPLOAD)}&upload=${encodeURIComponent(UPLOAD)}`,
];

describe("design document from today's addresses", () => {
  it("writes back the exact address the studio wrote before", () => {
    for (const link of ALL_LINKS) expect(toAddress(fromAddress(new URLSearchParams(link))), link).toBe(addressBefore(link));
  });

  it("is stable: reading the address it writes gives the same document", () => {
    for (const link of ALL_LINKS) {
      const doc = fromAddress(new URLSearchParams(link));
      expect(fromAddress(new URLSearchParams(toAddress(doc))), link).toEqual(doc);
    }
  });

  it("holds one item of the kind in the link, with the room around it", () => {
    for (const [kind, link] of PIECE_LINKS) {
      const doc = fromAddress(new URLSearchParams(link));
      expect(doc.v).toBe(DOC_VERSION);
      expect(doc.items).toHaveLength(1);
      expect(doc.items[0].piece.kind).toBe(kind);
    }
    const mirror = fromAddress(new URLSearchParams("r=salon&s=round&w=80&f=oak&q=2&st=riad&dc=bare"));
    expect(mirror).toMatchObject({ room: "salon", style: "riad", decor: "bare" });
    expect(mirror.items[0].piece).toMatchObject({ kind: "mirror", shape: "round", qty: 2 });
  });

  it("keeps a tilt within the limit, and none for a broken one", () => {
    expect(fromAddress(new URLSearchParams("type=neon&text=hi&x=0&y=150&rot=40")).items[0].rot).toBe(ROT_MAX);
    expect(fromAddress(new URLSearchParams("type=neon&text=hi&x=0&y=150&rot=-40")).items[0].rot).toBe(-ROT_MAX);
    expect(fromAddress(new URLSearchParams("type=neon&text=hi&x=0&y=150&rot=abc")).items[0].rot).toBe(0);
  });

  it("keeps a piece on the wall", () => {
    const doc = fromAddress(new URLSearchParams("type=wood&style=panel&w=120&h=100&x=9999&y=-50"));
    expect(Math.abs(doc.items[0].at!.x)).toBeLessThan(DEFAULT_WALL_SIZE.ww / 2);
    expect(doc.items[0].at!.y).toBeGreaterThanOrEqual(0);
  });

  it("wallpaper covers the wall: no place, no tilt", () => {
    const doc = fromAddress(new URLSearchParams("type=wallpaper&pattern=palms&x=10&y=10&rot=5"));
    expect(doc.items[0]).toMatchObject({ at: null, rot: 0 });
  });

  it("keeps the room's style, décor and floor with a piece (before CON-17 they were lost)", () => {
    const link = "type=neon&text=hi&w=90&r=living&st=riad&dc=bare&fl=oak";
    const doc = fromAddress(new URLSearchParams(link));
    expect(doc).toMatchObject({ style: "riad", decor: "bare", floor: "oak" });
    const back = new URLSearchParams(toAddress(doc));
    expect([back.get("st"), back.get("dc"), back.get("fl")]).toEqual(["riad", "bare", "oak"]);
    expect(fromAddress(back)).toEqual(doc);
  });
});

describe("several pieces in one address (CON-32)", () => {
  const read = (link: string) => fromAddress(new URLSearchParams(link));
  // a mirror in hand, a neon and an art print beside it, in a riad bedroom
  const doc = read("r=bedroom&st=riad&s=round&w=70&h=70&x=-60&y=120");
  const neon = read("type=neon&text=salam&w=90&x=90&y=150&rot=4").items[0];
  const art = read("type=art&art=boat&w=60&h=80&frame=oak&x=-200&y=110").items[0];
  const three = { ...doc, items: [doc.items[0], neon, art] };

  it("writes each other piece as one more= field, without the room it shares", () => {
    const q = new URLSearchParams(toAddress(three));
    expect(q.getAll("more")).toHaveLength(2);
    for (const m of q.getAll("more")) {
      const sub = new URLSearchParams(m);
      for (const room of ["r", "c", "st", "fl", "dc", "ww", "wh"]) expect(sub.has(room), `${room} in ${m}`).toBe(false);
    }
  });

  it("reads them back, in order, in the same room", () => {
    const back = read(toAddress(three));
    expect(back).toEqual(three);
    expect(back.items.map((i) => i.piece.kind)).toEqual(["mirror", "neon", "art"]);
  });

  it("a piece in hand other than a mirror can have a mirror beside it", () => {
    const mirror = { ...doc.items[0] };
    const d = { ...read("type=neon&text=hi&w=90&r=living&x=100&y=150"), items: [neon, mirror] };
    const back = read(toAddress(d));
    expect(back.items.map((i) => i.piece.kind)).toEqual(["neon", "mirror"]);
    expect(back.items[1]).toEqual(read(toAddress({ ...d, items: [mirror] })).items[0]);
  });

  it("keeps the context last, and an address with one piece exactly as before", () => {
    const withCtx = toAddress({ ...three, context: { from: "tableau-pivoine" } });
    expect(withCtx.endsWith("&from=tableau-pivoine")).toBe(true);
    expect(toAddress({ ...three, items: [three.items[0]] })).not.toContain("more=");
  });

  it("holds at most four pieces, the mirrors counting as one, and one wallpaper", () => {
    const paper = read("type=wallpaper&pattern=palms").items[0];
    const many = { ...doc, items: [doc.items[0], neon, art, neon, art, paper] };
    expect(read(toAddress(many)).items).toHaveLength(MAX_PIECES);
    const twoMirrors = read(toAddress({ ...doc, items: [doc.items[0], doc.items[0], paper, paper] }));
    expect(twoMirrors.items.map((i) => i.piece.kind)).toEqual(["mirror", "mirror", "wallpaper"]);
    expect(canHold(three.items, "mirror")).toBe(true);
    expect(canHold(three.items, "mirror", 4)).toBe(false);
    // four mirrors, one by one or as a set, leave room for three more pieces; a fifth mirror does not fit (CON-301)
    const four = Array(4).fill(doc.items[0]);
    expect(canHold(four, "mirror")).toBe(false);
    expect(read(toAddress({ ...doc, items: [...four, doc.items[0], neon, art, paper, neon] })).items.map((i) => i.piece.kind)).toEqual(["mirror", "mirror", "mirror", "mirror", "neon", "art", "wallpaper"]);
    expect(canHold(three.items, "wallpaper")).toBe(true);
    expect(canHold([...three.items, neon], "neon")).toBe(false);
  });

  it("ignores a broken more= field, and never lets it change the room", () => {
    const back = read("r=bedroom&s=round&w=70&h=70&more=&more=type%3Dsofa&more=" + encodeURIComponent("type=neon&text=x&r=shop&st=minimal"));
    expect(back.room).toBe("bedroom");
    expect(back.items.map((i) => i.piece.kind)).toEqual(["mirror", "neon"]);
  });

  it("a saved document with several pieces opens with all of them", () => {
    const json = JSON.parse(JSON.stringify(three));
    expect(parseDocument(json)).toEqual(three);
    const paper = JSON.parse(JSON.stringify(read("type=wallpaper&pattern=palms").items[0]));
    json.items.push(paper, paper);
    expect(parseDocument(json)!.items).toHaveLength(4);
  });
});

describe("parseDocument (a document kept as JSON)", () => {
  const sample = (link: string) => JSON.parse(JSON.stringify(fromAddress(new URLSearchParams(link))));

  it("reads back every document it wrote", () => {
    for (const link of ALL_LINKS) expect(parseDocument(sample(link)), link).toEqual(fromAddress(new URLSearchParams(link)));
  });

  it("keeps a custom mirror outline", () => {
    const mm: [number, number][] = Array.from({ length: 48 }, (_, i) => { const a = (i / 48) * Math.PI * 2; return [Math.round(Math.cos(a) * 350) || 0, Math.round(Math.sin(a) * 500) || 0]; });
    const link = toQuery({ ...fromQuery(new URLSearchParams("w=70&h=100")), shape: "custom", custom: { mm } });
    const doc = parseDocument(sample(link));
    expect(doc?.items[0].piece).toMatchObject({ kind: "mirror", shape: "custom", custom: { mm } });
    expect(toAddress(doc!)).toBe(toQuery(fromQuery(new URLSearchParams(link))));
  });

  it("refuses what is not a design document", () => {
    expect(parseDocument(null)).toBeNull();
    expect(parseDocument("r=living")).toBeNull();
    expect(parseDocument({ ...sample("r=living"), v: 99 })).toBeNull();
    expect(parseDocument({ ...sample("r=living"), items: [] })).toBeNull();
    expect(parseDocument({ ...sample("r=living"), room: "garage" })).toBeNull();
    const bad = sample("type=neon&text=hi");
    bad.items[0].piece.kind = "sofa";
    expect(parseDocument(bad)).toBeNull();
  });

  it("brings values back within the same limits as an address", () => {
    const doc = sample("type=neon&text=hi&w=90");
    doc.items[0].piece.width = 9999;
    doc.items[0].piece.text = "<b>hi</b>";
    doc.items[0].rot = 80;
    const back = parseDocument(doc)!;
    expect(back.items[0].piece).toMatchObject({ kind: "neon", width: 200, text: "bhi/b" });
    expect(back.items[0].rot).toBe(ROT_MAX);
    const mirror = sample("r=living&w=80&h=160");
    mirror.items[0].piece.width = 5;
    expect(parseDocument(mirror)!.items[0].piece).toMatchObject({ kind: "mirror", width: 30 });
  });

  it("never lets an outside picture onto the wall", () => {
    const doc = sample("type=art&art=peony");
    doc.items[0].piece.image = "https://evil.example/x.jpg";
    expect((parseDocument(doc)!.items[0].piece as { image?: string }).image).toBeUndefined();
  });

  it("keeps where the design started (CON-61)", () => {
    const doc = parseDocument(sample(`r=hall&s=organic&w=95&h=135&f=brass&from=miroir-organique-laiton&upload=${encodeURIComponent(UPLOAD)}`))!;
    expect(doc.context).toEqual({ from: "miroir-organique-laiton", upload: UPLOAD });
    expect(new URLSearchParams(toAddress(doc)).get("from")).toBe("miroir-organique-laiton");
    expect(new URLSearchParams(toAddress(doc)).get("upload")).toBe(UPLOAD);
  });

  it("a document saved before CON-61 has no context, and still opens", () => {
    const old = sample("type=neon&text=hi");
    delete old.context;
    expect(parseDocument(old)?.context).toBeUndefined();
  });

  it("drops a context it cannot trust", () => {
    const doc = sample("r=living");
    doc.context = { from: "<script>", upload: "https://evil.example/x.jpg" };
    expect(parseDocument(doc)?.context).toBeUndefined();
    expect(fromAddress(new URLSearchParams("r=living&upload=session&from=A%20B")).context).toBeUndefined();
  });

  it("is typed", () => {
    const doc: DesignDocument | null = parseDocument(sample("r=living"));
    expect(doc?.wall).toBeTruthy();
  });
});
