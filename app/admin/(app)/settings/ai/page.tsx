import { imageAI, textAI } from "@/lib/ai/index";
import { misnamed } from "@/lib/ai/pick";
import { DEFAULT_PROMPTS, PROMPT_LABEL, type PromptId } from "@/lib/ai/prompts";
import { requireCan } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";
import { PromptForm } from "./PromptForm";

export const metadata = { title: "IA" };

const LABEL: Record<string, string> = { anthropic: "Anthropic (Claude)", openai: "OpenAI", gemini: "Google Gemini", higgsfield: "Higgsfield" };

export default async function AiSettings() {
  await requireCan("automations");
  const sb = await supabaseServer();
  const now = new Date();
  const since = new Date(now.getTime() - 30 * 86_400_000).toISOString();
  const [{ data: prompts }, { data: jobs }] = await Promise.all([
    sb.from("ai_prompts").select("id, body, version"),
    sb.from("ai_jobs").select("status").gte("created_at", since).limit(2000),
  ]);
  const text = textAI(), image = imageAI();
  const wrong = misnamed();
  const done = (jobs ?? []).filter((j) => j.status === "done").length;
  const failed = (jobs ?? []).filter((j) => j.status === "failed").length;

  return (
    <div className="stack">
      <section className="section stack" aria-labelledby="ai-now">
        <div className="stack-s">
          <h2 id="ai-now">Fournisseurs</h2>
          <p className="help">Les clés se mettent dans Vercel (jamais ici). Changer de fournisseur, c&apos;est changer de clé : rien d&apos;autre. Sans clé, tout continue à marcher avec les messages types et les prompts à copier.</p>
        </div>
        <ul className="list">
          <li data-ai-text={text?.id ?? "off"}>
            <div className="list-main">
              <strong>Textes</strong>
              <span className={text ? "pill pill-ok" : "pill"}>{text ? `${LABEL[text.id] ?? text.id}, ${text.model}` : "Éteint"}</span>
            </div>
            <p className="meta">Brouillons de réponse, analyse des photos du studio, assistant.</p>
          </li>
          <li data-ai-image={image?.id ?? "off"}>
            <div className="list-main">
              <strong>Images</strong>
              <span className={image ? "pill pill-ok" : "pill"}>{image ? `${LABEL[image.id] ?? image.id}, ${image.model}` : "Éteint"}</span>
            </div>
            <p className="meta">Photos du studio produit, toujours dans le style ci-dessous.{(done || failed) ? ` 30 derniers jours : ${done} réussie${done > 1 ? "s" : ""}, ${failed} en échec.` : ""}</p>
          </li>
        </ul>
        {wrong.length > 0 && (
          <p className="alert alert-bad" role="alert">
            <span>{wrong.join(", ")} : ce fournisseur n&apos;a pas sa clé (ou le nom est mal écrit). Un autre fournisseur est utilisé à sa place.</span>
          </p>
        )}
      </section>

      <section className="section stack" aria-labelledby="ai-prompts">
        <div className="stack-s">
          <h2 id="ai-prompts">Consignes</h2>
          <p className="help">Ce que l&apos;IA reçoit comme règles. Modifiez-les librement : le texte d&apos;origine reste disponible.</p>
        </div>
        {(Object.keys(DEFAULT_PROMPTS) as PromptId[]).map((id) => {
          const row = prompts?.find((p) => p.id === id);
          return <PromptForm key={id} id={id} title={PROMPT_LABEL[id].title} help={PROMPT_LABEL[id].help} body={row?.body ?? ""} fallback={DEFAULT_PROMPTS[id]} version={row?.version ?? 1} />;
        })}
      </section>
    </div>
  );
}
