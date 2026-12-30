import type { Locale } from "@/lib/site";
import { itemsOf } from "./items";
import { WORKS, type Wall } from "./options";
import { wallWords } from "./words";
import { holds, opens } from "./rules";

/** the most a request may hold (app/[lang]/leads.ts) */
export const MESSAGE_MAX = 1500;

/** every niche and drawer with its size and its place, so the atelier can cut from it */
export function itemWords(w: Wall, lang: Locale): string[] {
  const fr = lang === "fr";
  return itemsOf(w).map((i) => {
    const name = i.kind === "niche" ? (fr ? "niche" : "niche") : fr ? "tiroir" : "drawer";
    const more = [i.led ? "LED" : "", i.glass ? (fr ? "vitre" : "glass") : ""].filter(Boolean).join(" + ");
    return `${name} ${i.w} × ${i.h} cm${more ? ` ${fr ? "avec" : "with"} ${more}` : ""} (${fr ? `à ${i.x} cm du bord gauche, ${i.y} cm du sol` : `${i.x} cm from the left, ${i.y} cm from the floor`})`;
  });
}

/** the wall in one sentence, as the atelier receives it; `kept`: the mirrors already in the order */
export function wallText(w: Wall, lang: Locale, kept: string[] = []): string {
  const t = wallWords(lang), fr = lang === "fr";
  const low = (s: string) => s.charAt(0).toLocaleLowerCase(lang) + s.slice(1);
  // the initials MDF keep their capitals
  const mat = (s: string) => (s.startsWith("MDF") ? s : low(s));
  const withMirror = w.work === "entree" || w.work === "vasque";
  const fittings = w.storage.map((s) => low(t.storage[s])).join(", ");
  const unit = WORKS[w.work].unit;
  const parts = [
    t.works[w.work], low(t.rooms[w.room]), fr ? `${w.width} × ${w.height} cm` : `${w.width} × ${w.height} cm`,
    low(t.panels[w.panel]), mat(t.materials[w.material]), low(t.woods[w.wood]), ...(w.material === "fabric" || w.material === "solid" ? [] : [t.cores[w.core]]),
    ...(w.tv ? [fr ? `télé ${w.tv} pouces` : `${w.tv}-inch TV`] : []),
    ...(withMirror ? [w.mirror === "none" ? low(t.mirrors.none) : fr ? `miroir ${low(t.mirrors[w.mirror])}` : `${low(t.mirrors[w.mirror])} mirror`] : []),
    ...(unit ? [w.unit ? low(t.unit[w.work]!) : fr ? "sans meuble" : "no furniture"] : []),
    ...(fittings ? [`${fr ? "rangements" : "storage"} : ${fittings}`] : holds(w) && !WORKS[w.work].wall ? [fr ? "rangements à définir" : "storage to discuss"] : []),
    ...itemWords(w, lang),
    ...(opens(w) ? [`${fr ? "ouverture" : "opening"} : ${low(t.openings[w.opening])}`] : []),
    w.light.length ? `LED : ${w.light.map((l) => low(t.lights[l])).join(", ")}` : fr ? "sans LED" : "no LED",
  ].map((s) => (fr ? s : s.replace(" : ", ": ")));
  const body = fr ? `Bonjour Interya ! Je voudrais un prix pour ce projet : ${parts.join(" ; ")}.` : `Hello Interya! I would like a price for this project: ${parts.join("; ")}.`;
  const more = kept.length ? (fr ? ` J’ai déjà choisi : ${kept.join(", ")}.` : ` I have already chosen: ${kept.join(", ")}.`) : "";
  return (body + more).slice(0, MESSAGE_MAX);
}
