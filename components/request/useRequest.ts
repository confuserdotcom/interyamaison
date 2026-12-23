"use client";
import { track } from "@vercel/analytics";
import { capture } from "@/lib/analytics/send";
import { useEffect, useRef, useState } from "react";
import { sendRequest } from "@/app/actions/request";
import { tappedEarly } from "@/lib/earlyTaps";
import type { RequestInput } from "@/lib/requests/parse";

export type RequestState =
  | { phase: "idle" | "sending" | "uploading" }
  | { phase: "sent"; number: string | null }
  | { phase: "invalid"; fields: string[] }
  | { phase: "error"; kind: "rate" | "failed" | "upload" };

/** the order fields appear in, so focus goes to the first one to fix */
const ORDER = ["name", "phone", "contact", "email", "business", "message", "consent"];

/**
 * Sends a request to the atelier. When this site has no database yet ("off"),
 * or sending fails, `fallback` writes the e-mail for the visitor, as before.
 */
export function useRequest(form: React.RefObject<HTMLFormElement | null>) {
  const [state, setState] = useState<RequestState>({ phase: "idle" });
  const opened = useRef(0);
  // a form sent before React was ready is sent again right now (useEarlyTaps): counted from now it would look
  // like a robot, which the server drops while saying "sent". It was open since the page was.
  useEffect(() => { opened.current = form.current && tappedEarly(form.current) ? performance.timeOrigin : Date.now(); }, [form]);

  /**
   * `upload`, when given, runs first (sending the attached files) and returns
   * what to add to the request; null means it failed and nothing is sent.
   */
  async function send(input: Omit<RequestInput, "openMs">, fallback: () => void, upload?: () => Promise<Partial<RequestInput> | null>) {
    if (state.phase === "sending" || state.phase === "uploading") return;
    let extra: Partial<RequestInput> = {};
    if (upload) {
      setState({ phase: "uploading" });
      const got = await upload().catch(() => null);
      if (!got) { setState({ phase: "error", kind: "upload" }); return; }
      extra = got;
    }
    setState({ phase: "sending" });
    let r: Awaited<ReturnType<typeof sendRequest>>;
    try {
      r = await sendRequest({ ...input, ...extra, openMs: Date.now() - opened.current });
    } catch {
      r = { ok: false, error: "failed" };
    }
    if (r.ok) {
      track("request_sent", { source: String(input.source) });
      capture({ name: "request_sent", props: { source: String(input.source) } });
      setState({ phase: "sent", number: r.number });
      return;
    }
    if (r.error === "off") { setState({ phase: "idle" }); fallback(); return; }
    if (r.error === "invalid") {
      setState({ phase: "invalid", fields: r.fields });
      const first = ORDER.find((f) => r.fields.includes(f));
      const name = first === "contact" ? "phone" : first;
      // after React has drawn the messages, so the screen reader reads the field with its error
      requestAnimationFrame(() => (form.current?.querySelector(`[name="${name}"]`) as HTMLElement | null)?.focus());
      return;
    }
    setState({ phase: "error", kind: r.error });
    if (r.error === "failed") fallback();
  }

  const reset = () => { opened.current = Date.now(); setState({ phase: "idle" }); };
  const bad = (f: string) => state.phase === "invalid" && state.fields.includes(f);
  return { state, send, reset, bad };
}
