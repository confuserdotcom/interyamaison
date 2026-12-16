"use client";
import { useState } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { ChoiceCards, InlineInput, InlineSelect, RecordFact, RecordLayout, type SaveReply, WhatsAppIcon, cardLook, linkLook, metaLook, toast } from "@/components/admin/ui";
import { useAdminLang } from "@/lib/admin/lang-context";
import { ANSWERS, type Answer, FACTS, NEXT, OWNERS, STEPS, TEXT } from "./data";

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const HERE = "/admin/preview/record";

export function Demo() {
  const { lang } = useAdminLang();
  const t = TEXT[lang];
  const [answer, setAnswer] = useState<Answer>("ok");
  const [order, setOrder] = useState(FACTS);
  const [busy, setBusy] = useState(false);

  // stands in for a server action: it waits, then keeps the value or refuses it
  const keep = <K extends keyof typeof FACTS>(key: K) => async (value: (typeof FACTS)[K]): Promise<SaveReply> => {
    await wait(answer === "slow" ? 2000 : 200);
    if (answer === "refuse") return { error: t.refusal };
    setOrder((o) => ({ ...o, [key]: value }));
    return { ok: true };
  };
  const day = (d: string) => (d ? new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "fr-FR", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(d)) : "");
  const next = NEXT[order.step];
  const advance = async () => {
    setBusy(true);
    await wait(600);
    setOrder((o) => ({ ...o, step: next }));
    setBusy(false);
    toast(`${t.status} → ${t.steps[next]}`);
  };

  return (
    <RecordLayout
      back={{ label: t.back, href: "/admin/orders" }}
      title={t.title}
      status={<Badge label={t.steps[order.step]} />}
      primary={{ label: t.primary[order.step], onSelect: () => void advance(), busy }}
      secondary={{ label: t.write, href: `${HERE}#whatsapp`, icon: <WhatsAppIcon /> }}
      menu={[
        { label: t.print, href: `${HERE}#print` },
        { label: t.duplicate, href: `${HERE}#copy` },
      ]}
      facts={
        <>
          <InlineSelect label={t.status} value={order.step} save={keep("step")} options={STEPS.map((value) => ({ value, label: t.steps[value] }))} />
          <InlineSelect label={t.owner} value={order.owner} save={keep("owner")} options={OWNERS.map((value) => ({ value, label: t.owners[value] }))} />
          <InlineInput type="date" label={t.promised} value={order.promised} save={keep("promised")} format={day} />
          <InlineInput label={t.place} value={order.place} save={keep("place")} maxLength={80} />
          <RecordFact label={t.amount}>{t.money}</RecordFact>
          <RecordFact label={t.client}><a className={linkLook} href={`${HERE}#client`}>{t.clientName}</a></RecordFact>
          <RecordFact label={t.tracking}><a className={linkLook} href={`${HERE}#suivi`}>{t.trackingOpen}</a></RecordFact>
        </>
      }
    >
      <section className={cardLook} aria-labelledby="try" data-preview-answer>
        <h2 id="try" className="text-base font-semibold">{t.tryTitle}</h2>
        <p className={metaLook}>{t.tryHint}</p>
        <ChoiceCards name="answer" label={t.answer} value={answer} onChange={setAnswer} className="grid gap-2 sm:grid-cols-3" choices={ANSWERS.map((value) => ({ value, label: t.answers[value] }))} />
      </section>
      <section className={cardLook} aria-labelledby="lines">
        <h2 id="lines" className="text-base font-semibold">{t.lines}</h2>
        <ul className="flex flex-col divide-y divide-[var(--color-border)]">
          {t.items.map((i) => (
            <li key={i.name} className="flex min-w-0 items-baseline justify-between gap-4 py-3 text-sm">
              <span className="min-w-0 [overflow-wrap:anywhere]">{i.name}</span>
              <span className="shrink-0 tabular-nums">{i.price}</span>
            </li>
          ))}
        </ul>
      </section>
      <section className={cardLook} aria-labelledby="log">
        <h2 id="log" className="text-base font-semibold">{t.log}</h2>
        <ol className="flex flex-col gap-4 text-sm">
          {t.events.map((e) => (
            <li key={e.what} className="flex min-w-0 flex-col gap-0.5">
              <span>{e.what}</span>
              <span className={metaLook}>{e.when}</span>
            </li>
          ))}
        </ol>
      </section>
    </RecordLayout>
  );
}
