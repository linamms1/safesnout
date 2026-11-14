/**
 * npm run seed:demo
 * Loads (or resets) the demo household from data/seed_demo.json using the
 * service role key from .env.local. Prints counts only, never keys.
 */
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });

import { createClient } from "@supabase/supabase-js";
import { runDemoLoader } from "../lib/seed/run-demo-loader";

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error("Configuration error: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in .env.local");
    process.exit(1);
  }
  const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  const result = await runDemoLoader(admin);
  console.log("Demo household loaded:", result.householdId);
  console.table(result.summary);
  if (result.unlinkedMemberEmails.length > 0) {
    console.log(
      "These seed members have no account yet; they are linked automatically when they sign up:",
      result.unlinkedMemberEmails.join(", "),
    );
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
