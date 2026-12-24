"use client";
import { useState } from "react";
import { NEON_FAMILY } from "@/components/neon/faces";
import type { Locale } from "@/lib/site";

const MAX = 16;

/** Write a word, see it in light, open it in the studio with its price. A plain form: it works before the scripts do. */
export function NeonBand({ lang, words: t }: { lang: Locale; words: { h2: string; label: string; start: string; cta: string } }) {
  const [word, setWord] = useState(t.start);
  return (
    <section className="neon-band" aria-labelledby="neon-h">
      <form className="wrap" action={`/${lang}/configurateur`} method="get">
        <h2 id="neon-h">{t.h2}</h2>
        <input type="hidden" name="type" value="neon" />
        <input type="hidden" name="font" value="script" />
        {/* a field cuts its text to its own box, glow included: the light is drawn beside it, the field lies clear on top */}
        <div className="neon-word" style={{ fontFamily: NEON_FAMILY.script, "--n": Math.max(5, word.length) } as React.CSSProperties}>
          <span aria-hidden="true">{word}</span>
          <input name="text" value={word} maxLength={MAX} required aria-label={t.label} autoComplete="off" spellCheck={false} onChange={(e) => setWord(e.target.value)} />
        </div>
        <button className="btn" type="submit">{t.cta}</button>
      </form>
    </section>
  );
}
