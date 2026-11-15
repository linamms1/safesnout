import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  CareTask,
  FeedingPlan,
  HealthEvent,
  MealLog,
  Medication,
  MedicationDose,
  WeightLog,
} from "@/lib/types";

/** Loaders for Phase 2 screens. All run as the signed-in user, so RLS applies. */

function check<T>(label: string, res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(`Could not load ${label}: ${res.error.message}`);
  return (res.data ?? []) as T;
}

/** member id -> display name, for "logged by" labels. */
export async function loadMemberNames(supabase: SupabaseClient, householdId: string): Promise<Record<string, string>> {
  const rows = check<{ id: string; display_name: string }[]>(
    "household members",
    await supabase.from("household_members").select("id, display_name").eq("household_id", householdId),
  );
  return Object.fromEntries(rows.map((r) => [r.id, r.display_name]));
}

export async function loadFeedingPlans(supabase: SupabaseClient, petId: string): Promise<FeedingPlan[]> {
  return check(
    "feeding plans",
    await supabase.from("feeding_plans").select("*").eq("pet_id", petId).order("active", { ascending: false }).order("created_at"),
  );
}

export async function loadMedications(supabase: SupabaseClient, petId: string): Promise<Medication[]> {
  const meds = check<Medication[]>(
    "medications",
    await supabase.from("medications").select("*").eq("pet_id", petId).order("active", { ascending: false }).order("name"),
  );
  return meds.map((m) => ({
    ...m,
    quantity_per_dose: m.quantity_per_dose === null ? null : Number(m.quantity_per_dose),
    quantity_on_hand: m.quantity_on_hand === null ? null : Number(m.quantity_on_hand),
  }));
}

/** Meal logs for planned slots in a UTC window (Today screen). */
export async function loadMealLogsBetween(
  supabase: SupabaseClient,
  petId: string,
  fromIso: string,
  toIso: string,
): Promise<MealLog[]> {
  return check(
    "meal logs",
    await supabase
      .from("meal_logs")
      .select("*")
      .eq("pet_id", petId)
      .gte("scheduled_for", fromIso)
      .lte("scheduled_for", toIso)
      .order("logged_at", { ascending: false }),
  );
}

export async function loadDosesOnDate(supabase: SupabaseClient, petId: string, localDate: string): Promise<MedicationDose[]> {
  return check(
    "medication doses",
    await supabase
      .from("medication_doses")
      .select("*")
      .eq("pet_id", petId)
      .eq("scheduled_date", localDate)
      .order("given_at", { ascending: true }),
  );
}

/** Most recent dose per medication (for as-needed "last given"). */
export async function loadLastDoses(supabase: SupabaseClient, medicationIds: string[]): Promise<Record<string, MedicationDose>> {
  if (medicationIds.length === 0) return {};
  const rows = check<MedicationDose[]>(
    "medication doses",
    await supabase
      .from("medication_doses")
      .select("*")
      .in("medication_id", medicationIds)
      .order("given_at", { ascending: false })
      .limit(200),
  );
  const out: Record<string, MedicationDose> = {};
  for (const d of rows) if (!out[d.medication_id]) out[d.medication_id] = d;
  return out;
}

export async function loadCareTasks(supabase: SupabaseClient, householdId: string): Promise<CareTask[]> {
  return check(
    "care tasks",
    await supabase.from("care_tasks").select("*").eq("household_id", householdId).order("next_due_at"),
  );
}

export async function loadHistory(supabase: SupabaseClient, petId: string, sinceIso: string) {
  const [meals, events, doses, weights] = await Promise.all([
    supabase.from("meal_logs").select("*").eq("pet_id", petId).gte("logged_at", sinceIso).order("logged_at", { ascending: false }),
    supabase.from("health_events").select("*").eq("pet_id", petId).gte("occurred_at", sinceIso).order("occurred_at", { ascending: false }),
    supabase.from("medication_doses").select("*").eq("pet_id", petId).gte("given_at", sinceIso).order("given_at", { ascending: false }),
    supabase.from("weight_logs").select("*").eq("pet_id", petId).gte("measured_at", sinceIso).order("measured_at", { ascending: false }),
  ]);
  return {
    meals: check<MealLog[]>("meal logs", meals),
    events: check<HealthEvent[]>("health events", events),
    doses: check<MedicationDose[]>("medication doses", doses),
    weights: check<WeightLog[]>("weights", weights).map((w) => ({ ...w, weight: Number(w.weight) })),
  };
}

export async function loadRecentWeights(supabase: SupabaseClient, petId: string, limit = 10): Promise<WeightLog[]> {
  const rows = check<WeightLog[]>(
    "weights",
    await supabase.from("weight_logs").select("*").eq("pet_id", petId).order("measured_at", { ascending: false }).limit(limit),
  );
  return rows.map((w) => ({ ...w, weight: Number(w.weight) }));
}
