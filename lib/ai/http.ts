import "server-only";
import { AIError } from "./types";

/** statuses where waiting and trying again usually works */
const RETRY = new Set([408, 409, 425, 429, 500, 502, 503, 504, 529]);

/**
 * fetch with a time limit that returns parsed JSON, or throws an AIError that says whether
 * a retry may help. The provider's message is kept short: it ends up on the services page.
 */
export async function callJson<T = unknown>(service: string, url: string, init: RequestInit, timeoutMs = 60_000): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs), cache: "no-store" });
  } catch (e) {
    const timedOut = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    throw new AIError(service, timedOut ? "no answer in time" : `network: ${String(e).slice(0, 160)}`, true);
  }
  const text = await res.text();
  if (!res.ok) throw new AIError(service, `${res.status} ${detail(text)}`, RETRY.has(res.status));
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new AIError(service, "answer was not JSON", true);
  }
}

/** downloads an image (a reference photo, or a provider's result) */
export async function fetchPicture(service: string, url: string, timeoutMs = 60_000): Promise<{ bytes: Uint8Array; mime: string }> {
  let res: Response;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), cache: "no-store" });
  } catch {
    throw new AIError(service, "could not download the image", true);
  }
  if (!res.ok) throw new AIError(service, `image download ${res.status}`, RETRY.has(res.status));
  const mime = (res.headers.get("content-type") ?? "image/png").split(";")[0].trim();
  if (!mime.startsWith("image/")) throw new AIError(service, `not an image (${mime})`);
  return { bytes: new Uint8Array(await res.arrayBuffer()), mime };
}

/** the useful part of an error body: `error.message` when there is one */
function detail(body: string): string {
  try {
    const j = JSON.parse(body) as { error?: { message?: string } | string; detail?: unknown; message?: string };
    const m = typeof j.error === "string" ? j.error : j.error?.message ?? j.message ?? (typeof j.detail === "string" ? j.detail : JSON.stringify(j.detail ?? ""));
    return String(m).slice(0, 200);
  } catch {
    return body.slice(0, 200);
  }
}

export const toBase64 = (b: Uint8Array) => Buffer.from(b).toString("base64");
export const dataUrl = (p: { bytes: Uint8Array; mime: string }) => `data:${p.mime};base64,${toBase64(p.bytes)}`;
export const fromBase64 = (s: string) => new Uint8Array(Buffer.from(s, "base64"));
