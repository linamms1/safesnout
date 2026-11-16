/**
 * npm run load:reference
 * Upserts data/safety_reference.json into the safety_reference table using the
 * service role key from .env.local. Safe to run repeatedly. Prints counts only.
 */
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });

import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { loadSafetyReference } from "../lib/safety/load-reference";

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error("Configuration error: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in .env.local");
    process.exit(1);
  }
  const file = JSON.parse(readFileSync("data/safety_reference.json", "utf8"));
  const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  const result = await loadSafetyReference(admin, file);
  console.log(`Upserted ${result.upserted} rows. safety_reference now has ${result.totalRows} rows.`);
  if (result.skipped.length > 0) {
    console.log("Skipped rows:");
    console.table(result.skipped);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
