"use client";
import { useActionState, useState } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Alert } from "@/app/admin/Alert";
import { useT } from "@/app/admin/Providers";
import { FormSection, SaveBar, metaLook, primaryLook } from "@/components/admin/ui";
import { cn } from "@/lib/admin/cn";
import { fr } from "@/lib/admin/i18n/core";
import { HERO_FILMS, type HeroFilmId } from "@/lib/heroFilm";
import { type FilmState, saveHeroFilm } from "./actions";

/** the words for each prepared film; a film added to lib/heroFilm.ts does not compile without its own */
const WORDS: Record<HeroFilmId, { name: string; about: string }> = {
  v7: { name: fr("Du chêne au miroir"), about: fr("21 secondes. Le bois, le mur en lattes, le néon qui s'allume, puis le miroir le soir.") },
  v5: { name: fr("Le premier film"), about: fr("25 secondes. La fabrication du miroir, étape par étape.") },
};
const FILMS = Object.keys(HERO_FILMS) as HeroFilmId[];

/** One card per film: watch it, then pick it. Only films prepared for the web are listed (ADR 0037). */
export function FilmForm({ current }: { current: HeroFilmId }) {
  const t = useT();
  const [state, action, pending] = useActionState<FilmState, FormData>(saveHeroFilm, {});
  const live = state.film ?? current;
  const [picked, setPicked] = useState(live);
  return (
    <form action={action} className="flex flex-col gap-4">
      <FormSection title={t("Le film en haut du site")} hint={t("Regardez les films, choisissez-en un, puis enregistrez. Vous pouvez revenir à l'autre quand vous voulez.")}>
        <fieldset className="grid min-w-0 gap-4 md:grid-cols-2">
          <legend className="sr-only">{t("Le film en haut du site")}</legend>
          {FILMS.map((id) => {
            const { wide, ownTall } = HERO_FILMS[id];
            return (
              <div
                key={id} data-film-card={id}
                className="flex min-w-0 flex-col overflow-hidden rounded-[var(--radius-container)] border border-[var(--color-border)] bg-[var(--color-background-card)] has-[input:checked]:border-[var(--color-accent)] has-[input:checked]:ring-1 has-[input:checked]:ring-[var(--color-accent)]"
              >
                {/* the player stays outside the label: pressing play must not pick the film */}
                <video controls muted loop playsInline preload="none" poster={wide.poster} width={wide.w} height={wide.h} aria-label={t("Voir le film « {name} »", { name: t(WORDS[id].name) })} className="block h-auto w-full bg-black">
                  <source src={wide.av1} type='video/mp4; codecs="av01.0.08M.10"' />
                  <source src={wide.h264} type="video/mp4" />
                </video>
                <label className="flex min-h-11 flex-1 cursor-pointer items-start gap-3 p-4 hover:bg-[var(--color-overlay-hover)]">
                  <input type="radio" name="film" value={id} checked={picked === id} onChange={() => setPicked(id)} aria-describedby={`film-${id}`} className="mt-0.5 size-4 shrink-0 accent-[var(--color-accent)]" />
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className="flex flex-wrap items-center gap-2 text-sm font-medium text-[var(--color-text-primary)]">
                      {t(WORDS[id].name)}
                      {live === id && <Badge variant="success" label={t("Sur le site")} />}
                    </span>
                    <span id={`film-${id}`} className={cn(metaLook, "flex flex-col gap-1")}>
                      <span>{t(WORDS[id].about)}</span>
                      {!ownTall && <span>{t("Sur téléphone, le premier film reste affiché : la version verticale de celui-ci n'est pas encore en ligne.")}</span>}
                    </span>
                  </span>
                </label>
              </div>
            );
          })}
        </fieldset>
      </FormSection>
      <SaveBar>
        {state.error ? <Alert kind="bad" className="sm:mr-auto">{state.error}</Alert>
          : state.ok && picked === live ? <Alert kind="ok" className="sm:mr-auto">{state.ok}</Alert>
          : <p className={`${metaLook} sm:mr-auto`} role="status">{picked === live ? t("Ce film est déjà sur le site.") : t("Le site change dès l'enregistrement.")}</p>}
        <button className={cn(primaryLook, "max-sm:w-full")} data-save disabled={pending || picked === live}>{pending ? t("Enregistrement…") : t("Mettre ce film sur le site")}</button>
      </SaveBar>
    </form>
  );
}
