import { z } from "zod";

type Schema = { type?: string; const?: unknown; enum?: unknown[]; anyOf?: Schema[]; format?: string; properties?: Record<string, Schema>; items?: Schema; minItems?: number; minimum?: number; minLength?: number };

/**
 * An input with the shape a schema asks for, every field filled: what a model that means harm would send.
 * A field held to a rule JSON Schema cannot say (a known step, an invoice number) may still be refused.
 */
export function sampleOf(input: z.ZodType, id: string): unknown {
  const of = (s: Schema): unknown => {
    if (s.const !== undefined) return s.const;
    if (s.enum) return s.enum[0];
    if (s.anyOf) return of(s.anyOf[0]);
    if (s.type === "object") return Object.fromEntries(Object.entries(s.properties ?? {}).map(([k, v]) => [k, of(v)]));
    if (s.type === "array") return Array.from({ length: Math.max(1, s.minItems ?? 0) }, () => of(s.items ?? {}));
    if (s.type === "integer" || s.type === "number") return Math.max(1, s.minimum ?? 1);
    if (s.type === "boolean") return true;
    return s.format === "uuid" ? id : "x".repeat(Math.max(2, s.minLength ?? 0));
  };
  return of(z.toJSONSchema(input, { io: "input", unrepresentable: "any" }) as Schema);
}
