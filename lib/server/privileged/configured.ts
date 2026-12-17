import "server-only";

/** False on a deployment with no database (local work, the static e2e job): nothing is read or stored there. */
export const serviceConfigured = () => !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.SUPABASE_SERVICE_ROLE_KEY;
