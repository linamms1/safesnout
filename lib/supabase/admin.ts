import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getPublicEnv, getServiceRoleKey } from "@/lib/env.server";

/**
 * Service-role client. Bypasses RLS, so it is used ONLY for the demo loader
 * (and, in later phases, reference-data loading). Never use it for user requests.
 */
export function createAdminClient() {
  const env = getPublicEnv();
  return createClient(env.NEXT_PUBLIC_SUPABASE_URL, getServiceRoleKey(), {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
