import { z } from "zod";
import { isRelativeTimestamp, localHHMM, resolveRelative, resolveRelativeDate } from "./relative-time";

/**
 * Turns data/seed_demo.json into rows ready for the load_demo_household() RPC.
 * Pure and deterministic given (seed, now, user ids, id generator), so it is unit-tested.
 *
 * Loader rules implemented here (from the seed file's _meta.loader_rules):
 *  - every relative timestamp is resolved in the household time zone when the loader runs
 *  - *_key fields are resolved to generated ids; "key" itself is not a column
 *  - records with only_if_past = true are skipped when their time is in the future
 *  - created_at from the seed is kept
 *  - medications.quantity_on_hand is NOT decremented for seeded doses
 *  - unknown fields (key, only_if_past, test_inputs, qa_scenarios, ...) are stripped
 */

const rel = z.string().refine(isRelativeTimestamp, "expected a relative timestamp like -2d@08:00 or -30h");
const relOrNull = rel.nullable().optional();

const seedSchema = z.object({
  household: z.object({
    key: z.string().min(1),
    name: z.string().min(1),
    timezone: z.string().min(1),
    is_demo: z.literal(true),
  }),
  household_members: z
    .array(
      z.object({
        key: z.string(),
        display_name: z.string(),
        email: z.string().email(),
        role: z.enum(["owner", "member"]),
        notify_email: z.boolean().optional(),
      }),
    )
    .min(1),
  invites: z
    .array(
      z.object({
        email: z.string().email(),
        token: z.string(),
        status: z.enum(["pending", "accepted", "revoked"]),
        created_by_key: z.string().nullable().optional(),
        created_at: relOrNull,
      }),
    )
    .default([]),
  pets: z.array(
    z.object({
      key: z.string(),
      name: z.string(),
      species: z.enum(["dog", "cat"]),
      breed: z.string().nullable().optional(),
      birth_date: relOrNull,
      sex: z.string().nullable().optional(),
      target_weight: z.number().nullable().optional(),
      weight_unit: z.enum(["lb", "kg"]),
      photo_url: z.string().nullable().optional(),
      notes: z.string().nullable().optional(),
      created_at: relOrNull,
    }),
  ),
  pet_allergies: z
    .array(
      z.object({
        pet_key: z.string(),
        ingredient_term: z.string(),
        source: z.enum(["owner_entered", "flare_up_investigation"]),
        created_at: relOrNull,
      }),
    )
    .default([]),
  feeding_plans: z
    .array(
      z.object({
        key: z.string(),
        pet_key: z.string(),
        label: z.string().nullable().optional(),
        food_name: z.string(),
        food_barcode: z.string().nullable().optional(),
        amount_text: z.string().nullable().optional(),
        meals_per_day: z.number().int(),
        meal_times: z.array(z.string()),
        ingredients_text: z.string().nullable().optional(),
        active: z.boolean(),
      }),
    )
    .default([]),
  meal_logs: z
    .array(
      z.object({
        pet_key: z.string(),
        plan_key: z.string().nullable().optional(),
        logged_by_key: z.string().nullable().optional(),
        scheduled_for: relOrNull,
        logged_at: rel,
        food_name: z.string(),
        amount_served_text: z.string().nullable().optional(),
        amount_eaten: z.enum(["all", "most", "half", "little", "none"]),
        is_treat: z.boolean(),
        ingredients_text: z.string().nullable().optional(),
        notes: z.string().nullable().optional(),
        only_if_past: z.boolean().optional(),
      }),
    )
    .default([]),
  health_events: z
    .array(
      z.object({
        pet_key: z.string(),
        logged_by_key: z.string().nullable().optional(),
        occurred_at: rel,
        type: z.enum([
          "vomiting",
          "diarrhea",
          "stool_issue",
          "hairball",
          "allergic_flare_up",
          "scratching",
          "lethargy",
          "other",
        ]),
        notes: z.string().nullable().optional(),
        only_if_past: z.boolean().optional(),
      }),
    )
    .default([]),
  weight_logs: z
    .array(
      z.object({
        pet_key: z.string(),
        logged_by_key: z.string().nullable().optional(),
        measured_at: rel,
        weight: z.number().positive(),
        unit: z.enum(["lb", "kg"]),
        only_if_past: z.boolean().optional(),
      }),
    )
    .default([]),
  medications: z
    .array(
      z.object({
        key: z.string(),
        pet_key: z.string(),
        name: z.string(),
        strength_text: z.string().nullable().optional(),
        form: z.string().nullable().optional(),
        directions_text: z.string().nullable().optional(),
        doses_per_day: z.number().int().positive(),
        dose_times: z.array(z.string()),
        quantity_per_dose: z.number().nullable().optional(),
        quantity_on_hand: z.number().nullable().optional(),
        start_date: relOrNull,
        end_date: relOrNull,
        label_photo_url: z.string().nullable().optional(),
        active: z.boolean(),
      }),
    )
    .default([]),
  medication_doses: z
    .array(
      z.object({
        medication_key: z.string(),
        pet_key: z.string(),
        scheduled_for: rel,
        given_at: rel,
        given_by_key: z.string().nullable().optional(),
        was_duplicate_confirmed: z.boolean().optional(),
        only_if_past: z.boolean().optional(),
      }),
    )
    .default([]),
  care_tasks: z
    .array(
      z.object({
        pet_key: z.string().nullable(),
        title: z.string(),
        kind: z.enum(["grooming", "dental", "nails", "other"]),
        recurrence_days: z.number().int().positive(),
        last_done_at: relOrNull,
        next_due_at: rel,
        active: z.boolean(),
      }),
    )
    .default([]),
});

export type DemoSeed = z.infer<typeof seedSchema>;

export function parseDemoSeed(raw: unknown): DemoSeed {
  return seedSchema.parse(raw);
}

/** The seed member with role "owner" (Alex in the shipped file). */
export function seedOwnerEmail(seed: DemoSeed): string {
  const owner = seed.household_members.find((m) => m.role === "owner");
  if (!owner) throw new Error("Seed file has no owner member");
  return owner.email.toLowerCase();
}

export interface BuildOptions {
  now: Date;
  /** Map of lower-cased email -> auth user id for seed members who already have accounts. */
  userIdsByEmail?: Record<string, string>;
  newId?: () => string;
}

export type DemoPayload = ReturnType<typeof buildDemoPayload>["payload"];

export function buildDemoPayload(seed: DemoSeed, opts: BuildOptions) {
  const { now } = opts;
  const tz = seed.household.timezone;
  const newId = opts.newId ?? (() => crypto.randomUUID());
  const userIds = opts.userIdsByEmail ?? {};

  const at = (spec: string) => resolveRelative(spec, now, tz).toISOString();
  const atOrNull = (spec: string | null | undefined) => (spec ? at(spec) : null);
  const dateOrNull = (spec: string | null | undefined) => (spec ? resolveRelativeDate(spec, now, tz) : null);
  const isFuture = (spec: string) => resolveRelative(spec, now, tz).getTime() > now.getTime();

  const ids = (kind: string) => {
    const map = new Map<string, string>();
    return {
      add(key: string) {
        if (map.has(key)) throw new Error(`Duplicate ${kind} key "${key}" in seed file`);
        const id = newId();
        map.set(key, id);
        return id;
      },
      get(key: string) {
        const id = map.get(key);
        if (!id) throw new Error(`Unknown ${kind} key "${key}" in seed file`);
        return id;
      },
      getOrNull(key: string | null | undefined) {
        return key == null ? null : this.get(key);
      },
    };
  };
  const memberIds = ids("member");
  const petIds = ids("pet");
  const planIds = ids("feeding plan");
  const medIds = ids("medication");

  let skipped = 0;

  const household = {
    id: newId(),
    demo_key: seed.household.key,
    name: seed.household.name,
    timezone: tz,
  };

  const household_members = seed.household_members.map((m) => ({
    id: memberIds.add(m.key),
    user_id: userIds[m.email.toLowerCase()] ?? null,
    role: m.role,
    display_name: m.display_name,
    email: m.email,
    notify_email: m.notify_email ?? true,
  }));

  const invites = seed.invites.map((i) => ({
    id: newId(),
    email: i.email,
    token: i.token,
    status: i.status,
    created_by: memberIds.getOrNull(i.created_by_key),
    created_at: atOrNull(i.created_at),
  }));

  const pets = seed.pets.map((p) => ({
    id: petIds.add(p.key),
    name: p.name,
    species: p.species,
    breed: p.breed ?? null,
    birth_date: dateOrNull(p.birth_date),
    birth_date_is_estimate: false,
    sex: p.sex ?? null,
    target_weight: p.target_weight ?? null,
    weight_unit: p.weight_unit,
    photo_url: p.photo_url ?? null,
    notes: p.notes ?? null,
    created_at: atOrNull(p.created_at),
  }));

  const pet_allergies = seed.pet_allergies.map((a) => ({
    id: newId(),
    pet_id: petIds.get(a.pet_key),
    ingredient_term: a.ingredient_term,
    source: a.source,
    created_at: atOrNull(a.created_at),
  }));

  const planPet = new Map<string, string>();
  const feeding_plans = seed.feeding_plans.map((f) => {
    planPet.set(f.key, f.pet_key);
    return {
      id: planIds.add(f.key),
      pet_id: petIds.get(f.pet_key),
      label: f.label ?? null,
      food_name: f.food_name,
      food_barcode: f.food_barcode ?? null,
      amount_text: f.amount_text ?? null,
      meals_per_day: f.meals_per_day,
      meal_times: f.meal_times,
      ingredients_text: f.ingredients_text ?? null,
      active: f.active,
    };
  });

  const meal_logs = seed.meal_logs.flatMap((l) => {
    if (l.only_if_past && isFuture(l.logged_at)) {
      skipped++;
      return [];
    }
    if (l.plan_key && planPet.get(l.plan_key) !== l.pet_key) {
      throw new Error(`Meal log plan "${l.plan_key}" does not belong to pet "${l.pet_key}"`);
    }
    return [
      {
        id: newId(),
        pet_id: petIds.get(l.pet_key),
        plan_id: planIds.getOrNull(l.plan_key),
        logged_by: memberIds.getOrNull(l.logged_by_key),
        scheduled_for: atOrNull(l.scheduled_for),
        logged_at: at(l.logged_at),
        food_name: l.food_name,
        amount_served_text: l.amount_served_text ?? null,
        amount_eaten: l.amount_eaten,
        is_treat: l.is_treat,
        ingredients_text: l.ingredients_text ?? null,
        notes: l.notes ?? null,
      },
    ];
  });

  const health_events = seed.health_events.flatMap((e) => {
    if (e.only_if_past && isFuture(e.occurred_at)) {
      skipped++;
      return [];
    }
    return [
      {
        id: newId(),
        pet_id: petIds.get(e.pet_key),
        logged_by: memberIds.getOrNull(e.logged_by_key),
        occurred_at: at(e.occurred_at),
        type: e.type,
        notes: e.notes ?? null,
      },
    ];
  });

  const weight_logs = seed.weight_logs.flatMap((w) => {
    if (w.only_if_past && isFuture(w.measured_at)) {
      skipped++;
      return [];
    }
    return [
      {
        id: newId(),
        pet_id: petIds.get(w.pet_key),
        logged_by: memberIds.getOrNull(w.logged_by_key),
        measured_at: at(w.measured_at),
        weight: w.weight,
        unit: w.unit,
      },
    ];
  });

  const medDoseTimes = new Map<string, { petKey: string; times: string[] }>();
  const medications = seed.medications.map((m) => {
    medDoseTimes.set(m.key, { petKey: m.pet_key, times: m.dose_times });
    return {
      id: medIds.add(m.key),
      pet_id: petIds.get(m.pet_key),
      name: m.name,
      strength_text: m.strength_text ?? null,
      form: m.form ?? null,
      directions_text: m.directions_text ?? null,
      doses_per_day: m.doses_per_day,
      dose_times: m.dose_times,
      quantity_per_dose: m.quantity_per_dose ?? null,
      // Already the current count: never decremented for seeded doses.
      quantity_on_hand: m.quantity_on_hand ?? null,
      start_date: dateOrNull(m.start_date),
      end_date: dateOrNull(m.end_date),
      label_photo_url: m.label_photo_url ?? null,
      active: m.active,
    };
  });

  const medication_doses = seed.medication_doses.flatMap((d) => {
    if (d.only_if_past && isFuture(d.given_at)) {
      skipped++;
      return [];
    }
    const med = medDoseTimes.get(d.medication_key);
    if (!med) throw new Error(`Unknown medication key "${d.medication_key}" in seed file`);
    if (med.petKey !== d.pet_key) {
      throw new Error(`Dose for "${d.medication_key}" names pet "${d.pet_key}" but the medication belongs to "${med.petKey}"`);
    }
    const scheduled = resolveRelative(d.scheduled_for, now, tz);
    const slot = med.times.indexOf(localHHMM(scheduled, tz));
    if (slot < 0) {
      throw new Error(`Dose time ${d.scheduled_for} does not match any dose_times of "${d.medication_key}"`);
    }
    return [
      {
        id: newId(),
        medication_id: medIds.get(d.medication_key),
        pet_id: petIds.get(d.pet_key),
        scheduled_date: resolveRelativeDate(d.scheduled_for, now, tz),
        slot_index: slot,
        scheduled_for: scheduled.toISOString(),
        given_at: at(d.given_at),
        given_by: memberIds.getOrNull(d.given_by_key),
        was_duplicate_confirmed: d.was_duplicate_confirmed ?? false,
      },
    ];
  });

  const care_tasks = seed.care_tasks.map((t) => ({
    id: newId(),
    pet_id: t.pet_key ? petIds.get(t.pet_key) : null,
    title: t.title,
    kind: t.kind,
    recurrence_days: t.recurrence_days,
    last_done_at: atOrNull(t.last_done_at),
    next_due_at: at(t.next_due_at),
    active: t.active,
  }));

  const payload = {
    household,
    household_members,
    invites,
    pets,
    pet_allergies,
    feeding_plans,
    meal_logs,
    health_events,
    weight_logs,
    medications,
    medication_doses,
    care_tasks,
  };

  const summary = {
    pets: pets.length,
    meal_logs: meal_logs.length,
    health_events: health_events.length,
    weight_logs: weight_logs.length,
    medications: medications.length,
    medication_doses: medication_doses.length,
    care_tasks: care_tasks.length,
    skipped_future_records: skipped,
    members_linked_to_accounts: household_members.filter((m) => m.user_id).length,
  };

  return { payload, summary };
}
