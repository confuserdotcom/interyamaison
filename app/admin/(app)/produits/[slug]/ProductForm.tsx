"use client";
import { ImagePlus } from "lucide-react";
import { useActionState, useRef, useState } from "react";
import type { ProductValues } from "@/lib/admin/productForm";
import { roomSlugs } from "@/lib/roomPages";
import { CATEGORIES, ROOM_LABELS, configTypes } from "@/lib/shop/catalog";
import { shrinkImage } from "@/lib/shrink";
import { Alert } from "../../../Alert";
import { Field } from "../../../Field";
import { type ProductState, saveProduct, uploadProductPhoto } from "../actions";

const size = (file: File) => new Promise<[number, number]>((ok) => {
  const url = URL.createObjectURL(file);
  const im = new Image();
  im.onload = () => { ok([im.naturalWidth, im.naturalHeight]); URL.revokeObjectURL(url); };
  im.onerror = () => ok([1200, 1500]);
  im.src = url;
});

export function ProductForm({ id, version, initial, ok }: { id?: string; version?: number; initial: ProductValues; ok?: boolean }) {
  const [state, action, pending] = useActionState<ProductState, FormData>(saveProduct, { seq: 0, ...(ok ? { ok: "Produit créé." } : {}) });
  const v = state.values ?? initial;
  return <Fields key={state.seq} id={id} version={version} v={v} state={state} action={action} pending={pending} />;
}

function Fields({ id, version, v, state, action, pending }: { id?: string; version?: number; v: ProductValues; state: ProductState; action: (f: FormData) => void; pending: boolean }) {
  const e = state.errors ?? {};
  const [images, setImages] = useState(v.images);
  const [up, setUp] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  // the slug as typed so far: an upload goes into the product's own Storage folder
  const slugOf = () => String(form.current ? new FormData(form.current).get("slug") ?? "" : v.slug).trim().toLowerCase();

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUp("Envoi…");
    const added: string[] = [];
    for (const raw of Array.from(files)) {
      const f = await shrinkImage(raw, 2200);
      const [w, h] = await size(f);
      const fd = new FormData();
      fd.append("file", f);
      fd.append("slug", slugOf());
      const r = await uploadProductPhoto(fd);
      if (r.error) { setUp(r.error); return; }
      // empty view and choices; origin photo; the hash and size let check-images.mjs spot a changed file
      added.push(`${r.url} | ${w} | ${h} | ${v.name} | ${v.name} |  |  | photo | ${r.sha256} | ${r.bytes}`);
    }
    setImages((cur) => [cur.trim(), ...added].filter(Boolean).join("\n"));
    setUp(null);
  };

  return (
    <form ref={form} action={action} className="stack" noValidate>
      {id && <input type="hidden" name="id" value={id} />}
      {version != null && <input type="hidden" name="version" value={version} />}

      <section className="card stack">
        <h2>La pièce</h2>
        <div className="grid-2">
          <Field id="name" label="Nom" error={e.name}>{(a) => <input {...a} name="name" defaultValue={v.name} />}</Field>
          <Field id="slug" label="Adresse de la fiche" help="ex. miroir-arche-laiton" error={e.slug}>{(a) => <input {...a} name="slug" defaultValue={v.slug} readOnly={!!id} />}</Field>
        </div>
        <div className="grid-2">
          <Field id="category" label="Famille" error={e.category}>
            {(a) => <select {...a} name="category" defaultValue={v.category}>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name.fr}</option>)}</select>}
          </Field>
          <Field id="position" label="Ordre dans la liste" help="Plus petit = plus haut.">{(a) => <input {...a} name="position" type="number" defaultValue={v.position} />}</Field>
        </div>
        <div className="grid-2">
          <Field id="kind_fr" label="Type (FR)" help="ex. Miroir organique" error={e.kind_fr}>{(a) => <input {...a} name="kind_fr" defaultValue={v.kind_fr} />}</Field>
          <Field id="kind_en" label="Type (EN)">{(a) => <input {...a} name="kind_en" defaultValue={v.kind_en} />}</Field>
        </div>
        <div className="grid-2">
          <Field id="collection_fr" label="Collection (FR, facultatif)">{(a) => <input {...a} name="collection_fr" defaultValue={v.collection_fr} />}</Field>
          <Field id="collection_en" label="Collection (EN)">{(a) => <input {...a} name="collection_en" defaultValue={v.collection_en} />}</Field>
        </div>
        <Field id="description_fr" label="Description (FR)" error={e.description_fr}>{(a) => <textarea {...a} name="description_fr" rows={3} defaultValue={v.description_fr} />}</Field>
        <Field id="description_en" label="Description (EN)">{(a) => <textarea {...a} name="description_en" rows={3} defaultValue={v.description_en} />}</Field>
      </section>

      <section className="card stack">
        <h2>Prix et tailles</h2>
        <Field id="variants" label="Tailles" help="Une ligne par taille : id | libellé FR | libellé EN | prix en DH | dimensions FR | dimensions EN" error={e.variants}>
          {(a) => <textarea {...a} name="variants" rows={4} defaultValue={v.variants} />}
        </Field>
        <Field id="finishes" label="Finitions (facultatif)" help="Une ligne par finition : id | libellé FR | libellé EN | couleur (#hex) | supplément en DH" error={e.finishes}>
          {(a) => <textarea {...a} name="finishes" rows={4} defaultValue={v.finishes} />}
        </Field>
        <Field
          id="options" label="Autres options (facultatif)" error={e.options}
          help="Une option commence par « # id | libellé FR | libellé EN », puis un choix par ligne : id | libellé FR | libellé EN | supplément en DH | couleur. Le premier choix est celui proposé d’abord."
        >
          {(a) => <textarea {...a} name="options" rows={5} defaultValue={v.options} placeholder={"# antibuee | Anti-buée | Anti-fog\nnon | Sans | Without | 0\noui | Avec | With | 0"} />}
        </Field>
        <Field
          id="rules" label="Ce qui ne va pas ensemble (facultatif)" error={e.rules}
          help="Une règle par ligne : quand | ce qui n’est alors pas possible | raison FR | raison EN. Les choix s’écrivent code=valeur (size pour la taille, finish pour la finition). Le client voit la raison ; le prix ne change jamais."
        >
          {(a) => <textarea {...a} name="rules" rows={3} defaultValue={v.rules} placeholder={"size=60 -> antifog=yes | L’anti-buée commence à Ø 80 cm. | Anti-fog starts at Ø 80 cm."} />}
        </Field>
        <Field id="materials" label="Matières" help="Une ligne par matière : français | anglais">{(a) => <textarea {...a} name="materials" rows={3} defaultValue={v.materials} />}</Field>
        <div className="grid-2">
          <Field id="lead_min" label="Délai minimum (jours ouvrés)" error={e.lead_min}>{(a) => <input {...a} name="lead_min" type="number" defaultValue={v.lead_min} />}</Field>
          <Field id="lead_max" label="Délai maximum">{(a) => <input {...a} name="lead_max" type="number" defaultValue={v.lead_max} />}</Field>
        </div>
        <div className="row">
          <label className="row"><input type="checkbox" name="made_to_order" defaultChecked={v.made_to_order} /> Fabriqué sur commande (acompte demandé)</label>
          <label className="row"><input type="checkbox" name="fragile" defaultChecked={v.fragile} /> Verre / fragile</label>
          <label className="row"><input type="checkbox" name="featured" defaultChecked={v.featured} /> Mis en avant sur l’accueil</label>
          <label className="row"><input type="checkbox" name="active" defaultChecked={v.active} /> En ligne</label>
        </div>
      </section>

      <section className="card stack">
        <h2>Photos</h2>
        <label className="btn btn-quiet">
          <ImagePlus aria-hidden="true" strokeWidth={1.75} /> Ajouter des photos
          <input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(ev) => upload(ev.target.files)} />
        </label>
        {up && <p className="help">{up}</p>}
        <Field id="images" label="Photos de la fiche" help="Une ligne par photo : adresse | largeur | hauteur | texte FR | texte EN | vue | ce qu’elle montre | origine. La première est la photo principale. « Ce qu’elle montre » nomme chaque choix visible, ex. finish=chene, size=80x120 : la fiche ne montre jamais une photo d’un autre choix. Laissez vide si aucun choix ne se voit. Le Studio photo peut en créer d’autres angles." error={e.images}>
          {(a) => <textarea {...a} name="images" rows={5} value={images} onChange={(ev) => setImages(ev.target.value)} />}
        </Field>
        {images && (
          <ul className="row">
            {images.split("\n").map((l) => l.split("|")[0].trim()).filter(Boolean).map((src) => (
              // eslint-disable-next-line @next/next/no-img-element
              <li key={src}><img src={src} alt="" width={72} height={90} style={{ objectFit: "cover", borderRadius: 6 }} /></li>
            ))}
          </ul>
        )}
      </section>

      <section className="card stack">
        <h2>Où et comment</h2>
        <fieldset className="row">
          <legend className="label">Pièces de la maison</legend>
          {roomSlugs.map((r) => <label key={r} className="row"><input type="checkbox" name="rooms" value={r} defaultChecked={v.rooms.includes(r)} /> {ROOM_LABELS[r].fr}</label>)}
        </fieldset>
        <div className="grid-2">
          <Field id="config_type" label="Voir en 3D comme" help="Laisse vide si la pièce ne se montre pas en 3D.">
            {(a) => <select {...a} name="config_type" defaultValue={v.config_type}><option value="">—</option>{configTypes.map((c) => <option key={c} value={c}>{c}</option>)}</select>}
          </Field>
          <Field id="config_query" label="Réglages 3D" help="Ouvrez le configurateur, réglez la pièce, copiez ce qui suit le « ? » de l’adresse.">
            {(a) => <input {...a} name="config_query" defaultValue={v.config_query} />}
          </Field>
        </div>
      </section>

      {state.error && <Alert kind="bad">{state.error}</Alert>}
      {state.ok && <Alert kind="ok">{state.ok}</Alert>}
      <div className="savebar"><button className="btn" disabled={pending}>{pending ? "Enregistrement…" : "Enregistrer"}</button></div>
    </form>
  );
}
