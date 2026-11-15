import type { HealthEvent, MealLog, Medication, MedicationDose, WeightLog } from "@/lib/types";

export type TimelineKind = "meal" | "health" | "dose" | "weight";
export const TIMELINE_FILTERS: { value: TimelineKind | "all"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "meal", label: "Meals" },
  { value: "health", label: "Health" },
  { value: "dose", label: "Meds" },
  { value: "weight", label: "Weight" },
];

export type TimelineEntry =
  | { kind: "meal"; id: string; at: string; by: string | null; meal: MealLog }
  | { kind: "health"; id: string; at: string; by: string | null; event: HealthEvent }
  | { kind: "dose"; id: string; at: string; by: string | null; dose: MedicationDose; medication: Medication | null }
  | { kind: "weight"; id: string; at: string; by: string | null; weight: WeightLog };

export function parseTimelineFilter(value: string | string[] | undefined): TimelineKind | "all" {
  const v = Array.isArray(value) ? value[0] : value;
  return TIMELINE_FILTERS.some((f) => f.value === v) ? (v as TimelineKind | "all") : "all";
}

/** Merges a pet's logs into one timeline, newest first, optionally filtered by kind. */
export function buildTimeline(
  data: {
    meals: MealLog[];
    events: HealthEvent[];
    doses: MedicationDose[];
    weights: WeightLog[];
    medications: Medication[];
  },
  filter: TimelineKind | "all" = "all",
): TimelineEntry[] {
  const meds = new Map(data.medications.map((m) => [m.id, m]));
  const entries: TimelineEntry[] = [
    ...data.meals.map((meal) => ({ kind: "meal" as const, id: meal.id, at: meal.logged_at, by: meal.logged_by, meal })),
    ...data.events.map((event) => ({ kind: "health" as const, id: event.id, at: event.occurred_at, by: event.logged_by, event })),
    ...data.doses.map((dose) => ({
      kind: "dose" as const,
      id: dose.id,
      at: dose.given_at,
      by: dose.given_by,
      dose,
      medication: meds.get(dose.medication_id) ?? null,
    })),
    ...data.weights.map((weight) => ({ kind: "weight" as const, id: weight.id, at: weight.measured_at, by: weight.logged_by, weight })),
  ];
  return entries
    .filter((e) => filter === "all" || e.kind === filter)
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime() || a.id.localeCompare(b.id));
}
