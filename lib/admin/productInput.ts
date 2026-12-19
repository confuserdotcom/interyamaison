import { z } from "zod";

/** What the product page may send (CON-170): the shape and sane lengths only. What the fields mean is checked by parseProduct. */
const line = z.string().max(300), long = z.string().max(5000), code = z.string().max(80);
const choice = z.object({ id: code, fr: line, en: line, swatch: line, delta: z.string().max(20), studio: z.string().max(80).nullable().optional() });
const pair = z.object({ fr: line, en: line });
const size = z.object({ id: code, fr: line, en: line, price: z.string().max(20), dimsFr: line, dimsEn: line });
const rulePair = z.object({ k: code, v: code });
const rule = z.object({ when: z.array(rulePair).max(20), not: z.array(rulePair).max(60), fr: line, en: line });
const image = z.object({
  src: z.string().max(2000), w: z.number().int().nonnegative().max(20_000), h: z.number().int().nonnegative().max(20_000), fr: line, en: line,
  shot: code, shows: z.array(rulePair).max(20), source: code, sha256: code, bytes: z.number().int().nonnegative().max(100_000_000), bg: code,
});
const group = z.object({ id: code, fr: line, en: line, studio: z.string().max(40), looks: z.boolean(), values: z.array(choice).max(60) });

export const productInput = z.object({
  id: z.uuid().optional(),
  version: z.number().int().nonnegative().optional(),
  confirmed: z.string().max(50_000).optional(),
  values: z.object({
    slug: line, name: line, category: code, kind_fr: line, kind_en: line, collection_fr: line, collection_en: line, description_fr: long, description_en: long,
    materials: z.array(pair).max(60), variants: z.array(size).max(60), finishes: z.array(choice).max(120), options: z.array(group).max(30),
    rules: z.array(rule).max(60), images: z.array(image).max(60), lead_min: z.string().max(20), lead_max: z.string().max(20),
    made_to_order: z.boolean(), fragile: z.boolean(), featured: z.boolean(), active: z.boolean(),
    rooms: z.array(code).max(30), position: z.string().max(20), config_type: code, config_query: long,
  }),
});
