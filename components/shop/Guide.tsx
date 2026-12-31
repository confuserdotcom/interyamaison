"use client";
import Link from "@/components/site/Link";
import { Bath, BedDouble, Briefcase, Coffee, DoorOpen, Expand, Flame, type LucideIcon, Scissors, Sofa, Sparkles, Sun } from "lucide-react";
import { useRef, useState } from "react";
import { useEarlyTaps } from "@/components/useEarlyTaps";
import { track } from "@vercel/analytics";
import type { CategoryId } from "@/lib/shop/catalog";
import { guideWords } from "@/lib/shop/copy/guide";
import { shopWords } from "@/lib/shop/copy/shop";
import { Btn } from "@/components/site/Btn";
import { Pic } from "@/components/site/Pic";
import type { Locale } from "@/lib/site";
import type { PhasePrice } from "@/lib/shop/phasePrice";
import { PhasedPrice } from "./PhasedPrice";

export type GuideItem = { slug: string; name: string; kind: string; prices: PhasePrice[]; sizes: number; min: number; category: CategoryId; rooms: string[]; image: string; featured: boolean };

/** a picture for each room and wish, so a choice reads at a glance; budgets stay words */
const ICON: Record<string, LucideIcon> = {
  "salle-de-bain": Bath, entree: DoorOpen, salon: Sofa, chambre: BedDouble, bureau: Briefcase, "salon-de-coiffure": Scissors, commerces: Coffee,
  light: Sun, space: Expand, warm: Flame, statement: Sparkles,
};

/** what each wish leans towards */
const MOOD: Record<string, CategoryId[]> = {
  light: ["neons", "miroirs"],
  space: ["miroirs"],
  warm: ["bois", "tableaux"],
  statement: ["neons", "tableaux", "bois"],
};

export function score(it: GuideItem, room: string, mood: string, budget: number) {
  let n = 0;
  if (it.rooms.includes(room)) n += 3;
  const m = MOOD[mood] ?? [];
  if (m[0] === it.category) n += 3; else if (m.includes(it.category)) n += 2;
  // a piece on quote (0) neither fits nor breaks a budget
  if (!it.min) n += 0; else if (it.min <= budget) n += 2; else if (it.min <= budget * 1.25) n += 0.5; else n -= 3;
  if (it.featured) n += 0.5;
  return n;
}

export function Guide({ lang, items, rooms }: { lang: Locale; items: GuideItem[]; rooms: [string, string][] }) {
  const t = guideWords[lang];
  const [step, setStep] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  useEarlyTaps(box);
  const [room, setRoom] = useState("");
  const [mood, setMood] = useState("");
  const [budget, setBudget] = useState(0);
  const pick = (fn: () => void) => { fn(); setStep((s) => s + 1); };
  const picks = step === 3 ? [...items].sort((a, b) => score(b, room, mood, budget) - score(a, room, mood, budget)).slice(0, 3) : [];
  if (step === 3 && picks.length) track("guide_done", { room, mood, budget });

  const options: [string, string][][] = [rooms, t.moods, t.budgets];
  return (
    <div className="guide" ref={box} data-early="">
      {step < 3 ? (
        <fieldset className="guide-q" key={step}>
          <legend>
            <span className="guide-progress" role="progressbar" aria-valuemin={1} aria-valuemax={3} aria-valuenow={step + 1} aria-label={`${step + 1} / 3`}>
              <i style={{ width: `${((step + 1) / 3) * 100}%` }} />
            </span>
            <span className="tag">{`0${step + 1} / 03`}</span><span className="guide-title">{t.q[step]}</span></legend>
          <div className="guide-opts">
            {options[step].map(([v, l]) => {
              const I = step < 2 ? ICON[v] : undefined;
              return (
                <button key={v} type="button" className="guide-opt" onClick={() => pick(() => (step === 0 ? setRoom(v) : step === 1 ? setMood(v) : setBudget(Number(v))))}>
                  {I && <I className="guide-opt-icon" aria-hidden="true" strokeWidth={1.25} />}
                  <span>{l}</span>
                </button>
              );
            })}
          </div>
          {step > 0 && <Btn variant="text" className="guide-back" onClick={() => setStep((s) => s - 1)}>← {t.back}</Btn>}
        </fieldset>
      ) : (
        <div className="guide-results">
          <h2>{t.results}</h2>
          <div className="cgrid guide-grid">
            {picks.map((p) => (
              <Link key={p.slug} className="pcard" href={`/${lang}/produit/${p.slug}`}>
                <span className="pcard-img" data-light-pair="">
                  <Pic src={p.image} alt="" w={600} h={750} sizes="(min-width:1025px) 30vw, 50vw" />
                </span>
                <h3 className="pcard-name">{p.name}</h3>
                <span className="pcard-meta">{p.kind}<span className="pcard-dot"> · </span><span className="pcard-price"><PhasedPrice prices={p.prices} lang={lang} from={p.sizes > 1 ? shopWords[lang].from : undefined} /></span></span>
              </Link>
            ))}
          </div>
          <div className="row-links">
            <Btn variant="secondary" onClick={() => setStep(0)}>{t.restart}</Btn>
            <Btn variant="text" href={`/${lang}/creer`}>{shopWords[lang].customCta}</Btn>
          </div>
          <p className="note">{t.ask}</p>
        </div>
      )}
    </div>
  );
}
