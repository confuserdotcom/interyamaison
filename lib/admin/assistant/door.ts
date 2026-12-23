/**
 * What the assistant's address checks before it knows who is calling (CON-342): the page that asks is
 * ours, and the message is not huge. Pure, tested through the route in route.test.ts.
 */

/** 4,000 letters written as JSON escapes are 24,000 bytes; the rest of the message is short */
export const MAX_BODY = 32_000;

/**
 * Whether the request comes from a page of this site, with the rule Next.js uses for Server Actions.
 * The session cookie is `SameSite=Lax`, which already stops another site; this also stops another
 * address under the same domain. Browsers always send `Origin` with a POST; a program that sends none
 * has no visitor's cookie to abuse, and still has to sign in.
 */
export function fromHere(h: Headers): boolean {
  const origin = h.get("origin");
  if (origin === null) return true;
  const host = h.get("x-forwarded-host")?.split(",")[0].trim() || h.get("host");
  return URL.canParse(origin) && new URL(origin).host === host;
}

/** the body as JSON, null when it is not JSON; reading stops as soon as it is too long */
export async function readBody(req: Request): Promise<{ value: unknown; tooLong: boolean }> {
  const reader = req.body?.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  try {
    for (let r = await reader?.read(); r && !r.done; r = await reader!.read()) {
      size += r.value.byteLength;
      if (size > MAX_BODY) {
        await reader!.cancel();
        return { value: null, tooLong: true };
      }
      parts.push(r.value);
    }
    return { value: JSON.parse(Buffer.concat(parts).toString("utf8")), tooLong: false };
  } catch {
    return { value: null, tooLong: false };
  }
}
