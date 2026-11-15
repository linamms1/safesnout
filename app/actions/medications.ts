"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireHousehold, requireUser } from "@/lib/household";
import { friendlyDbError, optionalStr, str, type FormState } from "@/lib/form";
import { isValidHHMM, normalizeTimes } from "@/lib/schedule";

/**
 * Medications store ONLY text the owner typed (or later, confirmed from a label).
 * Nothing here calculates, suggests, or adjusts a dose.
 */

const optionalNumber = (label: string, max: number) =>
  z
    .number({ message: `${label} must be a number` })
    .positive(`${label} must be more than 0`)
    .max(max)
    .nullable();

const medicationSchema = z
  .object({
    name: z.string().min(1, "Enter the medication name").max(120),
    strength_text: z.string().max(120).nullable(),
    form: z.string().max(60).nullable(),
    directions_text: z.string().max(2000).nullable(),
    doses_per_day: z.number().int().min(1).max(24).nullable(),
    dose_times: z.array(z.string().refine(isValidHHMM, "Dose times must look like 08:00")).max(24),
    quantity_per_dose: optionalNumber("Quantity per dose", 1000),
    quantity_on_hand: z.number().min(0, "Quantity on hand can't be negative").max(100000).nullable(),
    start_date: z.iso.date().nullable(),
    end_date: z.iso.date().nullable(),
    active: z.boolean(),
  })
  .refine((m) => m.doses_per_day === null || m.dose_times.length === m.doses_per_day, {
    message: "Add one dose time for each dose per day",
  })
  .refine((m) => !m.start_date || !m.end_date || m.end_date >= m.start_date, {
    message: "The end date must be on or after the start date",
  });

function num(formData: FormData, key: string): number | null {
  const raw = str(formData, key);
  return raw === "" ? null : Number(raw);
}

function parseMedication(formData: FormData) {
  const asNeeded = formData.get("as_needed") === "on";
  const times = asNeeded ? [] : normalizeTimes(formData.getAll("dose_times").map(String));
  return medicationSchema.safeParse({
    name: str(formData, "name"),
    strength_text: optionalStr(formData, "strength_text"),
    form: optionalStr(formData, "form"),
    directions_text: optionalStr(formData, "directions_text"),
    doses_per_day: asNeeded ? null : times.length || null,
    dose_times: times,
    quantity_per_dose: num(formData, "quantity_per_dose"),
    quantity_on_hand: num(formData, "quantity_on_hand"),
    start_date: optionalStr(formData, "start_date"),
    end_date: optionalStr(formData, "end_date"),
    active: formData.get("active") === "on",
  });
}

/** Create (no medication_id) or update a medication. */
export async function saveMedication(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireHousehold();
  const petId = str(formData, "pet_id");
  const medId = str(formData, "medication_id");
  if (!ctx.pets.some((p) => p.id === petId)) return { error: "Pet not found in this household." };
  if (formData.get("as_needed") !== "on" && normalizeTimes(formData.getAll("dose_times").map(String)).length === 0) {
    return { error: "Add at least one dose time, or mark the medication as needed." };
  }
  const parsed = parseMedication(formData);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { supabase } = await requireUser();
  if (medId) {
    const { data, error } = await supabase
      .from("medications")
      .update(parsed.data)
      .eq("id", medId)
      .eq("pet_id", petId)
      .select("id");
    if (error) return { error: friendlyDbError(error.message) };
    if (!data?.length) return { error: "Medication not found." };
  } else {
    const { error } = await supabase.from("medications").insert({ pet_id: petId, ...parsed.data });
    if (error) return { error: friendlyDbError(error.message) };
  }
  revalidatePath("/", "layout");
  redirect(`/pets/${petId}?pet=${petId}&saved=medication`);
}

export type GiveDoseResult =
  | { status: "saved"; doseId: string; wasDuplicateConfirmed: boolean; quantityOnHand: number | null }
  | { status: "conflict"; reason: "slot_taken" | "over_daily_limit"; givenAt: string; givenByName: string }
  | { status: "error"; error: string };

/**
 * Check off a dose. The database function locks the medication row, so two
 * members tapping at once cannot both slip past the duplicate check. Without
 * confirm, a duplicate is reported and NOTHING is saved.
 */
export async function giveDose(input: {
  medicationId: string;
  scheduledDate: string;
  slotIndex: number;
  confirm: boolean;
}): Promise<GiveDoseResult> {
  await requireHousehold();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.scheduledDate)) return { status: "error", error: "Invalid date." };
  if (!Number.isInteger(input.slotIndex) || input.slotIndex < 0) return { status: "error", error: "Invalid dose slot." };

  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("give_medication_dose", {
    p_medication_id: input.medicationId,
    p_scheduled_date: input.scheduledDate,
    p_slot_index: input.slotIndex,
    p_confirm_duplicate: input.confirm,
  });
  if (error) return { status: "error", error: friendlyDbError(error.message) };
  const r = data as Record<string, unknown>;
  if (r.status === "conflict") {
    return {
      status: "conflict",
      reason: r.reason as "slot_taken" | "over_daily_limit",
      givenAt: String(r.given_at),
      givenByName: String(r.given_by_name ?? "Someone"),
    };
  }
  revalidatePath("/", "layout");
  return {
    status: "saved",
    doseId: String(r.dose_id),
    wasDuplicateConfirmed: Boolean(r.was_duplicate_confirmed),
    quantityOnHand: r.quantity_on_hand === null || r.quantity_on_hand === undefined ? null : Number(r.quantity_on_hand),
  };
}
