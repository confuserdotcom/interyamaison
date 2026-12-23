"use client";
import { type ReactNode, useRef, useState, useSyncExternalStore } from "react";
import { useEarlyTaps } from "@/components/useEarlyTaps";

export const CONTACT_WAYS = ["pro", "commande"] as const;
type Way = (typeof CONTACT_WAYS)[number];

const never = () => () => {};
/** /contact?pour=commande opens on the second form, so an order page can link straight to it */
const asked = () => new URLSearchParams(window.location.search).get("pour");

/** who the contact page is for, as two choices; each opens its own form (CON-294) */
export function ContactChoice({ legend, ways, forms }: { legend: string; ways: Record<Way, { t: string; d: string }>; forms: Record<Way, ReactNode> }) {
  const fromLink = useSyncExternalStore(never, asked, () => null);
  const [picked, setPicked] = useState<Way | null>(null);
  const choice = useRef<HTMLFieldSetElement>(null);
  useEarlyTaps(choice);
  const way: Way = picked ?? (fromLink === "commande" ? "commande" : "pro");
  return (
    <div className="contact-choice" data-contact-way={way}>
      <fieldset ref={choice} data-early="">
        <legend className="sr-only">{legend}</legend>
        <div className="pay-cards">
          {CONTACT_WAYS.map((k) => (
            <label key={k} className="pay-card">
              <input type="radio" name="contact-way" value={k} checked={way === k} onChange={() => setPicked(k)} />
              <span><b>{ways[k].t}</b><i>{ways[k].d}</i></span>
            </label>
          ))}
        </div>
      </fieldset>
      {forms[way]}
    </div>
  );
}
