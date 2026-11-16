import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getPublicEnv, getServiceRoleKey } from "@/lib/env.server";

/**
 * Service-role client. Bypasses RLS, so it is used ONLY for the demo loader and for
 * writing shared reference data (product_cache). Never use it to read or write
 * household data on behalf of a user.
 */
export function createAdminClient() {
  const env = getPublicEnv();
  return createClient(env.NEXT_PUBLIC_SUPABASE_URL, getServiceRoleKey(), {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
