import { AIError, textAI } from "@/lib/ai";
import { allowShared } from "@/lib/ai/limit";
import { Reading, VISION_PROMPT, studioQuery } from "@/lib/ai/vision";
import { supabaseService } from "@/lib/supabase/service";

const TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
const MAX = 10 * 1024 * 1024;

/** keeps the customer's picture so the atelier sees it with the order; null when storage is not set up */
async function keep(file: File, bytes: Buffer): Promise<string | null> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const path = `${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${ext}`;
  const sb = supabaseService();
  const { error } = await sb.storage.from("uploads").upload(path, bytes, { contentType: file.type, upsert: false });
  if (error) { console.error("[vision] upload:", error.message); return null; }
  return sb.storage.from("uploads").getPublicUrl(path).data.publicUrl;
}

/**
 * "I have a photo": reads a customer's picture and answers with the piece it
 * shows and a studio link that rebuilds it. The picture is stored when
 * storage is set up; the reading needs a text AI key (any provider, see docs/ai.md).
 */
export async function POST(req: Request) {
  // 15 an hour per visitor, 200 for the whole site, counted across every server instance (CON-205)
  if (!(await allowShared("vision", req.headers, 15, 200))) return Response.json({ error: "rate" }, { status: 429 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("image");
  if (!(file instanceof File) || !TYPES.includes(file.type as (typeof TYPES)[number]) || file.size > MAX || file.size === 0) {
    return Response.json({ error: "file" }, { status: 400 });
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  const url = await keep(file, bytes);
  const ai = textAI();
  if (!ai) return Response.json({ upload: url, reading: null, off: true });

  try {
    const reading = await ai.json({ name: "reading", schema: Reading, prompt: VISION_PROMPT, images: [{ bytes: new Uint8Array(bytes), mime: file.type }], maxTokens: 4000 });
    // the studio link uses the stored picture, or the one kept in this browser
    const query = studioQuery(reading, url ?? "session");
    return Response.json({ upload: url, reading, query });
  } catch (e) {
    console.error("[vision]", e instanceof AIError ? e.message : e);
    // a refusal is an answer ("cannot read this"), not an outage
    if (e instanceof AIError && !e.retry) return Response.json({ upload: url, reading: null });
    return Response.json({ upload: url, reading: null, error: "ai" }, { status: 502 });
  }
}
