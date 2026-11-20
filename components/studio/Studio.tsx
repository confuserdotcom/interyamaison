"use client";

import dynamic from "next/dynamic";
import { type FormEvent, type ReactNode, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { exportName } from "@/lib/exportSize";
import {
  LIMITS, type MirrorSpec, enterRoom, fromQuery, heightRange, isRound, ledIds, measure, mountIds, normalize,
  sizeLimits, slideRange, studioFrameIds, studioShapeIds, thicknessIds, toQuery, toneIds,
} from "@/lib/mirror";
import { widthRange } from "@/lib/customOutline";
import { WALLS, roomIds, wallIds } from "@/lib/rooms";
import { sizeBand, specEvents } from "@/lib/analytics/events";
import { capture } from "@/lib/analytics/send";
import { requestCopy } from "@/lib/requestCopy";
import { MAX_PEOPLE, PERSON, PRESETS, describe, presetIds, standDistance, visibleRange } from "@/lib/visibility";
import { CONTACT_EMAIL, type Locale, dicts, glassIds, shapeName } from "@/lib/site";
import { Consent, ContactFields, SentHeading, readContact } from "../request/RequestFields";
import { useRequest } from "../request/useRequest";
import { CustomShape } from "./CustomShape";
import type { Capture } from "./exportImage";
import type { People, View } from "./Scene";
import { WaFollow } from "../ContactForm";

// three.js only loads here, when someone opens the configurator
const Scene = dynamic(() => import("./Scene"), { ssr: false });

// the link's query: nothing on the server (the page is built once for everyone), the real one in the browser
const noSubscribe = () => () => {};
const readSearch = () => window.location.search;
const serverSearch = () => null;

const SWATCH: Record<string, string> = {
  brass: "var(--brass)", oak: "#C9A77C", walnut: "#7A5238", black: "var(--ink)", none: "transparent",
  clear: "var(--sky)", bronze: "#E6CBAA", smoked: "#BDB7B2",
  warm: "#ffd49a", neutral: "#fff0dc", cool: "#dfeeff",
};

function Choice<T extends string>({ name, ids, value, label, swatch, onPick }: {
  name: string; ids: readonly T[]; value: T; label: (id: T) => string; swatch?: (id: T) => string; onPick: (id: T) => void;
}) {
  return (
    <div className="chips">
      {ids.map((id) => (
        <label key={id} className="chip">
          <input type="radio" name={name} checked={value === id} onChange={() => onPick(id)} />
          <span>{swatch && <b style={{ background: swatch(id) }} />}{label(id)}</span>
        </label>
      ))}
    </div>
  );
}

function Toggle({ on, label, onChange }: { on: boolean; label: string; onChange: (on: boolean) => void }) {
  return (
    <label className="chip">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

function Slider({ label, value, min, max, step = 1, unit = "cm", onChange }: {
  label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (n: number) => void;
}) {
  return (
    <label className="slider">
      {/* the unit is part of the name too: Chrome ignores aria-valuetext on a native slider, Safari reads it */}
      <span>{label}{unit && <span className="sr-only"> ({unit})</span>}</span>
      {/* a screen reader hears the value from the slider itself; the printed one would repeat it */}
      <input
        type="range" min={min} max={max} step={step} value={value} disabled={min >= max}
        aria-valuetext={unit ? `${value} ${unit}` : undefined} onChange={(e) => onChange(+e.target.value)}
      />
      <output aria-hidden="true">{value}{unit && ` ${unit}`}</output>
    </label>
  );
}

/**
 * A size typed in, in cm. What is typed stays as typed until the field is
 * left or Enter is pressed, so "1" on the way to "150" is not pulled up to
 * the least at once; then it is held within its range and shown as kept.
 */
function Measure({ label, value, min, max, onCommit }: {
  label: string; value: number; min: number; max: number; onCommit: (n: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const n = Number(draft.replace(",", "."));
    if (draft.trim() !== "" && Number.isFinite(n)) onCommit(n);
    setDraft(null);
  };
  return (
    <label className="measure">
      <span>{label}</span>
      <span className="measure-field">
        <input
          type="number" inputMode="numeric" min={min} max={max} step={5}
          value={draft ?? String(value)}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(); } }}
        />
        <span aria-hidden="true">cm</span>
      </span>
    </label>
  );
}

/**
 * A panel group. A `zoom` group (frame and glass, lighting) asks for the
 * close-up when it opens or when something in it is picked; it is let go
 * when no zoom group is left open. Opening any other group asks for the room.
 */
function Group({ title, open = false, zoom = false, onZoom, onOpen, children }: {
  title: string; open?: boolean; zoom?: boolean; onZoom?: (on: boolean) => void; onOpen?: () => void; children: ReactNode;
}) {
  return (
    <details
      className="group" open={open} data-zoom={zoom || undefined}
      onChangeCapture={zoom ? () => onZoom?.(true) : undefined}
      onToggle={(e) => {
        const d = e.currentTarget as HTMLDetailsElement;
        if (zoom) onZoom?.(!!d.parentElement?.querySelector("details[data-zoom][open]"));
        else if (d.open) onZoom?.(false);
        if (d.open) onOpen?.();
      }}
    >
      <summary>{title}</summary>
      <div className="group-body">{children}</div>
    </details>
  );
}

export function Studio({ lang, whatsapp = null }: { lang: Locale; whatsapp?: string | null }) {
  const t = dicts[lang];
  const s = t.studio;
  // the page is built ahead of time with the default mirror, so the panel shows at once;
  // the mirror in the link (only the browser knows it) is read as soon as the page wakes up
  const search = useSyncExternalStore(noSubscribe, readSearch, serverSearch);
  const linkRead = search !== null;
  const fromLink = useMemo(() => fromQuery(new URLSearchParams(search ?? "")), [search]);
  // what the visitor changed; until then the mirror is the one in the link
  const [own, setOwn] = useState<MirrorSpec | null>(null);
  const spec = own ?? fromLink;
  const setSpec = (next: (cur: MirrorSpec) => MirrorSpec) => setOwn((cur) => next(cur ?? fromLink));
  // three.js waits until the page is ready to use, so loading it never holds up the first taps
  const [awake, setAwake] = useState(false);
  useEffect(() => {
    if (!linkRead) return;
    const ric = window.requestIdleCallback;
    if (!ric) {
      const id = setTimeout(() => setAwake(true), 200);
      return () => clearTimeout(id);
    }
    const id = ric(() => setAwake(true), { timeout: 1500 });
    return () => window.cancelIdleCallback(id);
  }, [linkRead]);
  const [view, setView] = useState<View>({ steam: false, evening: false, figure: false, dims: true });

  // the close-up: opening "Frame and glass" or "Lighting", or picking in them, flies to the corner;
  // any other group, moving the mirror, or the button brings the room back
  const [close, setCloseRaw] = useState(false);
  // "Votre dessin" picked before any design exists: the import and the draw pad show
  const [ownOpen, setOwnOpen] = useState(false);
  // "Me in front of it": up to three people, one standing in front of the mirror
  const [people, setPeople] = useState<People>({ heights: [PRESETS.adult], active: 0, eye: false });
  const setClose = useCallback((on: boolean) => {
    setCloseRaw(on);
    // the close-up and the eye view are two places for the one camera
    if (on) setPeople((p) => (p.eye ? { ...p, eye: false } : p));
  }, []);
  const lookThrough = (eye: boolean) => {
    setPeople((p) => ({ ...p, eye }));
    if (eye) { setCloseRaw(false); setView((v) => ({ ...v, figure: true })); }
  };
  const setHeight = (i: number, cm: number) =>
    setPeople((p) => ({ ...p, heights: p.heights.map((h, j) => (j === i ? Math.max(PERSON.min, Math.min(PERSON.max, Math.round(cm))) : h)) }));
  const addPerson = () =>
    setPeople((p) => (p.heights.length >= MAX_PEOPLE ? p : { ...p, heights: [...p.heights, PRESETS.child] }));
  const removePerson = (i: number) =>
    setPeople((p) => {
      if (p.heights.length <= 1) return p;
      const heights = p.heights.filter((_, j) => j !== i);
      const active = p.active === i ? 0 : p.active > i ? p.active - 1 : p.active;
      return { ...p, heights, active };
    });
  // the downloadable picture: the scene hands over how to make it once it is ready
  const [shoot, setShoot] = useState<Capture | null>(null);
  const onCapture = useCallback((c: Capture | null) => setShoot(() => c), []);
  const [imageOnly, setImageOnly] = useState(false);
  const [exporting, setExporting] = useState<"idle" | "busy" | "failed">("idle");

  const set = (patch: Partial<MirrorSpec>) => setSpec((cur) => normalize({ ...cur, ...patch }));

  // what the visitor changes, for the dashboard (PostHog, no cookie): shape and finishes at
  // once, the size once the sliders have rested for a second and a half
  const reported = useRef(spec);
  useEffect(() => {
    const before = reported.current;
    reported.current = spec;
    for (const e of specEvents(before, spec)) capture(e);
    if (before.width === spec.width && before.height === spec.height) return;
    const t = setTimeout(() => capture({ name: "configurator_size", props: { band: sizeBand(spec.width, spec.height), width: spec.width, height: spec.height } }), 1500);
    return () => clearTimeout(t);
  }, [spec]);
  const show = (patch: Partial<View>) => setView((cur) => ({ ...cur, ...patch }));

  // the link always describes what is on screen, so it can be shared as is
  // (not before the link has been read: the default mirror would overwrite it)
  useEffect(() => {
    if (linkRead) window.history.replaceState(null, "", `?${toQuery(spec)}`);
  }, [spec, linkRead]);

  const round = isRound(spec.shape);
  const wall = spec.mount === "wall";
  const [low, high] = heightRange(spec);
  const reach = slideRange(spec);
  // a mirror no wider or taller than this wall leaves room for
  const fit = sizeLimits(spec);
  // the visitor's own design: the widths it can be made at
  const designWidths = spec.shape === "custom" && spec.custom ? widthRange(spec.custom, fit) : null;
  const { glassArea, weightKg, totalKg } = measure(spec);
  const nf = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 });
  const metres = (cm: number) => `${new Intl.NumberFormat(lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(cm / 100)} m`;
  const distance = standDistance(spec.room);
  const seen = people.heights.map((h) => s.people.seen(metres(h), describe(visibleRange(spec, h, distance), h)));
  const away = close || people.eye;

  const rows: [string, string][] = [
    [s.room, s.rooms[spec.room]],
    [t.config.shape, shapeName(t, spec.shape)],
    [s.dimensions, round ? s.diameter(spec.width) : s.size(spec.width, spec.height)],
    [t.config.frame, spec.frame === "none" ? s.noFrame : `${t.config.frames[spec.frame]}, ${s.thicknesses[spec.thickness].toLowerCase()}`],
    [t.config.glass, t.config.glasses[spec.glass] + (spec.bevel ? `, ${s.bevel.toLowerCase()}` : "") + (spec.antifog ? `, ${t.config.fog.toLowerCase()}` : "")],
    [t.config.led, spec.led === "none" ? s.leds.none : `${s.leds[spec.led]}, ${s.tones[spec.tone].toLowerCase()}`],
    [s.mount, wall ? `${s.mounts.wall}, ${s.fromFloor(spec.y)}` : s.mounts.floor],
    [s.qty, String(spec.qty)],
  ];

  const download = async () => {
    if (!shoot || exporting === "busy") return;
    setExporting("busy");
    try {
      // the picture carries what the summary says, and the link to open this mirror again
      const pick = [t.config.shape, s.dimensions, t.config.frame, t.config.glass, t.config.led];
      const lines = rows.filter(([k]) => pick.includes(k)).map(([, v]) => v);
      const blob = await shoot({ strip: imageOnly ? null : { lines, link: window.location.href } });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = exportName(spec.shape, spec.width, spec.height);
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setExporting("idle");
      capture({ name: "configurator_export", props: { shape: spec.shape } });
    } catch {
      setExporting("failed");
    }
  };

  // the request: the first tap on the button opens the fields under the summary
  const r = requestCopy[lang];
  const formRef = useRef<HTMLFormElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const req = useRequest(formRef);
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!asking) return;
    capture({ name: "configurator_quote_open", props: { shape: reported.current.shape } });
    sheetRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
    sheetRef.current?.querySelector<HTMLInputElement>('input[name="name"]')?.focus({ preventScroll: true });
  }, [asking]);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!asking) { setAsking(true); return; }
    const f = new FormData(e.currentTarget);
    const who = readContact(f);
    const message = String(f.get("message") ?? "").trim();
    // no database on this site yet, or sending failed: write the e-mail as before
    const mail = () => {
      const contact = [`${r.name} : ${who.name}`, who.phone && `${r.phone} : ${who.phone}`, who.email && `${r.email} : ${who.email}`, who.city && `${r.city} : ${who.city}`].filter(Boolean);
      const body = `${rows.map(([k, v]) => `${k} : ${v}`).join("\n")}\n\n${window.location.href}\n\n${contact.join("\n")}${message ? `\n\n${message}` : ""}`;
      window.location.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(t.config.subject)}&body=${encodeURIComponent(body)}`;
    };
    req.send({ source: "configurator", lang, ...who, message, design: toQuery(spec) }, mail);
  };

  return (
    <div className="studio">
      <div className="studio-view">
        {awake && (
          <Scene
            spec={spec} view={view} people={people}
            label={s.view3d(s.rooms[spec.room], shapeName(t, spec.shape), round ? s.diameter(spec.width) : s.size(spec.width, spec.height))}
            onPlace={(x, y) => { setClose(false); set({ x, y }); }} close={close} onCapture={onCapture}
            fallback={<p className="studio-fallback">{s.noWebgl}</p>}
          />
        )}
        {!away && <p className="hand studio-hint" aria-hidden="true">{wall ? s.hintWall : s.hint}</p>}
        {away && (
          <button type="button" className="chip studio-back" onClick={() => { setClose(false); lookThrough(false); }}>
            <span>{s.backToRoom}</span>
          </button>
        )}
        <div className="studio-quick">
          <Toggle on={view.evening} label={s.evening} onChange={(evening) => show({ evening })} />
          <Toggle on={view.dims} label={s.dims} onChange={(dims) => show({ dims })} />
        </div>
      </div>

      <form ref={formRef} className="studio-panel" onSubmit={submit} noValidate>
        <h1>{s.h1}</h1>

        <Group title={s.groups.place} open onZoom={setClose}>
          <fieldset>
            <legend>{s.room}</legend>
            <Choice name="room" ids={roomIds} value={spec.room} label={(id) => s.rooms[id]} onPick={(room) => setSpec((cur) => enterRoom(cur, room))} />
          </fieldset>
          <fieldset>
            <legend>{s.wall}</legend>
            <Choice name="wall" ids={wallIds} value={spec.wall} label={(id) => s.walls[id]} swatch={(id) => WALLS[id]} onPick={(c) => set({ wall: c })} />
          </fieldset>
          <fieldset className="measures">
            <legend>{s.wallSize}</legend>
            <Measure label={s.wallW} value={spec.wallW} min={LIMITS.wallW[0]} max={LIMITS.wallW[1]} onCommit={(wallW) => set({ wallW })} />
            <Measure label={s.wallH} value={spec.wallH} min={LIMITS.wallH[0]} max={LIMITS.wallH[1]} onCommit={(wallH) => set({ wallH })} />
            <p className="studio-note">{s.wallNote([metres(LIMITS.wallW[0]), metres(LIMITS.wallW[1])], [metres(LIMITS.wallH[0]), metres(LIMITS.wallH[1])])}</p>
          </fieldset>
        </Group>

        <Group title={s.groups.shape} open onZoom={setClose}>
          <fieldset>
            <legend>{t.config.shape}</legend>
            <Choice
              name="shape" ids={studioShapeIds} value={ownOpen && !spec.custom ? "custom" : spec.shape} label={(id) => shapeName(t, id)}
              onPick={(shape) => {
                // the visitor's own design: picked again if there is one, else the way to make one opens
                setOwnOpen(shape === "custom");
                if (shape !== "custom" || spec.custom) set({ shape });
              }}
            />
          </fieldset>
          {(spec.shape === "custom" || ownOpen) && (
            <fieldset>
              <legend>{s.custom.legend}</legend>
              <CustomShape s={s.custom} width={spec.width} limits={fit} onShape={(custom, width) => set({ shape: "custom", custom, width })} />
            </fieldset>
          )}
          <fieldset>
            <legend>{s.dimensions}</legend>
            {designWidths ? (
              <>
                {/* a design keeps its proportions: the height follows the width */}
                <Slider label={s.width} value={spec.width} min={designWidths[0]} max={designWidths[1]} step={1} onChange={(width) => set({ width })} />
                <p className="custom-height">{s.height} : {spec.height} cm</p>
              </>
            ) : (
              <>
                <Slider label={round ? s.diameterLabel : s.width} value={spec.width} min={fit.width[0]} max={fit.width[1]} step={LIMITS.step} onChange={(width) => set({ width })} />
                {!round && <Slider label={s.height} value={spec.height} min={fit.height[0]} max={fit.height[1]} step={LIMITS.step} onChange={(height) => set({ height })} />}
              </>
            )}
            {!round && (
              <button
                type="button" className="text-btn"
                onClick={() => set(designWidths && spec.custom
                  // a design turns a quarter round: its corners swap axes
                  ? { custom: { mm: spec.custom.mm.map(([x, y]) => [-y, x] as [number, number]) }, width: spec.height }
                  : { width: spec.height, height: spec.width })}
              >{s.rotate}</button>
            )}
          </fieldset>
          <fieldset>
            <legend>{s.qty}</legend>
            <Slider label={s.qtyLabel} value={spec.qty} min={LIMITS.qty[0]} max={LIMITS.qty[1]} unit="" onChange={(qty) => set({ qty })} />
          </fieldset>
        </Group>

        <Group title={s.groups.finish} zoom onZoom={setClose}>
          <fieldset>
            <legend>{t.config.frame}</legend>
            <Choice
              name="frame" ids={studioFrameIds} value={spec.frame} swatch={(id) => SWATCH[id]}
              label={(id) => (id === "none" ? s.noFrame : t.config.frames[id])} onPick={(frame) => set({ frame })}
            />
          </fieldset>
          {spec.frame !== "none" && (
            <fieldset>
              <legend>{s.thickness}</legend>
              <Choice name="thickness" ids={thicknessIds} value={spec.thickness} label={(id) => s.thicknesses[id]} onPick={(thickness) => set({ thickness })} />
            </fieldset>
          )}
          <fieldset>
            <legend>{t.config.glass}</legend>
            <Choice name="glass" ids={glassIds} value={spec.glass} label={(id) => t.config.glasses[id]} swatch={(id) => SWATCH[id]} onPick={(glass) => set({ glass })} />
            <div className="chips gap-top">
              <Toggle on={spec.bevel} label={s.bevel} onChange={(bevel) => set({ bevel })} />
              <Toggle on={spec.antifog} label={t.config.fog} onChange={(antifog) => set({ antifog })} />
              <Toggle on={view.steam} label={s.steam} onChange={(steam) => show({ steam })} />
            </div>
          </fieldset>
        </Group>

        <Group title={s.groups.light} zoom onZoom={setClose}>
          <fieldset>
            <legend>{t.config.led}</legend>
            <Choice name="led" ids={ledIds} value={spec.led} label={(id) => s.leds[id]} onPick={(led) => set({ led })} />
          </fieldset>
          {spec.led !== "none" && (
            <fieldset>
              <legend>{s.tone}</legend>
              <Choice name="tone" ids={toneIds} value={spec.tone} label={(id) => s.tones[id]} swatch={(id) => SWATCH[id]} onPick={(tone) => set({ tone })} />
            </fieldset>
          )}
        </Group>

        <Group title={s.groups.position} onZoom={setClose}>
          <fieldset>
            <legend>{s.mount}</legend>
            <Choice name="mount" ids={mountIds} value={spec.mount} label={(id) => s.mounts[id]} onPick={(mount) => set({ mount })} />
          </fieldset>
          <fieldset>
            <legend>{s.where}</legend>
            <Slider label={s.posX} value={spec.x} min={-reach} max={reach} onChange={(x) => set({ x })} />
            {wall && <Slider label={s.posY} value={spec.y} min={low} max={high} onChange={(y) => set({ y })} />}
          </fieldset>
        </Group>

        <Group title={s.groups.people} onZoom={setClose} onOpen={() => show({ figure: true })}>
          {people.heights.map((h, i) => (
            <fieldset key={i} className="person">
              <legend>{s.people.person(i + 1)}</legend>
              {people.heights.length > 1 && (
                <label className="chip">
                  <input type="radio" name="front" checked={people.active === i} onChange={() => setPeople((p) => ({ ...p, active: i }))} />
                  <span>{s.people.front}</span>
                </label>
              )}
              <Slider label={s.people.height} value={h} min={PERSON.min} max={PERSON.max} step={PERSON.step} onChange={(cm) => setHeight(i, cm)} />
              <div className="chips">
                {presetIds.map((id) => (
                  <label key={id} className="chip">
                    <input type="radio" name={`preset-${i}`} checked={h === PRESETS[id]} onChange={() => setHeight(i, PRESETS[id])} />
                    <span>{s.people.presets[id]} · {PRESETS[id]}</span>
                  </label>
                ))}
              </div>
              <p className="person-seen" aria-live="polite">{seen[i]}</p>
              {people.heights.length > 1 && (
                <button type="button" className="text-btn" onClick={() => removePerson(i)}>{s.people.remove}</button>
              )}
            </fieldset>
          ))}
          {people.heights.length < MAX_PEOPLE && (
            <button type="button" className="text-btn" onClick={addPerson}>{s.people.add}</button>
          )}
          <div className="chips gap-top">
            <Toggle on={view.figure} label={s.people.show} onChange={(figure) => { show({ figure }); if (!figure) lookThrough(false); }} />
            <Toggle on={people.eye} label={s.people.eye} onChange={lookThrough} />
          </div>
          <p className="studio-note">{s.people.stand(`${nf.format(distance)} m`)}</p>
        </Group>

        {/* not a live region: each control already says what it changed, and reading the whole sheet on every step would drown it */}
        <div className="studio-sheet">
          <dl className="sheet-rows">
            {rows.map(([k, v]) => (
              <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
            ))}
          </dl>
          <dl className="sheet-figures">
            <div><dt>{s.area}</dt><dd>{nf.format(glassArea)} m²</dd></div>
            <div><dt>{spec.qty > 1 ? s.weightEach : s.weight}</dt><dd>≈ {nf.format(weightKg)} kg</dd></div>
            {spec.qty > 1 && <div><dt>{s.weightAll}</dt><dd>≈ {nf.format(totalKg)} kg</dd></div>}
          </dl>
          <p className="studio-note">{s.weightNote}</p>
        </div>

        <div className="studio-export">
          <button type="button" className="btn btn-line btn-small" disabled={!shoot || exporting === "busy"} onClick={download}>
            {exporting === "busy" ? s.exporting : s.download}
          </button>
          <Toggle on={imageOnly} label={s.imageOnly} onChange={setImageOnly} />
          <p className="studio-note" aria-live="polite">{exporting === "failed" ? s.exportFailed : s.downloadNote}</p>
        </div>

        {req.state.phase === "sent" ? (
          <div className="studio-request request-sent" role="status" data-request-sent={req.state.number ?? ""}>
            <SentHeading>{r.sentH}</SentHeading>
            <p>{r.sent(req.state.number)}</p>
            <WaFollow whatsapp={whatsapp} number={req.state.number} lang={lang} />
            <button type="button" className="btn btn-line" onClick={() => { req.reset(); setAsking(false); }}>{r.back}</button>
          </div>
        ) : asking ? (
          <div className="studio-request" ref={sheetRef}>
            <h2>{r.studioH}</h2>
            <p className="studio-note">{r.studioLede}</p>
            <ContactFields c={r} bad={req.bad} />
            <label>
              <span>{r.studioMessage} <em className="field-optional">({r.optional})</em></span>
              <textarea name="message" rows={3} placeholder={r.studioMessageHint} />
            </label>
            <Consent c={r} lang={lang} bad={req.bad} />
            {req.state.phase === "error" && <p className="form-error" role="alert">{req.state.kind === "rate" ? r.rate : r.failed}</p>}
            <button className="btn btn-big" type="submit" disabled={req.state.phase === "sending"}>
              {req.state.phase === "sending" ? r.sending : r.send}
            </button>
            <p className="studio-note">{r.note}</p>
          </div>
        ) : (
          <button className="btn btn-big" type="submit">{t.config.cta}</button>
        )}
      </form>
    </div>
  );
}
