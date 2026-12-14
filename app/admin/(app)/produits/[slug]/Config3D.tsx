"use client";
import { Button } from "@astryxdesign/core/Button";
import { Box } from "lucide-react";
import { useRef, useState } from "react";
import { Sheet } from "@/components/admin/ui";
import { CONFIG_LABEL, describeConfig, keepQuery, openQuery } from "@/lib/admin/config3d";
import { type ConfigType, configTypes } from "@/lib/shop/catalog";
import { Field } from "../../../Field";

const isType = (s: string): s is ConfigType => (configTypes as readonly string[]).includes(s);

/**
 * How the piece shows in the 3D studio (CON-137). Staff pick the kind, then set the piece in the
 * studio itself and keep it; the line under the button says what was kept in plain words. The
 * studio address the shop stores stays reachable under "Avancé" for the rare hand edit.
 */
export function Config3D({ type: type0, query: query0 }: { type: string; query: string }) {
  const [type, setType] = useState(type0);
  const [query, setQuery] = useState(query0);
  const [open, setOpen] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);

  const keep = () => {
    // same origin: the studio writes each change into its own address (replaceState)
    const search = frame.current?.contentWindow?.location.search;
    if (search != null) setQuery(keepQuery(search));
    setOpen(false);
  };

  return (
    <div className="stack" data-config3d>
      <Field id="config_type" label="Voir en 3D comme" help="Laissez « Pas en 3D » si la pièce ne se montre pas dans le studio.">
        {(a) => (
          <select {...a} name="config_type" value={type} onChange={(ev) => setType(ev.target.value)}>
            <option value="">Pas en 3D</option>
            {configTypes.map((c) => <option key={c} value={c}>{CONFIG_LABEL[c]}</option>)}
          </select>
        )}
      </Field>

      {isType(type) && (
        <div className="config3d">
          <p className="config3d-label">Réglage montré au client</p>
          <p className="config3d-line" data-config3d-line>{describeConfig(type, query)}{query ? "" : " (réglage par défaut du studio)"}</p>
          <button type="button" className="btn btn-quiet" onClick={() => setOpen(true)} data-config3d-open>
            <Box aria-hidden="true" strokeWidth={1.75} /> Régler en 3D
          </button>
        </div>
      )}

      {/* a closed fold still sends its field, so the value is saved whether or not anyone opens it */}
      <details className="config3d-advanced" hidden={!isType(type)}>
        <summary>Avancé : adresse du réglage</summary>
        <Field id="config_query" label="Adresse du réglage" help="Ce que le studio écrit après le « ? ». Le bouton « Régler en 3D » le remplit pour vous.">
          {(a) => <input {...a} name="config_query" value={query} onChange={(ev) => setQuery(ev.target.value)} spellCheck={false} autoComplete="off" />}
        </Field>
      </details>

      {isType(type) && (
        <Sheet
          open={open}
          onOpenChange={setOpen}
          title={`Régler en 3D : ${CONFIG_LABEL[type]}`}
          purpose="form"
          width={1120}
          maxHeight="calc(100svh - 32px)"
          footer={
            <>
              <Button variant="secondary" label="Annuler" onClick={() => setOpen(false)} />
              <Button variant="primary" label="Garder ce réglage" onClick={keep} data-config3d-keep />
            </>
          }
        >
          <p className="text-sm text-[var(--color-text-secondary)]">Réglez la pièce et la pièce de la maison comme le client doit les voir, puis gardez le réglage. Il est enregistré avec la fiche.</p>
          <iframe
            ref={frame}
            // the sheet sits outside the admin's styles (a portal), so its size is set here
            style={{ display: "block", width: "100%", height: "max(360px, calc(100svh - 280px))", border: 0, borderRadius: 8 }}
            title="Studio 3D"
            src={`/fr/configurateur?${openQuery(type, query)}`}
            data-config3d-frame
          />
        </Sheet>
      )}
    </div>
  );
}
