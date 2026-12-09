"use client";
import { useCallback, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Kbd } from "@astryxdesign/core/Kbd";
import { useToast } from "@astryxdesign/core/Toast";
import { PageHeader, Sheet } from "@/components/admin/ui";
import { Segmented } from "@/components/admin/ui/segmented";
import { STEP_LABEL, type Step } from "@/lib/production/steps";

/* ---------- made-up orders (CON-72 prototype only) ---------- */

type Status = "confirmed" | "in_production" | "ready" | "on_hold";
type Order = {
  id: string;
  client: string;
  piece: string;
  photo: string;
  due: string; // yyyy-mm-dd
  status: Status;
  steps: Step[];
  done: number;
  note?: string;
};

const TODAY = "2026-12-09";
const WEEK_END = "2026-12-14";

const SEED: Order[] = [
  { id: "CMD-1038", client: "Karim Tazi", piece: "Miroir rond LED, 80 cm", photo: "/photos/bain-rond-led.jpg", due: "2026-12-06", status: "in_production", steps: ["cut", "frame", "glass", "led", "antifog", "check"], done: 4 },
  { id: "CMD-1042", client: "Salma Bennani", piece: "Miroir galet LED, 60 × 90", photo: "/photos/bain-galet-led.jpg", due: "2026-12-08", status: "confirmed", steps: ["cut", "glass", "led", "check", "pack"], done: 0 },
  { id: "CMD-1044", client: "Nadia El Fassi", piece: "Miroir organique laiton", photo: "/photos/organique-laiton.jpg", due: "2026-12-10", status: "in_production", steps: ["cut", "frame", "glass", "check", "pack"], done: 2 },
  { id: "CMD-1047", client: "Riad Dar Zitoun", piece: "3 miroirs capsule LED", photo: "/photos/bain-capsule-led.jpg", due: "2026-12-12", status: "in_production", steps: ["cut", "frame", "glass", "led", "pack"], done: 1 },
  { id: "CMD-1049", client: "Hôtel Atlas", piece: "Miroir arche, 2 m", photo: "/photos/showroom-arche.jpg", due: "2026-12-13", status: "confirmed", steps: ["cut", "frame", "glass", "check", "pack"], done: 0 },
  { id: "CMD-1051", client: "Youssef Amrani", piece: "Miroir organique double", photo: "/photos/bain-organique-double.jpg", due: "2026-12-18", status: "confirmed", steps: ["cut", "glass", "check", "pack"], done: 0 },
  { id: "CMD-1053", client: "Leila Chraibi", piece: "Miroir organique LED", photo: "/photos/bain-organique-led.jpg", due: "2026-12-20", status: "in_production", steps: ["cut", "glass", "led", "antifog", "check", "pack"], done: 1 },
  { id: "CMD-1031", client: "Imane Alaoui", piece: "Miroir ondulé sur pied", photo: "/photos/ondule-sur-pied.jpg", due: "2026-12-11", status: "ready", steps: ["cut", "frame", "glass", "check", "pack"], done: 5 },
  { id: "CMD-1033", client: "Omar Kettani", piece: "Miroir organique, meuble", photo: "/photos/bain-organique-meuble.jpg", due: "2026-12-12", status: "ready", steps: ["cut", "glass", "check", "pack"], done: 4 },
  { id: "CMD-1029", client: "Hamza Idrissi", piece: "Miroir échelle", photo: "/photos/showroom-echelle.jpg", due: "2026-12-22", status: "on_hold", steps: ["cut", "frame", "glass", "pack"], done: 1, note: "Attend l'acompte" },
];

/* ---------- words ---------- */

const DAY = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const fmtDay = (d: string) => DAY.format(new Date(d + "T00:00:00Z")).replace(".", "");

function daysLate(due: string) {
  return Math.round((Date.parse(TODAY) - Date.parse(due)) / 86_400_000);
}

/** the one thing to do next on this order, in the team's words */
function nextAction(o: Order): string | null {
  if (o.status === "confirmed") return "Lancer";
  if (o.status === "in_production") return `${STEP_LABEL[o.steps[o.done]]} fait`;
  if (o.status === "ready") return "Prévoir la livraison";
  return null;
}

function dueText(o: Order) {
  if (o.status === "ready" || o.status === "on_hold") return `Promise le ${fmtDay(o.due)}`;
  const late = daysLate(o.due);
  if (late > 0) return late === 1 ? "1 jour de retard" : `${late} jours de retard`;
  if (late === 0) return "Promise aujourd'hui";
  if (late === -1) return "Promise demain";
  return `Promise le ${fmtDay(o.due)}`;
}

type View = "todo" | "ready" | "hold";

/* ---------- page ---------- */

export function AtelierPreview() {
  const [orders, setOrders] = useState(SEED);
  const [view, setView] = useState<View>("todo");
  const [planning, setPlanning] = useState<Order | null>(null);
  const toast = useToast();
  const listRef = useRef<HTMLDivElement>(null);

  const todo = orders.filter((o) => o.status === "confirmed" || o.status === "in_production");
  const ready = orders.filter((o) => o.status === "ready");
  const hold = orders.filter((o) => o.status === "on_hold");
  const lateN = todo.filter((o) => daysLate(o.due) > 0).length;

  const groups = useMemo(() => {
    const byDue = (a: Order, b: Order) => a.due.localeCompare(b.due);
    if (view === "ready") return [{ key: "ready", title: "Prêtes à partir", rows: [...ready].sort(byDue) }];
    if (view === "hold") return [{ key: "hold", title: "En pause", rows: [...hold].sort(byDue) }];
    const rows = [...todo].sort(byDue);
    return [
      { key: "late", title: "En retard", rows: rows.filter((o) => o.due < TODAY), tone: "late" as const },
      { key: "week", title: "Cette semaine", rows: rows.filter((o) => o.due >= TODAY && o.due <= WEEK_END) },
      { key: "later", title: "Plus tard", rows: rows.filter((o) => o.due > WEEK_END) },
    ].filter((g) => g.rows.length > 0);
  }, [view, todo, ready, hold]);

  const act = useCallback(
    (o: Order) => {
      if (o.status === "ready") {
        setPlanning(o);
        return;
      }
      const before = o;
      let after: Order;
      let said: string;
      if (o.status === "confirmed") {
        after = { ...o, status: "in_production", done: 0 };
        said = `${o.client} : fabrication lancée.`;
      } else {
        const done = o.done + 1;
        const finished = done >= o.steps.length;
        after = { ...o, done, status: finished ? "ready" : "in_production" };
        said = finished
          ? `${o.client} est prête. Elle passe dans « Prêtes ».`
          : `${STEP_LABEL[o.steps[o.done]]} fait pour ${o.client}.`;
      }
      setOrders((all) => all.map((x) => (x.id === o.id ? after : x)));
      const dismiss = toast({
        body: said,
        endContent: (
          <Button
            variant="ghost"
            size="sm"
            label="Annuler"
            onClick={() => {
              setOrders((all) => all.map((x) => (x.id === before.id ? before : x)));
              dismiss();
            }}
          />
        ),
      });
    },
    [toast],
  );

  // j / k (or arrows) move between rows, Enter does the row's next step: Linear's keys
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const rows = Array.from(listRef.current?.querySelectorAll<HTMLElement>("[data-row]") ?? []);
    const i = rows.indexOf(document.activeElement as HTMLElement);
    if (e.key === "j" || e.key === "ArrowDown") {
      e.preventDefault();
      rows[Math.min(i + 1, rows.length - 1)]?.focus();
    } else if (e.key === "k" || e.key === "ArrowUp") {
      e.preventDefault();
      rows[Math.max(i - 1, 0)]?.focus();
    } else if (e.key === "Enter" && i >= 0) {
      e.preventDefault();
      const o = orders.find((x) => x.id === rows[i].dataset.row);
      if (o) act(o);
    }
  };

  const total = todo.length + ready.length + hold.length;

  return (
    <>
      <PageHeader
        title="Atelier"
        subtitle={
          <>
            {total} commandes à l&apos;atelier
            {lateN > 0 && (
              <>
                , <span className="font-semibold text-[var(--color-text-warning)]">{lateN} en retard</span>
              </>
            )}
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
        <Segmented<View>
          label="Afficher"
          value={view}
          onValueChange={setView}
          options={[
            { value: "todo", label: `À faire ${todo.length}` },
            { value: "ready", label: `Prêtes ${ready.length}` },
            { value: "hold", label: `En pause ${hold.length}` },
          ]}
          className="max-sm:w-full"
        />
        <p className="hidden items-center gap-1.5 text-xs text-[var(--color-text-secondary)] lg:flex">
          <Kbd keys="j" /> <Kbd keys="k" /> pour se déplacer, <Kbd keys="enter" /> pour l&apos;étape suivante
        </p>
      </div>

      <div ref={listRef} onKeyDown={onKeyDown} className="flex flex-col gap-6" data-atelier-list>
        {groups.length === 0 && (
          <p className="rounded-[10px] border border-dashed border-[var(--color-border)] p-8 text-center text-sm text-[var(--color-text-secondary)]">
            {view === "todo" ? "Rien à fabriquer. Un devis accepté arrive ici." : view === "ready" ? "Aucune commande prête." : "Aucune commande en pause."}
          </p>
        )}
        {groups.map((g) => (
          <section key={g.key} aria-labelledby={`g-${g.key}`}>
            <h2 id={`g-${g.key}`} className="flex items-center gap-2 px-1 pb-2 font-semibold text-[var(--color-text-secondary)]" style={{ fontSize: 13, lineHeight: "18px" }}>
              {"tone" in g && g.tone === "late" && <span aria-hidden="true" className="size-1.5 rounded-full bg-[var(--color-icon-warning)]" />}
              {g.title}
              <span className="font-medium tabular-nums">{g.rows.length}</span>
            </h2>
            <ul className="overflow-hidden rounded-[10px] border border-[var(--color-border)] bg-[var(--color-background-card)]">
              {g.rows.map((o) => (
                <Row key={o.id} o={o} onAct={act} />
              ))}
            </ul>
          </section>
        ))}
      </div>

      <PlanDelivery order={planning} onClose={() => setPlanning(null)} />
    </>
  );
}

/* ---------- one order ---------- */

function Row({ o, onAct }: { o: Order; onAct: (o: Order) => void }) {
  const action = nextAction(o);
  const late = (o.status === "confirmed" || o.status === "in_production") && daysLate(o.due) > 0;
  const next = o.status === "in_production" ? STEP_LABEL[o.steps[o.done]] : null;
  return (
    <li
      tabIndex={0}
      data-row={o.id}
      aria-label={`${o.client}, ${o.piece}. ${dueText(o)}.${action ? ` Prochaine action : ${action}.` : ""}`}
      className="group relative grid grid-cols-[56px_minmax(0,1fr)] items-center gap-x-4 gap-y-3 border-b border-[var(--color-border)] px-4 py-3 outline-none last:border-b-0 hover:bg-[var(--color-background-muted)] focus-visible:bg-[var(--color-background-muted)] focus-visible:shadow-[inset_2px_0_0_var(--color-accent)] md:grid-cols-[56px_minmax(0,1fr)_220px_150px_180px]"
    >
      {late && <span aria-hidden="true" className="absolute inset-y-0 left-0 w-0.5 bg-[var(--color-border-warning)]" />}

      {/* eslint-disable-next-line @next/next/no-img-element -- prototype on static files */}
      <img src={o.photo} alt="" className="size-14 rounded-md object-cover" />

      <div className="min-w-0">
        <p className="truncate text-[15px] font-semibold leading-5">{o.client}</p>
        <p className="truncate text-sm leading-5 text-[var(--color-text-secondary)]">{o.piece}</p>
        <p className="text-xs leading-5 text-[var(--color-text-secondary)] tabular-nums">{o.id}</p>
      </div>

      {/* progress: one segment per step, the next one outlined */}
      <div className="col-span-2 flex flex-col gap-1.5 md:col-span-1">
        <div className="flex gap-1" role="img" aria-label={`${o.done} étapes faites sur ${o.steps.length}`}>
          {o.steps.map((s, i) => (
            <span
              key={s}
              title={STEP_LABEL[s]}
              className={`h-1.5 flex-1 rounded-full ${
                i < o.done ? "bg-[var(--color-text-primary)]" : i === o.done && o.status === "in_production" ? "bg-[var(--color-border)] ring-1 ring-[var(--color-text-primary)] ring-inset" : "bg-[var(--color-border)]"
              }`}
            />
          ))}
        </div>
        <p className="text-xs leading-4 text-[var(--color-text-secondary)]">
          {o.status === "confirmed" && "Pas encore lancée"}
          {o.status === "in_production" && (
            <>
              {o.done} sur {o.steps.length}, ensuite <span className="font-semibold text-[var(--color-text-primary)]">{next}</span>
            </>
          )}
          {o.status === "ready" && "Toutes les étapes faites"}
          {o.status === "on_hold" && (o.note ?? "En pause")}
        </p>
      </div>

      <div className="col-span-2 flex items-center gap-2 md:col-span-1">
        {late ? (
          <span className="text-sm font-semibold text-[var(--color-text-warning)]">{dueText(o)}</span>
        ) : (
          <span className="text-sm text-[var(--color-text-secondary)]">{dueText(o)}</span>
        )}
      </div>

      <div className="col-span-2 md:col-span-1 md:justify-self-end [&_button]:max-md:min-h-12 [&_button]:max-md:w-full">
        {action && (
          <Button
            variant="secondary"
            label={action}
            onClick={() => onAct(o)}
            tabIndex={-1}
            {...(o.status === "confirmed" || o.status === "in_production" ? { "data-agent-confirm": true } : {})}
          />
        )}
      </div>
    </li>
  );
}

/* ---------- plan a delivery (what "Prévoir la livraison" opens) ---------- */

/** made-up van load per day, so the sheet can say whether the van is free */
const VAN_LOAD: Record<string, number> = { "2026-12-10": 2, "2026-12-11": 0, "2026-12-12": 1, "2026-12-13": 0 };

function PlanDelivery({ order, onClose }: { order: Order | null; onClose: () => void }) {
  const [mode, setMode] = useState<"van" | "courier">("van");
  const [day, setDay] = useState("2026-12-10");
  const toast = useToast();
  const days = ["2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"];
  return (
    <Sheet
      open={!!order}
      onOpenChange={(v) => !v && onClose()}
      title={order ? `Livrer ${order.client}` : ""}
      purpose="form"
      footer={
        <>
          <Button label="Plus tard" variant="ghost" onClick={onClose} />
          <Button
            label="Prévoir"
            variant="primary"
            data-agent-confirm
            onClick={() => {
              toast({ body: `Livraison de ${order?.client} prévue le ${fmtDay(day)}.` });
              onClose();
            }}
          />
        </>
      }
    >
      {order && (
        <div className="flex flex-col gap-5">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- prototype on static files */}
            <img src={order.photo} alt="" className="size-12 rounded-md object-cover" />
            <div className="min-w-0 text-sm">
              <p className="font-semibold">{order.piece}</p>
              <p className="text-[var(--color-text-secondary)]">{order.id}, Oujda</p>
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-sm font-semibold">Comment ?</p>
            <Segmented
              label="Comment"
              value={mode}
              onValueChange={setMode}
              options={[
                { value: "van", label: "Notre camionnette" },
                { value: "courier", label: "Coursier" },
              ]}
              className="w-full"
            />
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-sm font-semibold">Quel jour ?</p>
            <Segmented
              label="Jour"
              value={day}
              onValueChange={setDay}
              options={days.map((d) => ({ value: d, label: fmtDay(d) }))}
              className="w-full"
            />
            {mode === "van" && (
              <p className="text-sm text-[var(--color-text-secondary)]">
                {(VAN_LOAD[day] ?? 0) === 0
                  ? "Camionnette libre ce jour-là."
                  : `Déjà ${VAN_LOAD[day]} livraison${VAN_LOAD[day] > 1 ? "s" : ""} prévue${VAN_LOAD[day] > 1 ? "s" : ""} ce jour-là à Oujda.`}
              </p>
            )}
          </div>
        </div>
      )}
    </Sheet>
  );
}
