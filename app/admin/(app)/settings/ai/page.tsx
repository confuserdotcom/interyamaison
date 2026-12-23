import { adminT } from "@/lib/admin/lang-server";
import { Badge } from "@astryxdesign/core/Badge";
import { metaLook } from "@/components/admin/ui";
import { imageAI, textAI } from "@/lib/ai/index";
import { misnamed } from "@/lib/ai/pick";
import { DEFAULT_PROMPTS, PROMPT_LABEL, type PromptId } from "@/lib/ai/prompts";
import { requireCan } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";
import { Alert } from "../../../Alert";
import { PromptForm } from "./PromptForm";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("IA") };
}

const LABEL: Record<string, string> = { anthropic: "Anthropic (Claude)", openai: "OpenAI", gemini: "Google Gemini", higgsfield: "Higgsfield" };

export default async function AiSettings() {
  const t = await adminT();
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
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3" aria-labelledby="ai-now">
        <div className="flex flex-col gap-1">
          <h2 id="ai-now" className="text-base font-semibold text-[var(--color-text-primary)]">{t("Fournisseurs")}</h2>
          <p className={metaLook}>{t("Les clés se mettent dans Vercel (jamais ici). Changer de fournisseur, c'est changer de clé : rien d'autre. Sans clé, tout continue à marcher avec les messages types et les prompts à copier.")}</p>
        </div>
        <ul className="m-0 flex list-none flex-col divide-y divide-[var(--color-border)] rounded-[var(--radius-container)] border border-[var(--color-border)] bg-[var(--color-background-card)] shadow-[var(--shadow-card)] p-0">
          <li data-ai-text={text?.id ?? "off"} className="flex flex-col gap-1.5 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong className="font-semibold text-[var(--color-text-primary)]">{t("Textes")}</strong>
              <Badge variant={text ? "success" : "neutral"} label={text ? `${LABEL[text.id] ?? text.id}, ${text.model}` : t("Éteint")} />
            </div>
            <p className={metaLook}>{t("Brouillons de réponse, analyse des photos du studio, assistant.")}</p>
          </li>
          <li data-ai-image={image?.id ?? "off"} className="flex flex-col gap-1.5 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong className="font-semibold text-[var(--color-text-primary)]">{t("Images")}</strong>
              <Badge variant={image ? "success" : "neutral"} label={image ? `${LABEL[image.id] ?? image.id}, ${image.model}` : t("Éteint")} />
            </div>
            <p className={metaLook}>{t("Photos du studio produit, toujours dans le style ci-dessous.")}{(done || failed) ? " " + t.n(done, "30 derniers jours : {n} réussie, {failed} en échec.", "30 derniers jours : {n} réussies, {failed} en échec.", { failed }) : ""}</p>
          </li>
        </ul>
        {wrong.length > 0 && (
          <Alert kind="bad">
            {t("{list} : ce fournisseur n'a pas sa clé (ou le nom est mal écrit). Un autre fournisseur est utilisé à sa place.", { list: wrong.join(", ") })}
          </Alert>
        )}
      </section>

      <section className="flex flex-col gap-4" aria-labelledby="ai-prompts">
        <div className="flex flex-col gap-1">
          <h2 id="ai-prompts" className="text-base font-semibold text-[var(--color-text-primary)]">{t("Consignes")}</h2>
          <p className={metaLook}>{t("Ce que l'IA reçoit comme règles. Modifiez-les librement : le texte d'origine reste disponible.")}</p>
        </div>
        {(Object.keys(DEFAULT_PROMPTS) as PromptId[]).map((id) => {
          const row = prompts?.find((p) => p.id === id);
          return <PromptForm key={id} id={id} title={t(PROMPT_LABEL[id].title)} help={t(PROMPT_LABEL[id].help)} body={row?.body ?? ""} fallback={DEFAULT_PROMPTS[id]} version={row?.version ?? 1} />;
        })}
      </section>
    </div>
  );
}
