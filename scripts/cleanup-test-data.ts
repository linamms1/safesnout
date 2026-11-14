/**
 * npm run test:cleanup
 * Removes throwaway accounts created by the RLS / e2e tests (rls-test-*@example.com)
 * and the households they owned, in case a test run was interrupted.
 * Never touches the demo household or any real account.
 */
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });

import { createClient } from "@supabase/supabase-js";

async function main() {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (error) throw error;
  const testUsers = data.users.filter((u) => u.email?.startsWith("rls-test-") && u.email.endsWith("@example.com"));
  const ids = testUsers.map((u) => u.id);

  let households = 0;
  if (ids.length) {
    const { data: owned } = await admin
      .from("household_members")
      .select("household_id, households!inner(is_demo)")
      .in("user_id", ids)
      .eq("role", "owner")
      .eq("households.is_demo", false);
    const hh = [...new Set((owned ?? []).map((r) => r.household_id as string))];
    if (hh.length) await admin.from("households").delete().in("id", hh);
    households = hh.length;
  }
  for (const id of ids) await admin.auth.admin.deleteUser(id);
  console.log(`Removed ${testUsers.length} test accounts and ${households} test households.`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
