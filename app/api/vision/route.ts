import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { MODEL, allow, claude, clientIp } from "@/lib/ai/claude";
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
 * storage is set up; the reading needs ANTHROPIC_API_KEY.
 */
export async function POST(req: Request) {
  if (!allow(`vision:${clientIp(req.headers)}`, 15)) return Response.json({ error: "rate" }, { status: 429 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("image");
  if (!(file instanceof File) || !TYPES.includes(file.type as (typeof TYPES)[number]) || file.size > MAX || file.size === 0) {
    return Response.json({ error: "file" }, { status: 400 });
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  const url = await keep(file, bytes);
  const ai = claude();
  if (!ai) return Response.json({ upload: url, reading: null, off: true });

  try {
    const r = await ai.messages.parse({
      model: MODEL,
      max_tokens: 4000,
      output_config: { effort: "low", format: zodOutputFormat(Reading) },
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: file.type as (typeof TYPES)[number], data: bytes.toString("base64") } },
          { type: "text", text: VISION_PROMPT },
        ],
      }],
    });
    const reading = r.stop_reason === "refusal" ? null : r.parsed_output;
    if (!reading) return Response.json({ upload: url, reading: null });
    // the studio link uses the stored picture, or the one kept in this browser
    const query = studioQuery(reading, url ?? "session");
    return Response.json({ upload: url, reading, query });
  } catch (e) {
    console.error("[vision]", e instanceof Anthropic.APIError ? `${e.status} ${e.message}` : e);
    return Response.json({ upload: url, reading: null, error: "ai" }, { status: 502 });
  }
}
