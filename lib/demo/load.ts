// A realistic week at the atelier, built through the same database functions the screens use,
// so every status, number, step and stock move is the real one. Every client, supplier and
// material it makes is flagged demo, and `purge_demo()` removes all of it in one step.
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import { DEFAULT_SPEC, type MirrorSpec } from "@/lib/mirror";
import { reserveOrder } from "@/lib/stock/reserve";

type Sb = SupabaseClient<Database>;
type Line = { kind: "item" | "delivery" | "install" | "other"; label: string; detail?: string; qty: number; unit_c: number; design?: object };

const MAD = (n: number) => Math.round(n * 100);
const design = (s: Partial<MirrorSpec>) => ({ v: 1, query: "", spec: { ...DEFAULT_SPEC, ...s } });
/** demo phones and e-mails: a fixed block that no real client is expected to use, checked before loading */
const phone = (n: number) => `+2126999900${String(n).padStart(2, "0")}`;
const email = (slug: string) => `${slug}@demo.interya.example`;

const SUPPLIERS = [
  { key: "glass", name: "Miroiterie du Maghreb (démo)", phone: "", email: email("miroiterie"), lead_days: "5", note: "Verre et profilés, livre à Oujda le mardi." },
  { key: "led", name: "Lumière LED Maroc (démo)", phone: "", email: email("led"), lead_days: "10", note: "Rubans, transformateurs, pastilles anti-buée." },
] as const;

const MATERIALS: { name: string; kind: string; variant: string; unit: string; cost: number; min: number; hand: number; supplier: "glass" | "led" }[] = [
  { name: "Verre clair 5 mm", kind: "glass", variant: "clear", unit: "m2", cost: 180, min: 4, hand: 12, supplier: "glass" },
  { name: "Verre bronze 5 mm", kind: "glass", variant: "bronze", unit: "m2", cost: 260, min: 2, hand: 5, supplier: "glass" },
  { name: "Verre fumé 5 mm", kind: "glass", variant: "smoked", unit: "m2", cost: 280, min: 2, hand: 1.5, supplier: "glass" },
  { name: "Profilé laiton brossé", kind: "frame", variant: "brass", unit: "m", cost: 95, min: 10, hand: 24, supplier: "glass" },
  { name: "Profilé chêne massif", kind: "frame", variant: "oak", unit: "m", cost: 70, min: 8, hand: 14, supplier: "glass" },
  { name: "Profilé noir mat", kind: "frame", variant: "black", unit: "m", cost: 55, min: 8, hand: 26, supplier: "glass" },
  { name: "Ruban LED blanc chaud", kind: "led", variant: "", unit: "m", cost: 40, min: 10, hand: 30, supplier: "led" },
  { name: "Transformateur LED 24 V", kind: "driver", variant: "", unit: "piece", cost: 120, min: 3, hand: 6, supplier: "led" },
  { name: "Pastille anti-buée", kind: "antifog", variant: "", unit: "piece", cost: 90, min: 5, hand: 3, supplier: "led" },
  { name: "Fixation murale", kind: "mount", variant: "wall", unit: "piece", cost: 25, min: 10, hand: 40, supplier: "glass" },
  { name: "Pied de miroir", kind: "mount", variant: "floor", unit: "piece", cost: 150, min: 2, hand: 4, supplier: "glass" },
  { name: "Carton renforcé", kind: "packaging", variant: "", unit: "piece", cost: 30, min: 10, hand: 22, supplier: "glass" },
];

type Who = { n: number; name: string; slug: string; city: string; source: "configurator" | "contact" | "pro"; reply_by: "whatsapp" | "phone" | "email"; topic?: string; message?: string; design?: object };

const PEOPLE = {
  yasmine: { n: 1, name: "Yasmine El Idrissi", slug: "yasmine", city: "Oujda", source: "configurator", reply_by: "whatsapp",
    design: design({ room: "hall", shape: "arch", width: 80, height: 160, frame: "brass", glass: "clear" }) },
  karim: { n: 2, name: "Karim Bensaïd", slug: "karim", city: "Oujda", source: "configurator", reply_by: "whatsapp",
    design: design({ room: "bath", shape: "round", width: 70, height: 70, frame: "oak", glass: "clear", led: "back", antifog: true }) },
  hotel: { n: 3, name: "Hôtel Atlas Oujda", slug: "hotel-atlas", city: "Oujda", source: "pro", reply_by: "email",
    topic: "Six miroirs de chambre", message: "Bonjour, nous rénovons six chambres. Il nous faut six miroirs rectangulaires noirs, 60 × 90, livrés ensemble." },
  salma: { n: 4, name: "Salma Berrada", slug: "salma", city: "Berkane", source: "configurator", reply_by: "phone",
    design: design({ room: "bedroom", shape: "oval", width: 60, height: 120, frame: "brass", glass: "bronze" }) },
  omar: { n: 5, name: "Omar Tazi", slug: "omar", city: "Oujda", source: "contact", reply_by: "whatsapp",
    topic: "Miroir sur pied", message: "Salam, je cherche un grand miroir sur pied pour une chambre, cadre noir. Quel prix ?" },
  nadia: { n: 6, name: "Nadia Alaoui", slug: "nadia", city: "Nador", source: "configurator", reply_by: "whatsapp",
    design: design({ room: "living", shape: "sun", width: 90, height: 90, frame: "brass", glass: "clear" }) },
  mehdi: { n: 7, name: "Mehdi Chraïbi", slug: "mehdi", city: "Oujda", source: "contact", reply_by: "phone",
    topic: "Salle de bain", message: "Je voudrais un miroir anti-buée avec LED pour une salle de bain, mais je ne connais pas les mesures exactes. Vous pouvez passer ?" },
  leila: { n: 8, name: "Leïla Amrani", slug: "leila", city: "Oujda", source: "configurator", reply_by: "whatsapp",
    design: design({ room: "salon", shape: "organic", width: 70, height: 110, frame: "none", glass: "smoked" }) },
  cafe: { n: 9, name: "Café Riad Andalous", slug: "cafe-riad", city: "Oujda", source: "pro", reply_by: "email",
    topic: "Mur de miroirs", message: "Nous ouvrons un café en janvier et voulons un mur de miroirs arches, environ 4 m de large. Pouvez-vous nous faire une proposition ?" },
} satisfies Record<string, Who>;

const DELIVERY: Line = { kind: "delivery", label: "Livraison et pose à Oujda", qty: 1, unit_c: MAD(150) };

export type DemoResult = { ok: true; orders: string[] } | { ok: false; error: string };

/** load the demo; `sb` is the manager's own session, `svc` the service client (for public-form requests and dates) */
export async function loadDemo(sb: Sb, svc: Sb, me: { id: string }): Promise<DemoResult> {
  const fail = (step: string, e: { message?: string } | null | undefined): DemoResult => ({ ok: false, error: `${step} : ${e?.message ?? "inconnu"}` });
  const ids = { clients: [] as string[], suppliers: [] as string[], materials: [] as string[] };
  const mark = () => sb.rpc("mark_demo", { p_clients: ids.clients, p_suppliers: ids.suppliers, p_materials: ids.materials });

  // a real client with one of the demo phones or e-mails would be swept into the demo: refuse
  const all = Object.values(PEOPLE) as Who[];
  const { data: clash } = await svc.from("clients").select("id").or(
    `phone.in.(${all.map((p) => `"${phone(p.n)}"`).join(",")}),email.in.(${all.map((p) => `"${email(p.slug)}"`).join(",")})`).eq("demo", false).limit(1);
  if (clash?.length) return { ok: false, error: "Un client réel utilise un numéro ou une adresse de démo. Rien n'a été chargé." };

  // ---- stock: two suppliers, twelve materials (two under their minimum)
  const sup: Record<string, string> = {};
  for (const s of SUPPLIERS) {
    const { data, error } = await sb.rpc("save_supplier", {
      p_id: null as unknown as string, p_version: 0,
      p: { name: s.name, phone: s.phone, email: s.email, lead_days: s.lead_days, note: s.note, active: true } as never,
    });
    if (error || !data) return fail("fournisseur", error);
    sup[s.key] = data as string; ids.suppliers.push(data as string);
  }
  for (const m of MATERIALS) {
    const p = { name: m.name, kind: m.kind, variant: m.variant, unit: m.unit, cost_c: MAD(m.cost), supplier_id: sup[m.supplier], min_qty: m.min, on_hand: m.hand, note: "", active: true };
    let r = await sb.rpc("save_material", { p_id: null as unknown as string, p_version: 0, p: p as never });
    // the atelier already stocks this kind and variant for real: give the demo one a variant of its own,
    // so the configurator keeps matching the real material (demo orders then draw on real stock,
    // which purge_demo() puts back)
    if (r.error?.message === "material_taken") r = await sb.rpc("save_material", { p_id: null as unknown as string, p_version: 0, p: { ...p, name: `${m.name} (démo)`, variant: `demo-${m.variant}` } as never });
    if (r.error || !r.data) { await mark(); return fail("matériau", r.error); }
    ids.materials.push(r.data as string);
  }

  // ---- requests, as if sent from the website
  const req: Record<string, { id: string; client: string }> = {};
  for (const [key, w] of Object.entries(PEOPLE) as [string, Who][]) {
    const { data, error } = await svc.rpc("submit_request", {
      p: { source: w.source, name: w.name, phone: phone(w.n), email: email(w.slug), city: w.city, lang: "fr", reply_by: w.reply_by,
        topic: w.topic ?? "", message: w.message ?? "", design: w.design ?? null } as never,
    });
    const row = (data as { id: string }[] | null)?.[0];
    if (error || !row) { await mark(); return fail("demande", error); }
    const { data: r } = await svc.from("requests").select("client_id").eq("id", row.id).single();
    req[key] = { id: row.id, client: r!.client_id };
    ids.clients.push(r!.client_id);
  }
  // flag now, so a failure further on still leaves everything removable
  { const { error } = await mark(); if (error) return fail("marquage", error); }

  // ---- quotes and orders, through the real steps
  const quote = async (key: keyof typeof PEOPLE, lines: Line[]) => {
    const { data: number, error } = await sb.rpc("create_quote", { p_client: null as unknown as string, p_request: req[key].id, p_lines: lines as never });
    if (error || !number) throw new Error(`devis : ${error?.message}`);
    const { data: q } = await sb.from("quotes").select("id, version").eq("number", number as string).single();
    const { error: e2 } = await sb.rpc("save_quote", { p_id: q!.id, p_version: q!.version, p: { lines, lead_time: "2 à 3 semaines", deposit_pct: 50, note: "" } as never });
    if (e2) throw new Error(`devis : ${e2.message}`);
    return q!.id;
  };
  const send = async (id: string) => {
    const { data: q } = await sb.from("quotes").select("version").eq("id", id).single();
    const { error } = await sb.rpc("send_quote", { p_id: id, p_version: q!.version, p_channel: "whatsapp" });
    if (error) throw new Error(`envoi : ${error.message}`);
  };
  const accept = async (id: string) => {
    await send(id);
    const { data: q } = await sb.from("quotes").select("version").eq("id", id).single();
    const { data: number, error } = await sb.rpc("accept_quote", { p_id: id, p_version: q!.version });
    if (error || !number) throw new Error(`commande : ${error?.message}`);
    const { data: o } = await sb.from("orders").select("id, number, deposit_c, agreed_c").eq("number", number as string).single();
    await reserveOrder(sb, o!.id);
    return o!;
  };
  const pay = async (o: { id: string }, kind: "deposit" | "balance", method: "transfer" | "cash", amount: number, daysAgo: number) => {
    const on = new Date(Date.now() - daysAgo * 86_400_000).toISOString().slice(0, 10);
    const { error } = await sb.rpc("record_payment", { p_order: o.id, p_kind: kind, p_method: method, p_amount: amount, p_on: on, p_note: null as unknown as string });
    if (error) throw new Error(`paiement : ${error.message}`);
  };
  const tick = async (o: { id: string }, only?: string[]) => {
    const { data: steps } = await sb.from("production_steps").select("id, step").eq("order_id", o.id);
    for (const s of steps ?? []) {
      if (only && !only.includes(s.step)) continue;
      const { error } = await sb.rpc("tick_step", { p_step: s.id, p_done: true });
      if (error) throw new Error(`étape : ${error.message}`);
    }
  };
  const plan = async (o: { id: string }, inDays: number, slot: "morning" | "afternoon", address: string) => {
    const on = new Date(Date.now() + inDays * 86_400_000 + 3_600_000).toISOString().slice(0, 10);
    const { data, error } = await sb.rpc("save_delivery", {
      p_id: null as unknown as string, p_version: 0, p_order: o.id,
      p: { mode: "van", planned_on: on, slot, address, city: "Oujda", driver_id: me.id, install: true } as never,
    });
    if (error || !data) throw new Error(`livraison : ${error?.message}`);
    return data as string;
  };
  const item = (label: string, detail: string, price: number, d: object, qty = 1): Line => ({ kind: "item", label, detail, qty, unit_c: MAD(price), design: d });

  const orders: string[] = [];
  try {
    // Yasmine: delivered, fully paid
    const y = await accept(await quote("yasmine", [item("Miroir arche 80 × 160", "Laiton brossé, verre clair", 2400, PEOPLE.yasmine.design), DELIVERY]));
    await pay(y, "deposit", "transfer", y.deposit_c, 12);
    await tick(y);
    const yd = await plan(y, 0, "morning", "Boulevard Mohammed V, centre-ville");
    for (const to of ["out", "delivered"] as const) {
      const { error } = await sb.rpc("delivery_step", { p_id: yd, p_to: to, p_signed_by: null as unknown as string, p_signature: null as unknown as string });
      if (error) throw new Error(`livraison : ${error.message}`);
    }
    await pay(y, "balance", "cash", y.agreed_c - y.deposit_c, 0);
    orders.push(y.number);

    // Karim: made, ready, delivery planned tomorrow afternoon
    const k = await accept(await quote("karim", [item("Miroir rond 70 cm LED anti-buée", "Chêne massif, LED arrière, anti-buée", 2900, PEOPLE.karim.design), DELIVERY]));
    await pay(k, "deposit", "transfer", k.deposit_c, 8);
    await tick(k);
    await plan(k, 1, "afternoon", "Quartier Al Qods");
    orders.push(k.number);

    // Hôtel Atlas: six mirrors, glass cut, in production
    const hotelDesign = design({ room: "bedroom", shape: "rect", width: 60, height: 90, frame: "black", glass: "clear" });
    const h = await accept(await quote("hotel", [item("Miroir rectangulaire 60 × 90", "Cadre noir mat, verre clair", 1100, hotelDesign, 6), DELIVERY]));
    await pay(h, "deposit", "transfer", h.deposit_c, 5);
    await tick(h, ["cut"]);
    orders.push(h.number);

    // Salma: just accepted, deposit in, materials reserved
    const s = await accept(await quote("salma", [item("Miroir ovale 60 × 120", "Laiton brossé, verre bronze", 2100, PEOPLE.salma.design), { ...DELIVERY, label: "Livraison à Berkane", unit_c: MAD(250) }]));
    await pay(s, "deposit", "cash", s.deposit_c, 1);
    orders.push(s.number);

    // Omar: quote sent, waiting for an answer
    await send(await quote("omar", [item("Miroir sur pied 60 × 170", "Cadre noir mat, verre clair", 2600,
      design({ room: "bedroom", shape: "rect", width: 60, height: 170, frame: "black", glass: "clear", mount: "floor" })), DELIVERY]));

    // Nadia: a draft being prepared
    await quote("nadia", [item("Miroir soleil 90 cm", "Laiton brossé, verre clair", 3200, PEOPLE.nadia.design), { ...DELIVERY, label: "Livraison à Nador", unit_c: MAD(300) }]);

    // Mehdi: a measuring visit tomorrow morning
    const at = new Date(Date.now() + 86_400_000); at.setUTCHours(9, 0, 0, 0);
    const { error: ve } = await sb.rpc("save_appointment", {
      p_id: null as unknown as string, p_version: 0,
      p: { kind: "measure", request_id: req.mehdi.id, client_id: req.mehdi.client, starts_at: at.toISOString(), minutes: 45,
        address: "Route de Taza, Hay Al Hikma", city: "Oujda", staff_id: me.id, note: "Salle de bain à l'étage" } as never,
    });
    if (ve) throw new Error(`visite : ${ve.message}`);
  } catch (e) {
    return { ok: false, error: `${(e as Error).message}. Ce qui a été créé reste marqué démo : « Supprimer » l'enlève.` };
  }

  // spread the week out: requests arrived over the last days (newest still today)
  const ago: Record<string, number> = { yasmine: 14, karim: 10, hotel: 7, salma: 3, omar: 4, nadia: 2, mehdi: 1, leila: 0, cafe: 0 };
  for (const [key, days] of Object.entries(ago)) {
    if (!days) continue;
    const t = new Date(Date.now() - days * 86_400_000 - 3 * 3_600_000).toISOString();
    await svc.from("requests").update({ created_at: t }).eq("id", req[key].id);
  }
  return { ok: true, orders };
}
