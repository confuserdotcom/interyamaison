import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { MODEL, claude } from "@/lib/ai/claude";
import { allowShared } from "@/lib/ai/limit";
import { advisorOffFor } from "@/lib/ai/offline";
import { schemaFailed } from "@/lib/ai/stop";
import { getBusiness } from "@/lib/businessFacts";
import { fromQuery, toQuery } from "@/lib/mirror";
import { SHOWN_CATEGORIES, onQuote } from "@/lib/shop/catalog";
import { getProducts, getPromotions, getShopSettings } from "@/lib/shop/data";
import { type PieceKind, pieceFromQuery, pieceToQuery } from "@/lib/shop/pieces";
import { lowestPrice, priceFor } from "@/lib/shop/pricing";

const body = z.object({
  lang: z.enum(["fr", "en"]),
  page: z.string().max(120).optional(),
  messages: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(1500) })).min(1).max(24),
});

/** a card under an answer; prices in dirhams, `was` the list price when a promotion lowered it (CON-81) */
export type Card = { kind: "product"; slug: string; name: string; price: number; was?: number; image: string } | { kind: "design"; label: string; price: number; was?: number; href: string };

const TOOLS: Anthropic.Beta.BetaTool[] = [
  {
    name: "search_catalogue",
    description: "Search the atelier's catalogue. Returns matching products with exact prices in dirhams, sizes, finishes and lead times. Use it before recommending any product.",
    input_schema: {
      type: "object",
      properties: {
        category: { type: "string", enum: ["any", ...SHOWN_CATEGORIES.map((c) => c.id)], description: "Product family, or any." },
        room: { type: "string", description: "Room slug if known: salle-de-bain, entree, salon, chambre, bureau, salon-de-coiffure, commerces; or any." },
        max_price: { type: "number", description: "Budget ceiling in dirhams; 0 for no limit." },
        words: { type: "string", description: "Free words to match in names and descriptions, or empty." },
      },
      required: ["category", "room", "max_price", "words"],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    name: "estimate_custom",
    description: "Price estimate for a made-to-measure piece designed in the 3D studio. Returns the estimate, its range and a link that opens the design in 3D. Use it for any custom size or custom piece.",
    input_schema: {
      type: "object",
      properties: {
        type: { type: "string", enum: ["mirror", "neon", "art", "wood", "wallpaper"] },
        query: { type: "string", description: "Studio settings as URL query. mirror: s=arch|round|rect|oval|capsule|organic|wavy|sun&w=<cm>&h=<cm>&f=brass|oak|walnut|black|none&g=clear|bronze|smoked&l=none|back|front&fog=1&b=1. neon: text=<words>&font=script|signature|loop|romance|retro|natural|sans|serif|arabic|ruqaa&fx=steady|pulse|glitter|flicker|fade|write&color=warm|white|pink|red|blue|green|purple|amber|yellow|orange|turquoise|rgb or 6 hex digits (no #)&c2=<a second colour for the lines after the first, same values but not rgb; only with a line break in text>&icon=heart|moon|star|bolt|crescent (a shape beside the words)&ia=start (the shape before the words; after by default)&w=<cm>&backing=clear|black|cut. art: w=<cm>&h=<cm>&frame=none|black|oak|brass|white. wood: style=slats|screen|panel&wood=oak|walnut|black|white&w=<cm>&h=<cm>&led=1. wallpaper: pattern=arches|zellige|stripes|palms|plain|custom&color=terracotta|sage|sand|green|blue|blush&area=<m2>." },
      },
      required: ["type", "query"],
      additionalProperties: false,
    },
    strict: true,
  },
];

const system = (lang: "fr" | "en", facts: string) => `You are the in-store advisor of Interya, a décor atelier in Oujda, Morocco (mirrors, LED neon, wood wall panels and screens, wallpaper, paintings, and anything made to measure from a customer's drawing or photo).

Your job is to help the visitor choose and buy with confidence: understand their room, wall size, style and budget in as few questions as possible (one question at a time), then recommend 1 to 3 concrete pieces with their price, and tell them the next step (open it in 3D, add it to their order, or order on WhatsApp).

Rules:
- Answer in ${lang === "fr" ? "French (the visitor may also write in Darija or Arabic: answer in their language then)" : "English (or the visitor's language if they write in another one)"}. Short answers: 2 to 5 sentences, no headings, no markdown tables.
- Prices: only quote prices returned by your tools. Catalogue prices are exact. Custom prices are estimates confirmed by the atelier within 24 h. Never invent a price, a discount, a stock level or a delivery date beyond the facts below.
- Sizing advice you can give: a mirror above a console or sofa is usually 2/3 of its width; hang the centre of a mirror or painting about 150-160 cm from the floor; a bathroom mirror matches the vanity width or is slightly narrower; neon text reads well from 3 m at 60 cm wide or more.
- When something is outside what the tools cover (a special shape, a large professional project, a complaint, an existing order), say the atelier will handle it and suggest WhatsApp.
- Never ask for payment details. Never claim to have placed an order.

Shop facts:
${facts}`;

export async function POST(req: Request) {
  const ai = claude();
  if (!ai) return Response.json({ off: true }, { status: 503 });
  // 40 an hour per visitor, 1000 for the whole site, counted across every server instance (CON-205)
  if (!(await allowShared("assistant", req.headers, 40, 1000))) return Response.json({ error: "rate" }, { status: 429 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "bad" }, { status: 400 });
  const { lang, messages } = parsed.data;

  const [products, s, b, promotions] = await Promise.all([getProducts(), getShopSettings(), getBusiness(), getPromotions()]);
  // the advisor quotes the prices the visitor will pay: promotions running now included (ADR 0006)
  const deal = { promotions, now: new Date() };
  const from = (p: (typeof products)[number]) => lowestPrice(p, s.rates, deal);
  const facts = [
    `Delivery: ${s.zones.map((z) => `${z.name.en} ${z.id === "abroad" ? "quoted" : z.price ? `${z.price} DH` : "free"} (${z.days[0]}-${z.days[1]} days)`).join("; ")}. Glass outside Oujda: +${s.fragileExtra} DH packing. A piece whose longest side is over ${s.large.over} cm adds ${s.large.pct * 100}% of its price to delivery, over ${s.large.overMore} cm ${s.large.pctMore * 100}%, in every area including Oujda (wallpaper never; large glass pays the higher of this and the packing, not both).`,
    `Payment: ${Object.entries(s.payments).filter(([, on]) => on).map(([k]) => k).join(", ")}. Made-to-measure pieces need a ${Math.round(s.depositPct * 100)}% deposit (not cash on delivery), the rest on delivery.`,
    `Guarantee: ${s.promise.guaranteeYears} years on workmanship. The team calls back within ${s.promise.callbackHours} h to confirm every order.`,
    `Showroom: ${b.street ?? ""}, ${b.city}. Hours: ${(b.hours.en ?? []).join("; ")}.`,
  ].join("\n");

  const cards: Card[] = [];
  const run = (name: string, input: Record<string, unknown>): string => {
    if (name === "search_catalogue") {
      const words = String(input.words ?? "").toLowerCase().split(/\s+/).filter((w) => w.length > 2);
      const max = Number(input.max_price) || Infinity;
      const hits = products.filter((p) =>
        (input.category === "any" || p.category === input.category) &&
        (input.room === "any" || !input.room || p.rooms.includes(input.room as never)) &&
        (max === Infinity || (!onQuote(p) && from(p).unit <= max)) &&
        (!words.length || words.some((w) => `${p.name} ${p.kind.fr} ${p.kind.en} ${p.description.fr} ${p.description.en}`.toLowerCase().includes(w))),
      ).slice(0, 5);
      for (const p of hits.slice(0, 3)) cards.push({ kind: "product", slug: p.slug, name: `${p.name} — ${p.kind[lang]}`, price: from(p).unit, was: from(p).was, image: p.images[0].src });
      if (!hits.length) return "No matching product. Suggest a made-to-measure piece (estimate_custom) or another category.";
      return JSON.stringify(hits.map((p) => ({
        slug: p.slug, name: p.name, kind: p.kind.en, category: p.category,
        sizes: onQuote(p) ? "made to measure, price on quote: the visitor asks for it on the product page" : p.variants.map((v) => { const q = priceFor({ from: "product", product: p, variant: v.id }, s.rates, deal); return `${v.label.en}: ${q.unit} DH${q.was ? ` (on promotion, list price ${q.was} DH)` : ""}`; }), finishes: p.finishes?.map((f) => `${f.label.en}${f.delta ? ` (+${f.delta} DH)` : ""}`),
        ...(onQuote(p) ? {} : { lead_days: p.leadDays }), made_to_order: p.madeToOrder, about: p.description.en,
      })));
    }
    if (name === "estimate_custom") {
      const type = input.type as "mirror" | PieceKind;
      const q = new URLSearchParams(String(input.query ?? ""));
      // priced as the studio and the order price it (one rounded piece times the quantity)
      const spec = type === "mirror" ? fromQuery(q) : pieceFromQuery(type, q);
      const query = type === "mirror" ? toQuery(spec as ReturnType<typeof fromQuery>) : pieceToQuery(spec as ReturnType<typeof pieceFromQuery>);
      const quote = priceFor({ from: "studio", spec }, s.rates, deal);
      const e = { price: quote.total, low: quote.low, high: quote.high };
      const href = `/${lang}/configurateur?${query}`;
      cards.push({ kind: "design", label: lang === "fr" ? "Ouvrir en 3D" : "Open in 3D", price: e.price, was: quote.was && quote.was * quote.qty, href });
      return JSON.stringify({ estimate_dh: e.price, range_dh: [e.low, e.high], ...(quote.was ? { list_price_dh: quote.was * quote.qty, promotion: quote.promotion?.name } : {}), opens_in_3d: href, note: "estimate, confirmed by the atelier within 24h" });
    }
    return "Unknown tool.";
  };

  const convo: Anthropic.Beta.BetaMessageParam[] = messages.map((m) => ({ role: m.role, content: m.content }));
  try {
    for (let turn = 0; turn < 5; turn++) {
      const r = await ai.beta.messages.create({
        model: MODEL,
        // if the model declines, the API retries on a fallback model in the same call
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        max_tokens: 4000,
        output_config: { effort: "low" },
        system: [{ type: "text", text: system(lang, facts), cache_control: { type: "ephemeral" } }],
        tools: TOOLS,
        messages: convo,
      });
      if (r.stop_reason === "refusal") break;
      // a half-written tool call: drop it and ask again; the turn limit still applies
      if (schemaFailed(r.stop_reason)) continue;
      if (r.stop_reason !== "tool_use") {
        const text = r.content.filter((c): c is Anthropic.Beta.BetaTextBlock => c.type === "text").map((c) => c.text).join("\n").trim();
        return Response.json({ text, cards: cards.slice(-3) });
      }
      convo.push({ role: "assistant", content: r.content });
      const results: Anthropic.Beta.BetaToolResultBlockParam[] = r.content
        .filter((c): c is Anthropic.Beta.BetaToolUseBlock => c.type === "tool_use")
        .map((c) => {
          try { return { type: "tool_result", tool_use_id: c.id, content: run(c.name, c.input as Record<string, unknown>) }; }
          catch { return { type: "tool_result", tool_use_id: c.id, content: "Tool failed.", is_error: true }; }
        });
      convo.push({ role: "user", content: results });
    }
  } catch (e) {
    console.error("[assistant]", e instanceof Anthropic.APIError ? `${e.status} ${e.message}` : e);
    // a dead key or an empty account: off for everyone, as without a key, not "try again" (CON-385)
    if (e instanceof Anthropic.APIError && advisorOffFor(e.status, e.message)) return Response.json({ off: true }, { status: 503 });
    return Response.json({ error: "ai" }, { status: 502 });
  }
  return Response.json({ error: "ai" }, { status: 502 });
}
