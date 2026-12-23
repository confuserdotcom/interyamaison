"use client";
import { BottomSheet } from "@astryxdesign/core/BottomSheet";
import { Drawer } from "@astryxdesign/core/Drawer";
import { useMediaQuery } from "@astryxdesign/core/hooks";
import { ArrowLeft, ArrowUp, Camera, CircleHelp, History, ImagePlus, LoaderCircle, Plus, Square, X } from "lucide-react";
import Link from "next/link";
import { type FormEvent, useCallback, useEffect, useId, useRef, useState } from "react";
import { useT } from "@/app/admin/Providers";
import { chipLook, fieldLook, linkLook, metaLook, primaryLook, quietLook } from "@/components/admin/ui/looks";
import { useOnline } from "@/components/admin/ui/useOnline";
import { CHIPS } from "@/lib/admin/assistant/cards";
import { type Turn, bits, nextStep } from "@/lib/admin/assistant/panel";
import { MAX_PHOTOS, PHOTO_SIDE } from "@/lib/admin/assistant/photos";
import { cn } from "@/lib/admin/cn";
import { can } from "@/lib/admin/permissions/matrix";
import { formatDateTime } from "@/lib/admin/time";
import type { Role } from "@/lib/auth/access";
import { shrinkPhoto } from "@/lib/shrink";
import { type Past, pastConversations } from "./actions";
import { ToolPart } from "./Cards";
import { type Picked, useAssistant } from "./useAssistant";

/** after this long without a word, the panel says that it is still working */
const SLOW_MS = 8000;
const icon = cn(quietLook, "min-w-11 border-transparent px-0 md:min-w-9");

/**
 * The assistant (CON-335, ADR 0030): beside the page on a desk, so the page stays usable; a sheet
 * from the bottom on a phone. The rows are drawn from the tools' own data (Cards.tsx), and the
 * chips read them with no call to a model.
 */
export default function Panel({ open, role, onClose }: { open: boolean; role: Role; onClose: () => void }) {
  const t = useT();
  const phone = useMediaQuery("(max-width: 639px)", false);
  const online = useOnline();
  const a = useAssistant();
  const [past, setPast] = useState(false);
  const [text, setText] = useState("");
  const [photos, setPhotos] = useState<Picked[]>([]);
  const [note, setNote] = useState<string>();
  const field = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const hint = useId();

  // the newest words stay in sight, unless the person scrolled up to read
  const follow = useRef(true);
  useEffect(() => {
    const el = log.current;
    if (el && follow.current) el.scrollTop = el.scrollHeight;
  }, [a.turns]);
  useEffect(() => { if (open && !past) field.current?.focus({ preventScroll: true }); }, [open, past]);

  // a row's page is behind the sheet on a phone, so following it closes the sheet
  const go = phone ? onClose : undefined;
  const chips = CHIPS.filter((c) => can(role, c.cap));

  function send(e?: FormEvent) {
    e?.preventDefault();
    const words = text.trim();
    if (!words || a.busy || !online || a.over) return;
    follow.current = true;
    a.ask(words, photos);
    setText(""); setPhotos([]); setNote(undefined);
  }

  async function pick(files: FileList | null) {
    const chosen = [...(files ?? [])];
    const room = MAX_PHOTOS - photos.length;
    setNote(chosen.length > room ? t("{n} photos au plus par message.", { n: MAX_PHOTOS }) : undefined);
    for (const f of chosen.slice(0, room)) {
      const blob = await shrinkPhoto(f, PHOTO_SIDE).catch(() => null);
      if (!blob) { setNote(t("Cette image n'a pas pu être lue. Prenez la photo en JPEG ou PNG.")); continue; }
      setPhotos((all) => (all.length < MAX_PHOTOS ? [...all, { key: crypto.randomUUID(), blob, url: URL.createObjectURL(blob) }] : all));
    }
  }
  const drop = (p: Picked) => { URL.revokeObjectURL(p.url); setPhotos((all) => all.filter((x) => x.key !== p.key)); };

  const fresh = useCallback(() => { a.reset(); setPast(false); setNote(undefined); follow.current = true; field.current?.focus(); }, [a]);
  const close = (o: boolean) => { if (!o) onClose(); };

  const body = (
    // min-h-0 lets the log scroll while the field below stays in place
    <div className="flex h-full min-h-0 flex-col" data-assistant-panel>
      <header className="flex shrink-0 items-center gap-1 border-b border-[var(--color-border)] py-2 ps-4 pe-2">
        {past && <button type="button" className={cn(icon, "-ms-2")} aria-label={t("Retour à la conversation")} onClick={() => setPast(false)} data-assistant-back><ArrowLeft aria-hidden="true" size={18} strokeWidth={1.75} /></button>}
        <h2 className="min-w-0 flex-1 truncate text-[1.0625rem] font-semibold">{past ? t("Conversations passées") : t("Assistant")}</h2>
        {!past && <Link href="/admin/aide/assistant" onClick={go} className={icon} aria-label={t("Aide sur l'assistant")} title={t("Aide sur l'assistant")} data-assistant-help><CircleHelp aria-hidden="true" size={18} strokeWidth={1.75} /></Link>}
        {!past && <button type="button" className={icon} aria-label={t("Conversations passées")} title={t("Conversations passées")} onClick={() => setPast(true)} data-assistant-past><History aria-hidden="true" size={18} strokeWidth={1.75} /></button>}
        <button type="button" className={icon} aria-label={t("Nouvelle conversation")} title={t("Nouvelle conversation")} onClick={fresh} data-assistant-new><Plus aria-hidden="true" size={18} strokeWidth={1.75} /></button>
        <button type="button" className={icon} aria-label={t("Fermer")} title={t("Fermer")} onClick={onClose} data-assistant-close><X aria-hidden="true" size={18} strokeWidth={1.75} /></button>
      </header>

      {past ? <PastList onOpen={async (id) => { const e = await a.load(id); if (!e) { follow.current = true; setPast(false); } return e; }} /> : (
        <>
          {/* relative: the words only a screen reader hears are placed absolutely, and without it they stretch the sheet, which then scrolls the question out of place */}
          <div
            ref={log} role="log" aria-label={t("Conversation")} aria-busy={a.busy} tabIndex={0} data-assistant-log
            className="relative flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain p-4 focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-accent)]"
            onScroll={(e) => { const el = e.currentTarget; follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}
          >
            {a.turns.length === 0 && (
              <div className="my-auto flex flex-col gap-1 text-center" data-assistant-empty>
                <p className="text-sm font-semibold">{t("Que voulez-vous savoir ?")}</p>
                <p className={metaLook}>{t("Une commande, un client, un devis, le stock… L'assistant cherche dans l'admin et vous montre les fiches. Il ne change rien.")}</p>
              </div>
            )}
            {a.turns.map((turn) => (
              <TurnView key={turn.key} turn={turn} go={go} busy={a.busy} online={online} last={turn === a.turns.at(-1)}
                onRetry={() => { follow.current = true; a.retry(turn); }} onNew={fresh} onReload={() => void a.reload()} />
            ))}
          </div>

          <div className="shrink-0 border-t border-[var(--color-border)] bg-[var(--color-background-surface)] px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {!online && <p role="status" className="px-1 pb-2 text-sm text-[var(--color-text-secondary)]" data-assistant-offline>{t("Hors ligne. L'assistant reprendra à la reconnexion.")}</p>}
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2 [scrollbar-width:none]" role="group" aria-label={t("Raccourcis")}>
              {chips.map((c) => (
                <button key={c.id} type="button" className={cn(chipLook(false), "disabled:opacity-50")} disabled={!online || a.busy} data-assistant-chip={c.id}
                  onClick={() => { follow.current = true; void a.show(c.id, c.label, c.tool, c.input); }}>{t(c.label)}</button>
              ))}
            </div>
            {a.over ? (
              <div className="flex flex-wrap items-center justify-between gap-2" data-assistant-over>
                <p className={metaLook}>{t("Cette conversation est terminée.")}</p>
                <button type="button" className={primaryLook} onClick={fresh}>{t("Nouvelle conversation")}</button>
              </div>
            ) : (
              <form onSubmit={send} className="flex flex-col gap-2">
                {photos.length > 0 && (
                  <>
                    <ul className="m-0 flex list-none gap-2 p-0" data-assistant-photos={photos.length}>
                      {photos.map((p, i) => (
                        <li key={p.key} className="relative">
                          {/* a blob in this browser: next/image cannot load it */}
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={p.url} alt={t("Photo {n}", { n: i + 1 })} className="size-16 rounded-[var(--radius-element)] border border-[var(--color-border)] object-cover" />
                          {/* the button is the whole picture's size, so a thumb cannot miss it */}
                          <button type="button" className="absolute inset-0 flex items-start justify-end rounded-[var(--radius-element)] p-0.5 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-[var(--color-accent)]" aria-label={t("Retirer la photo {n}", { n: i + 1 })} onClick={() => drop(p)} data-assistant-photo-remove>
                            <span className="rounded-full bg-[var(--color-background-surface)] p-0.5 shadow"><X aria-hidden="true" size={14} /></span>
                          </button>
                        </li>
                      ))}
                    </ul>
                    <p className={metaLook} data-assistant-photo-note>{t("Les photos sont gardées avec la conversation. L'assistant ne sait pas encore les lire.")}</p>
                  </>
                )}
                {note && <p role="alert" className="text-sm text-[var(--color-text-error)]" data-assistant-note>{note}</p>}
                <div className="flex items-end gap-1.5">
                  {phone && <PhotoButton label={t("Prendre une photo")} camera onPick={pick} disabled={photos.length >= MAX_PHOTOS} />}
                  <PhotoButton label={t("Ajouter une photo")} onPick={pick} disabled={photos.length >= MAX_PHOTOS} />
                  <textarea
                    ref={field} value={text} onChange={(e) => setText(e.target.value)} rows={1} maxLength={4000} data-assistant-field
                    aria-label={t("Votre question")} placeholder={t("Votre question")} enterKeyHint="send" aria-describedby={phone ? undefined : hint}
                    className={cn(fieldLook, "max-h-40 min-w-0 flex-1 resize-none py-2.5 [field-sizing:content] md:py-2")}
                    // Enter sends, Shift+Enter starts a line; not while an accent or a word is being composed
                    onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) send(e); }}
                  />
                  {a.busy ? (
                    <button type="button" className={cn(primaryLook, "min-w-11 px-0 md:min-w-9")} aria-label={t("Arrêter")} title={t("Arrêter")} onClick={() => { a.stop(); field.current?.focus(); }} data-assistant-stop><Square aria-hidden="true" size={14} fill="currentColor" /></button>
                  ) : (
                    <button type="submit" className={cn(primaryLook, "min-w-11 px-0 md:min-w-9")} aria-label={t("Envoyer")} title={t("Envoyer")} disabled={!text.trim() || !online} data-assistant-send><ArrowUp aria-hidden="true" size={18} strokeWidth={2} /></button>
                  )}
                </div>
                {!phone && <p id={hint} className="text-[0.8125rem] text-[var(--color-text-secondary)]">{t("Entrée envoie, Maj + Entrée va à la ligne.")}</p>}
              </form>
            )}
          </div>
        </>
      )}
    </div>
  );

  return phone ? (
    <BottomSheet isOpen={open} onOpenChange={close} label={t("Assistant")} purpose="info" height="tall" padding={0}>{body}</BottomSheet>
  ) : (
    <Drawer isOpen={open} onOpenChange={close} label={t("Assistant")} hasScrim={false} width={440} padding={0}>{body}</Drawer>
  );
}

function PhotoButton({ label, camera, onPick, disabled }: { label: string; camera?: boolean; onPick: (f: FileList | null) => void; disabled: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const I = camera ? Camera : ImagePlus;
  return (
    <>
      <button type="button" className={icon} aria-label={label} title={label} disabled={disabled} onClick={() => input.current?.click()} data-assistant-photo={camera ? "camera" : "library"}><I aria-hidden="true" size={18} strokeWidth={1.75} /></button>
      <input ref={input} type="file" accept="image/*" multiple={!camera} capture={camera ? "environment" : undefined} hidden tabIndex={-1} aria-hidden="true" data-assistant-file={camera ? "camera" : "library"}
        onChange={(e) => { onPick(e.target.files); e.target.value = ""; }} />
    </>
  );
}

/** the assistant's words: plain text, **bold** and links to the admin's own pages */
function Words({ text, go }: { text: string; go?: () => void }) {
  return (
    <p className="text-sm leading-relaxed break-words whitespace-pre-wrap" data-assistant-words>
      {bits(text).map((b, i) => (b.type === "bold" ? <strong key={i} className="font-semibold">{b.text}</strong> : b.type === "link" ? <Link key={i} href={b.text} onClick={go} className={linkLook}>{b.text}</Link> : b.text))}
    </p>
  );
}

function TurnView({ turn, go, busy, online, last, onRetry, onNew, onReload }: {
  turn: Turn; go?: () => void; busy: boolean; online: boolean; last: boolean; onRetry: () => void; onNew: () => void; onReload: () => void;
}) {
  const t = useT();
  const tail = turn.parts.at(-1);
  const quiet = turn.state === "waiting" && !(tail?.type === "tool" && tail.state === "running");
  // starts again with every word that arrives
  const [slow, setSlow] = useState<Turn | null>(null);
  useEffect(() => {
    if (turn.state !== "waiting") return;
    const timer = setTimeout(() => setSlow(turn), SLOW_MS);
    return () => clearTimeout(timer);
  }, [turn]);
  const slowLine = useRef<HTMLParagraphElement>(null);
  // it comes with no new word, so nothing else would bring it into sight
  useEffect(() => { if (slow) slowLine.current?.scrollIntoView({ block: "nearest" }); }, [slow]);
  const next = turn.stop ? nextStep(turn.stop.reason) : turn.state === "stopped" ? "retry" : null;
  const act = cn(quietLook, "self-start");
  return (
    <article className="flex flex-col gap-3" data-assistant-turn={turn.state}>
      {(turn.text ?? turn.label) && (
        <div className="flex max-w-[85%] flex-col items-end gap-1.5 self-end">
          <span className="sr-only">{t("Vous")}</span>
          {turn.photos.length > 0 && (
            <ul className="m-0 flex list-none flex-wrap justify-end gap-1.5 p-0">
              {turn.photos.map((p, i) => (
                // a signed link or a blob, both short-lived: next/image would only cache a dead address
                // eslint-disable-next-line @next/next/no-img-element
                <li key={p.id}><img src={p.url} alt={t("Photo {n}", { n: i + 1 })} className="size-20 rounded-[var(--radius-element)] border border-[var(--color-border)] object-cover" data-assistant-sent-photo /></li>
              ))}
            </ul>
          )}
          <p className="rounded-[var(--radius-container)] bg-[var(--color-background-muted)] px-3 py-2 text-sm break-words whitespace-pre-wrap" data-assistant-mine>{turn.text ?? t(turn.label!)}</p>
        </div>
      )}
      {turn.parts.map((p, i) => (p.type === "text" ? <Words key={i} text={p.text} go={go} /> : <ToolPart key={p.id} part={p} onGo={go} />))}
      {quiet && <p className={cn(metaLook, "flex items-center gap-2")} data-assistant-thinking><LoaderCircle aria-hidden="true" size={14} className="animate-spin motion-reduce:animate-none" />{t("L'assistant réfléchit…")}</p>}
      {slow === turn && turn.state === "waiting" && <p ref={slowLine} className={metaLook} data-assistant-slow>{t("C'est plus long que d'habitude. Vous pouvez attendre ou arrêter.")}</p>}
      {turn.state === "stopped" && <p className={metaLook} data-assistant-stopped>{t("Arrêté.")}</p>}
      {turn.stop && <p role="alert" className={cn("rounded-[var(--radius-container)] border border-[var(--color-border)] px-3 py-2.5 text-sm", next === "retry" && "border-[var(--color-border-error)]")} data-assistant-card="stop" data-reason={turn.stop.reason}>{t(turn.stop.message)}</p>}
      {last && !busy && turn.text !== null && next && (
        next === "retry" ? <button type="button" className={act} disabled={!online} onClick={onRetry} data-assistant-retry>{t("Réessayer")}</button>
          : next === "new" ? <button type="button" className={act} onClick={onNew}>{t("Nouvelle conversation")}</button>
            : next === "reload" ? <button type="button" className={act} onClick={onReload}>{t("Recharger la conversation")}</button>
              // a full page load: the session itself is what changes
              : <a className={act} href={next === "login" ? "/admin/login" : next === "code" ? "/admin/mfa" : "/admin/mfa/setup"}>{next === "login" ? t("Se reconnecter") : t("Continuer")}</a>
      )}
    </article>
  );
}

function PastList({ onOpen }: { onOpen: (id: string) => Promise<string | null> }) {
  const t = useT();
  const [list, setList] = useState<Past[] | null>(null);
  const [error, setError] = useState<string>();
  const [opening, setOpening] = useState<string>();
  const [asked, setAsked] = useState(0);
  useEffect(() => {
    let live = true;
    pastConversations().catch(() => ({ error: "La connexion a coupé. Réessayez." }) as Awaited<ReturnType<typeof pastConversations>>)
      .then((r) => { if (live) { setList(r.list ?? null); setError(r.error); } });
    return () => { live = false; };
  }, [asked]);
  return (
    <div className="relative min-h-0 flex-1 overflow-y-auto p-2" data-assistant-history aria-busy={!list && !error}>
      {error && (
        <div className="flex flex-col items-start gap-2 p-2">
          <p role="alert" className="text-sm text-[var(--color-text-error)]">{t(error)}</p>
          {!list && <button type="button" className={quietLook} onClick={() => { setError(undefined); setAsked((n) => n + 1); }}>{t("Réessayer")}</button>}
        </div>
      )}
      {!list && !error && <p className={cn(metaLook, "flex items-center gap-2 p-2")}><LoaderCircle aria-hidden="true" size={14} className="animate-spin motion-reduce:animate-none" />{t("Lecture en cours…")}</p>}
      {list?.length === 0 && <p className={cn(metaLook, "p-2")} data-assistant-no-past>{t("Vos conversations apparaîtront ici. Vous seul les voyez.")}</p>}
      {!!list?.length && (
        <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
          {list.map((c) => (
            <li key={c.id}>
              <button type="button" disabled={!!opening} aria-busy={opening === c.id} data-assistant-conversation={c.id}
                onClick={async () => { setOpening(c.id); setError(undefined); const e = await onOpen(c.id); if (e) { setError(e); setOpening(undefined); } }}
                className="flex min-h-14 w-full flex-col items-start justify-center gap-0.5 rounded-[var(--radius-element)] px-2 py-2 text-start hover:bg-[var(--color-overlay-hover)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-[var(--color-accent)] disabled:opacity-60">
                <span className="line-clamp-2 text-sm font-medium break-words">{c.title}</span>
                <span className={cn(metaLook, "tabular-nums")}>{formatDateTime(c.at)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
