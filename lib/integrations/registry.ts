/**
 * every outside service, the env vars it needs and the phase that uses it.
 * `any`: the service is on when ONE of these groups is fully set (AI works with any provider).
 */
type Service = { id: string; label: string; envs: readonly string[]; any?: readonly (readonly string[])[]; phase: number };

export const SERVICES: readonly Service[] = [
  { id: "supabase", label: "Base de données (Supabase)", envs: ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY"], phase: 1 },
  { id: "email", label: "E-mails (Resend)", envs: ["RESEND_API_KEY", "EMAIL_FROM"], phase: 1 },
  { id: "sentry", label: "Erreurs (Sentry)", envs: ["NEXT_PUBLIC_SENTRY_DSN"], phase: 1 },
  { id: "cron", label: "Envois automatiques, chaque heure", envs: ["CRON_SECRET"], phase: 9 },
  { id: "push", label: "Notifications sur téléphone", envs: ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY"], phase: 9 },
  { id: "whatsapp", label: "WhatsApp automatique (Meta)", envs: ["WHATSAPP_TOKEN", "WHATSAPP_PHONE_ID", "WHATSAPP_APP_SECRET", "WHATSAPP_VERIFY_TOKEN"], phase: 9 },
  { id: "cmi", label: "Paiement par carte (CMI)", envs: ["CMI_CLIENT_ID", "CMI_STORE_KEY", "CMI_GATEWAY_URL"], phase: 2 },
  { id: "posthog", label: "Statistiques du site (PostHog)", envs: ["NEXT_PUBLIC_POSTHOG_KEY", "POSTHOG_PERSONAL_KEY", "POSTHOG_PROJECT_ID"], phase: 8 },
  { id: "ai", label: "IA texte : brouillons de réponse, lecture des photos, plan du studio (Anthropic, OpenAI ou Gemini)", envs: [], any: [["ANTHROPIC_API_KEY"], ["OPENAI_API_KEY"], ["GEMINI_API_KEY"]], phase: 12 },
  { id: "images", label: "IA images : photos du studio (Gemini, Higgsfield ou OpenAI)", envs: [], any: [["GEMINI_API_KEY"], ["HIGGSFIELD_API_KEY_ID", "HIGGSFIELD_API_KEY_SECRET"], ["OPENAI_API_KEY"]], phase: 12 },
  { id: "advisor", label: "Conseiller du site (Anthropic uniquement)", envs: ["ANTHROPIC_API_KEY"], phase: 2 },
];

const set = (e: string) => !!process.env[e]?.trim();

export const serviceStatus = () =>
  SERVICES.map((s) => ({ id: s.id, label: s.label, phase: s.phase, on: s.envs.every(set) && (!s.any || s.any.some((g) => g.every(set))) }));
