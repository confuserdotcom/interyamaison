import { dateFormat } from "@/lib/intl";
import { notFound } from "next/navigation";
import { TZ } from "@/lib/admin/time";
import { whatsappLink } from "@/lib/business";
import { getBusiness } from "@/lib/businessFacts";
import type { MirrorSpec } from "@/lib/mirror";
import { formatMAD } from "@/lib/money";
import { cmiConfig } from "@/lib/payments/cmi";
import { viewLinks } from "@/lib/server/privileged/workFiles";
import { reviewPhotosReady } from "@/lib/server/privileged/reviewPhotos";
import { type Line, lineTotal, totals } from "@/lib/quotes/lines";
import { designPicture, designRows } from "@/lib/requests/design";
import { supabasePublic } from "@/lib/supabase/public";
import { clientMoney, clientStages } from "@/lib/track/stages";
import { TRACK_WORDS, trackLang } from "@/lib/track/words";
import { AcceptQuote, GalleryAnswer, PayButton, Refresh, ReviewForm } from "./TrackButtons";

type View = {
  state: "open" | "expired";
  lang: string;
  number?: string;
  name: string;
  request: { number: string; at: string; design: { v: number; spec?: MirrorSpec } | null } | null;
  quote: {
    id: string; number: string; status: string; total_c: number; deposit_pct: number; valid_until: string | null; expired: boolean;
    lead_time: string | null; note: string | null; sent_at: string | null; decided_at: string | null; lines: Line[];
  } | null;
  order: {
    number: string; status: string; agreed_c: number; deposit_c: number; paid_c: number; due_on: string | null; lead_time: string | null; at: string;
    steps: { to: string; at: string }[]; payments: { kind: string; method: string; amount_c: number; on: string }[]; pay_link: string | null;
    work?: { label: string; qty: number; steps: { step: string; done_at: string | null }[] }[];
    photos?: { path: string; step: string | null; delivery?: boolean; at: string }[];
    deliveries?: {
      mode: "van" | "courier"; status: "planned" | "out" | "delivered"; planned_on: string | null; slot: string | null; city: string | null;
      install: boolean; courier: string | null; tracking: string | null; tracking_url: string | null; out_at: string | null; delivered_at: string | null;
    }[];
  } | null;
  can_review?: boolean;
  gallery?: { ok: boolean | null };
  review?: { stars: number; text: string | null; publish: boolean; status: "new" | "approved" | "hidden"; reply: string | null; at: string; photo?: boolean } | null;
};

const day = (lang: string, iso: string) =>
  dateFormat(lang, { day: "numeric", month: "long", year: "numeric", timeZone: TZ }).format(new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso));
const short = (lang: string, iso: string) =>
  dateFormat(lang, { day: "numeric", month: "short", timeZone: TZ }).format(new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso));

/** the client's private page: where their mirror stands, the quote, what is paid */
export default async function TrackPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ ok?: string }> }) {
  const { token } = await params;
  const { ok } = await searchParams;
  if (!/^[0-9a-f]{64}$/.test(token)) notFound();
  const sb = supabasePublic();
  if (!sb) notFound();
  const { data } = await sb.rpc("client_view", { p_token: token });
  const v = data as View | null;
  if (!v) notFound();
  const lang = trackLang(v.lang);
  const w = TRACK_WORDS[lang];
  const b = await getBusiness();
  const ref = v.order?.number ?? v.number ?? v.request?.number ?? v.quote?.number ?? "";
  const wa = whatsappLink(b, w.waText(ref));
  const tel = b.phones[0]?.replace(/[^\d+]/g, "");

  const contact = (
    <section className="track-card" aria-labelledby="h-contact">
      <h2 id="h-contact">{w.contact}</h2>
      <div className="track-actions">
        {wa && <a className="btn btn-line" href={wa} data-track-wa>{w.whatsapp}</a>}
        {tel && <a className="btn btn-line" href={`tel:${tel}`}>{w.call}</a>}
      </div>
    </section>
  );

  if (v.state === "expired") {
    return (
      <main id="main" className="track" lang={lang} data-track-state="expired">
        <header className="track-head"><p className="brand">{b.name}</p><h1>{w.number(ref)}</h1></header>
        <p className="track-status track-status-bad" role="status">{w.closed}</p>
        {contact}
      </main>
    );
  }

  const st = clientStages(v);
  const q = v.quote, o = v.order;
  const t = q ? totals(q.lines, q.deposit_pct) : null;
  const money = o ? clientMoney(o) : null;
  const cmi = !!cmiConfig();
  const spec = v.request?.design?.spec ?? (q?.lines.find((l) => (l.design as { spec?: MirrorSpec } | null)?.spec)?.design as { spec?: MirrorSpec } | undefined)?.spec;
  const pic = spec ? designPicture(spec) : null;
  const canAccept = q?.status === "sent" && !q.expired && !o;
  const shots = o && !(o.status === "cancelled") ? o.photos ?? [] : [];
  const urls = await viewLinks(shots.map((p) => p.path));
  const trips = o && !st.cancelled ? o.deliveries ?? [] : [];

  return (
    <main id="main" className="track" lang={lang} data-track-state="open" data-track-stage={st.current}>
      <Refresh />
      <header className="track-head">
        <p className="brand">{b.name}</p>
        <h1>{w.hello(v.name)}</h1>
        <p className="track-ref">{w.number(ref)}</p>
      </header>

      {ok === "accepte" && o && <p className="track-status" role="status" data-track-ok>{w.accepted(day(lang, q?.decided_at ?? o.at))}</p>}

      <section className="track-card track-now" aria-labelledby="h-now">
        <h2 id="h-now">{w.now}</h2>
        <p className="track-stage" data-track-current>{w.stages[st.current]}</p>
        {st.onHold && <p className="track-status track-status-wait" role="status">{w.onHold}</p>}
        {st.cancelled && <p className="track-status track-status-bad" role="status" data-track-cancelled>{w.cancelled}</p>}
        {o?.due_on && !st.cancelled && st.current !== "delivered" && <p className="track-meta">{w.due} : <strong>{day(lang, o.due_on)}</strong></p>}
        <ol className="track-steps" aria-label={w.steps}>
          {st.rows.map((r) => (
            <li key={r.stage} className={r.current ? "is-now" : r.done ? "is-done" : undefined} aria-current={r.current ? "step" : undefined} data-step={r.stage}>
              <span className="track-dot" aria-hidden="true" />
              <span className="track-step-name">{w.stages[r.stage]}</span>
              {r.at && <time dateTime={r.at}>{short(lang, r.at)}</time>}
            </li>
          ))}
        </ol>
      </section>

      {o && !st.cancelled && (o.work ?? []).some((i) => i.steps.length > 0) && (
        <section className="track-card" aria-labelledby="h-work" data-track-work>
          <h2 id="h-work">{w.work}</h2>
          {o.work!.filter((i) => i.steps.length > 0).map((i, n) => {
            const done = i.steps.filter((s) => s.done_at).length;
            return (
              <div key={n} className="track-work">
                <p className="track-line-head"><span>{i.label}{i.qty > 1 ? ` × ${i.qty}` : ""}</span><span className="track-meta">{w.workDone(done, i.steps.length)}</span></p>
                <ul className="track-chips">
                  {i.steps.map((s) => (
                    <li key={s.step} className={s.done_at ? "is-done" : undefined} data-work-step={s.step} data-done={s.done_at ? "1" : "0"}>
                      <span className="track-chip-dot" aria-hidden="true" />
                      {w.workSteps[s.step] ?? s.step}
                      {s.done_at && <time dateTime={s.done_at}>{short(lang, s.done_at)}</time>}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </section>
      )}

      {trips.length > 0 && (
        <section className="track-card" aria-labelledby="h-delivery" data-track-delivery={trips.length}>
          <h2 id="h-delivery">{w.delivery}</h2>
          <ul className="track-trips">
            {trips.map((d, i) => {
              const when = d.delivered_at ?? d.planned_on;
              return (
                <li key={i} data-trip={d.status}>
                  <p className="track-line-head">
                    <span>
                      {d.mode === "van" ? w.byVan : w.byCourier(d.courier ?? "")}
                      {d.mode === "van" && d.install ? `, ${w.withInstall}` : ""}
                    </span>
                    <span className="track-meta">{w.deliveryState[d.status]}</span>
                  </p>
                  {(when || d.slot || d.city) && (
                    <p className="track-meta">
                      {[when && w.deliveryOn(day(lang, when)), d.status !== "delivered" && d.slot && w.slots[d.slot], d.city].filter(Boolean).join(", ")}
                    </p>
                  )}
                  {d.tracking && <p className="track-meta">{w.tracking(d.tracking)}</p>}
                  {d.tracking_url && d.status !== "delivered" && (
                    <a className="btn btn-line" href={d.tracking_url} target="_blank" rel="noopener noreferrer" data-track-parcel>{w.trackParcel}</a>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {shots.some((p) => urls.has(p.path)) && (
        <section className="track-card" aria-labelledby="h-photos" data-track-photos={shots.length}>
          <h2 id="h-photos">{w.photos}</h2>
          <ul className="track-photos">
            {shots.filter((p) => urls.has(p.path)).map((p) => (
              <li key={p.path}>
                {/* eslint-disable-next-line @next/next/no-img-element -- a short-lived private link */}
                <img src={urls.get(p.path)} alt={p.delivery ? w.deliveryPhotoAlt : w.photoAlt(p.step ? w.workSteps[p.step] ?? "" : "")} width={480} height={480} loading="lazy" />
                <time dateTime={p.at}>{short(lang, p.at)}</time>
              </li>
            ))}
          </ul>
        </section>
      )}

      {q && t ? (
        <section className="track-card" aria-labelledby="h-quote" data-track-quote={q.status}>
          <h2 id="h-quote">{w.quote(q.number)}</h2>
          <ul className="track-lines">
            {q.lines.map((l, i) => (
              <li key={i}>
                <div className="track-line-head">
                  <span>{l.label}{l.qty > 1 ? ` × ${l.qty}` : ""}</span>
                  <span className="track-num">{formatMAD(lineTotal(l))}</span>
                </div>
                {l.discount_c > 0 && <p className="track-meta">{w.discount} {formatMAD(l.discount_c)}</p>}
                {l.detail && <p className="track-meta track-detail">{l.detail}</p>}
              </li>
            ))}
          </ul>
          <dl className="track-facts">
            <div className="track-total"><dt>{w.total}</dt><dd className="track-num" data-track-total={t.total}>{formatMAD(t.total)}</dd></div>
            {q.deposit_pct > 0 && <div><dt>{w.deposit(q.deposit_pct)}</dt><dd className="track-num">{formatMAD(t.deposit)}</dd></div>}
            {q.lead_time && <div><dt>{w.lead}</dt><dd>{q.lead_time}</dd></div>}
            {q.valid_until && q.status === "sent" && <div><dt>{w.valid}</dt><dd>{day(lang, q.valid_until)}</dd></div>}
          </dl>
          {q.note && <p className="track-note">{q.note}</p>}
          <a className="link" href={`/suivi/${token}/devis`} data-track-pdf>{w.pdf}</a>
          {canAccept && (
            <AcceptQuote token={token} quote={q.id} lang={lang}
              labels={{ accept: w.accept, confirm: w.confirm(formatMAD(t.total)), cancel: w.cancel, note: w.confirmNote }} />
          )}
          {q.status === "sent" && q.expired && !o && <p className="track-status track-status-wait" role="status">{w.expired}</p>}
          {q.status === "declined" && <p className="track-status track-status-wait" role="status">{w.declined}</p>}
          {q.status === "accepted" && q.decided_at && ok !== "accepte" && <p className="track-meta">{w.accepted(day(lang, q.decided_at))}</p>}
        </section>
      ) : (
        <section className="track-card"><p className="track-meta" data-track-wait>{w.waitQuote}</p></section>
      )}

      {o && money && !st.cancelled && (
        <section className="track-card" aria-labelledby="h-money" data-track-money>
          <h2 id="h-money">{w.money}</h2>
          <dl className="track-facts">
            <div><dt>{w.agreed}</dt><dd className="track-num">{formatMAD(o.agreed_c)}</dd></div>
            <div><dt>{w.paid}</dt><dd className="track-num" data-track-paid={o.paid_c}>{formatMAD(o.paid_c)}</dd></div>
            <div className="track-total"><dt>{w.left}</dt><dd className="track-num" data-track-left={money.left}>{formatMAD(money.left)}</dd></div>
          </dl>
          {o.payments.length > 0 && (
            <ul className="track-pays">
              {o.payments.map((p, i) => (
                <li key={i}>
                  <span>{w.kinds[p.kind] ?? p.kind}, {w.methods[p.method] ?? p.method}, {short(lang, p.on)}</span>
                  <span className="track-num">{p.kind === "refund" ? "−" : ""}{formatMAD(p.amount_c)}</span>
                </li>
              ))}
            </ul>
          )}
          {money.left === 0 ? <p className="track-status" role="status">{w.allPaid}</p> : cmi && (
            <>
              <PayButton token={token} lang={lang} label={money.kind === "deposit" ? w.payDeposit(formatMAD(money.due)) : w.payBalance(formatMAD(money.due))} />
              <p className="track-meta">{w.paySecure}</p>
            </>
          )}
        </section>
      )}

      {(v.can_review || v.review) && (
        <section className="track-card" id="avis" aria-labelledby="h-review" data-track-review={v.review?.status ?? "none"}>
          <h2 id="h-review">{w.review.h}</h2>
          {ok === "avis" && <p className="track-status" role="status" data-track-review-ok>{w.review.thanks}</p>}
          {v.review && v.review.status !== "new" ? (
            <>
              <p className="track-stars-read" aria-label={w.review.star(v.review.stars)}>{"★".repeat(v.review.stars)}<span>{"★".repeat(5 - v.review.stars)}</span></p>
              {v.review.text && <blockquote className="track-note" dir="auto">{v.review.text}</blockquote>}
              <p className="track-meta">{v.review.status === "approved" && v.review.publish ? w.review.approved : w.review.kept}</p>
            </>
          ) : (
            <>
              <p className="track-meta">{v.review ? w.review.pending : w.review.ask}</p>
              <ReviewForm token={token} lang={lang} photos={await reviewPhotosReady().catch(() => false)} words={{
                  stars: w.review.stars, text: w.review.text, publish: w.review.publish, send: w.review.send, update: w.review.update,
                  photo: w.review.photo, photoAdd: w.review.photoAdd, photoHint: w.review.photoHint, photoKept: w.review.photoKept, photoRemove: w.review.photoRemove,
                  photoChange: w.review.photoChange, badPhoto: w.errors.bad_photo,
                }}
                starNames={[1, 2, 3, 4, 5].map(w.review.star)} initial={v.review} />
            </>
          )}
          {v.review?.reply && (
            <div className="track-reply" data-track-review-reply>
              <p className="track-meta">{w.review.reply}</p>
              <p>{v.review.reply}</p>
            </div>
          )}
        </section>
      )}

      {v.gallery && (
        <section className="track-card" id="photos-site" aria-labelledby="h-gallery" data-track-gallery-ok={v.gallery.ok === null ? "unasked" : v.gallery.ok ? "yes" : "no"}>
          <h2 id="h-gallery">{w.gallery.h}</h2>
          {ok === "photos" && <p className="track-status" role="status" data-track-gallery-thanks>{w.gallery.thanks}</p>}
          <p className="track-meta">{v.gallery.ok === true ? w.gallery.saidYes : v.gallery.ok === false ? w.gallery.saidNo : w.gallery.ask}</p>
          <GalleryAnswer token={token} lang={lang} ok={v.gallery.ok} words={{ yes: w.gallery.yes, no: w.gallery.no }} />
        </section>
      )}

      {spec && pic && (
        <section className="track-card" aria-labelledby="h-design">
          <h2 id="h-design">{w.design}</h2>
          <div className="track-design">
            <svg viewBox={pic.viewBox} className="track-pic" role="img" aria-label={w.design}>
              {pic.glow && <path d={pic.outer} fill="none" stroke={pic.glow} strokeWidth={16} opacity={0.8} />}
              <path d={pic.outer} fill={pic.framed ? pic.frame : "none"} stroke={pic.framed ? "none" : pic.frame} strokeWidth={1.5} />
              <path d={pic.glass} fill={pic.fill} stroke="rgb(43 33 28 / 0.25)" strokeWidth={1} />
            </svg>
            <dl className="track-facts">
              {designRows(spec, lang).slice(0, 7).map(([k, val]) => <div key={k}><dt>{k}</dt><dd>{val}</dd></div>)}
            </dl>
          </div>
        </section>
      )}

      {contact}
      <p className="track-meta track-foot">{w.refresh}</p>
    </main>
  );
}
