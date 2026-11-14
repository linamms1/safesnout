import { config } from "dotenv";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

config({ path: ".env.local", quiet: true });

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

export const hasSupabaseEnv = Boolean(SUPABASE_URL && ANON_KEY && SERVICE_KEY);

const noSession = { auth: { autoRefreshToken: false, persistSession: false } };

export function adminClient(): SupabaseClient {
  return createClient(SUPABASE_URL, SERVICE_KEY, noSession);
}

export function anonClient(): SupabaseClient {
  return createClient(SUPABASE_URL, ANON_KEY, noSession);
}

export interface TestUser {
  id: string;
  email: string;
  password: string;
  client: SupabaseClient;
}

const RUN = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Creates a confirmed throwaway user (rls-test-*@example.com) and a signed-in client for it. */
export async function createTestUser(admin: SupabaseClient, label: string): Promise<TestUser> {
  const email = `rls-test-${label}-${RUN}@example.com`;
  const password = `Pw-${RUN}-${label}-!x9`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: `Test ${label.toUpperCase()}` },
  });
  if (error || !data.user) throw new Error(`createUser failed: ${error?.message}`);
  const client = anonClient();
  const { error: signInError } = await client.auth.signInWithPassword({ email, password });
  if (signInError) throw new Error(`signIn failed for ${label}: ${signInError.message}`);
  return { id: data.user.id, email, password, client };
}

/** Removes households owned by the test users, then the users themselves. */
export async function cleanup(admin: SupabaseClient, users: (TestUser | undefined)[], householdIds: string[]) {
  const ids = householdIds.filter(Boolean);
  if (ids.length) await admin.from("households").delete().in("id", ids);
  for (const u of users) {
    if (u) await admin.auth.admin.deleteUser(u.id);
  }
}
