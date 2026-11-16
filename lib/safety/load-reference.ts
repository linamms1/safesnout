import type { SupabaseClient } from "@supabase/supabase-js";
import { buildReferenceRows, type ReferenceFileRow } from "./reference";

/**
 * Upsert data/safety_reference.json into safety_reference by ref_key. Idempotent:
 * running it again updates the same rows and never deletes or duplicates anything.
 * Requires a service-role client (only the service role may write reference data).
 */
export async function loadSafetyReference(admin: SupabaseClient, file: { rows: ReferenceFileRow[] }) {
  const { rows, skipped } = buildReferenceRows(file);
  const { error } = await admin.from("safety_reference").upsert(rows, { onConflict: "ref_key" });
  if (error) throw new Error(`Could not load safety reference data: ${error.message}`);
  const { count, error: countError } = await admin
    .from("safety_reference")
    .select("id", { count: "exact", head: true });
  if (countError) throw new Error(countError.message);
  return { upserted: rows.length, skipped, totalRows: count ?? 0 };
}
