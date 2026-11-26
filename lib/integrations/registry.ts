/** every outside service, the env vars it needs and the phase that uses it */
export const SERVICES = [
  { id: "supabase", label: "Base de données (Supabase)", envs: ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY"], phase: 1 },
  { id: "email", label: "E-mails (Resend)", envs: ["RESEND_API_KEY", "EMAIL_FROM"], phase: 1 },
  { id: "sentry", label: "Erreurs (Sentry)", envs: ["NEXT_PUBLIC_SENTRY_DSN"], phase: 1 },
  { id: "cron", label: "Envois automatiques, chaque heure", envs: ["CRON_SECRET"], phase: 9 },
  { id: "push", label: "Notifications sur téléphone", envs: ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY"], phase: 9 },
  { id: "whatsapp", label: "WhatsApp automatique (Meta)", envs: ["WHATSAPP_TOKEN", "WHATSAPP_PHONE_ID", "WHATSAPP_APP_SECRET", "WHATSAPP_VERIFY_TOKEN"], phase: 9 },
  { id: "cmi", label: "Paiement par carte (CMI)", envs: ["CMI_CLIENT_ID", "CMI_STORE_KEY", "CMI_GATEWAY_URL"], phase: 2 },
  { id: "posthog", label: "Statistiques du site (PostHog)", envs: ["NEXT_PUBLIC_POSTHOG_KEY", "POSTHOG_PERSONAL_KEY", "POSTHOG_PROJECT_ID"], phase: 8 },
  { id: "ai", label: "IA : conseiller, lecture des photos, studio photo (Anthropic)", envs: ["ANTHROPIC_API_KEY"], phase: 2 },
  { id: "images", label: "Génération d’images du studio photo (Google Gemini)", envs: ["GEMINI_API_KEY"], phase: 2 },
] as const;

export const serviceStatus = () =>
  SERVICES.map((s) => ({ id: s.id, label: s.label, phase: s.phase, on: s.envs.every((e) => !!process.env[e]) }));
