"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireHousehold, requireUser } from "@/lib/household";
import { friendlyDbError, optionalStr, str, type FormState } from "@/lib/form";
import { HEALTH_EVENT_VALUES } from "@/lib/health-events";
import { AMOUNT_EATEN_VALUES } from "@/lib/meals";
import { fromLocalDateTimeInput, localDateString, zonedWallTimeToUtc } from "@/lib/time";
import type { AmountEaten } from "@/lib/types";

export type ActionResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const amountSchema = z.enum(AMOUNT_EATEN_VALUES);

/**
 * Check off a planned meal from Today. One log per plan slot: if the slot is
 * already logged, its amount is changed instead of adding a second row.
 */
export async function logPlannedMeal(input: {
  planId: string;
  scheduledFor: string;
  amountEaten?: AmountEaten;
}): Promise<ActionResult<{ logId: string }>> {
  const ctx = await requireHousehold();
  const amount = amountSchema.safeParse(input.amountEaten ?? "all");
  if (!amount.success) return { ok: false, error: "Choose how much was eaten." };
  const slot = new Date(input.scheduledFor);
  if (Number.isNaN(slot.getTime())) return { ok: false, error: "Invalid meal time." };

  const { supabase } = await requireUser();
  const { data: plan, error: planError } = await supabase
    .from("feeding_plans")
    .select("id, pet_id, food_name, amount_text, ingredients_text")
    .eq("id", input.planId)
    .maybeSingle();
  if (planError) return { ok: false, error: friendlyDbError(planError.message) };
  if (!plan) return { ok: false, error: "Feeding plan not found." };

  const { data: existing } = await supabase
    .from("meal_logs")
    .select("id")
    .eq("plan_id", plan.id)
    .eq("scheduled_for", slot.toISOString())
    .order("logged_at", { ascending: false })
    .limit(1);

  if (existing?.length) {
    const { error } = await supabase
      .from("meal_logs")
      .update({ amount_eaten: amount.data })
      .eq("id", existing[0].id);
    if (error) return { ok: false, error: friendlyDbError(error.message) };
    revalidatePath("/", "layout");
    return { ok: true, logId: existing[0].id };
  }

  const { data, error } = await supabase
    .from("meal_logs")
    .insert({
      pet_id: plan.pet_id,
      plan_id: plan.id,
      logged_by: ctx.me.id,
      scheduled_for: slot.toISOString(),
      logged_at: new Date().toISOString(),
      food_name: plan.food_name,
      amount_served_text: plan.amount_text,
      amount_eaten: amount.data,
      is_treat: false,
      ingredients_text: plan.ingredients_text,
    })
    .select("id")
    .single();
  if (error) return { ok: false, error: friendlyDbError(error.message) };
  revalidatePath("/", "layout");
  return { ok: true, logId: data.id };
}

/** Undo a meal logged by mistake. Any household member may remove it. */
export async function deleteMealLog(logId: string): Promise<ActionResult> {
  await requireHousehold();
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("meal_logs").delete().eq("id", logId).select("id");
  if (error) return { ok: false, error: friendlyDbError(error.message) };
  if (!data?.length) return { ok: false, error: "That meal log was already removed." };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Form wrapper for deleting a meal log from History. */
export async function deleteMealLogForm(formData: FormData) {
  await deleteMealLog(str(formData, "log_id"));
}

function parseWhen(formData: FormData, key: string, timeZone: string): Date | null | "invalid" {
  const raw = str(formData, key);
  if (!raw) return null;
  const at = fromLocalDateTimeInput(raw, timeZone);
  return at ?? "invalid";
}

const extraFoodSchema = z.object({
  food_name: z.string().min(1, "Enter what was eaten").max(120),
  amount_served_text: z.string().max(60).nullable(),
  amount_eaten: amountSchema,
  ingredients_text: z.string().max(4000).nullable(),
  is_treat: z.boolean(),
  notes: z.string().max(2000).nullable(),
});

export async function logExtraFood(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireHousehold();
  const petId = str(formData, "pet_id");
  const pet = ctx.pets.find((p) => p.id === petId);
  if (!pet) return { error: "Choose a pet." };
  const parsed = extraFoodSchema.safeParse({
    food_name: str(formData, "food_name"),
    amount_served_text: optionalStr(formData, "amount_served_text"),
    amount_eaten: str(formData, "amount_eaten") || "all",
    ingredients_text: optionalStr(formData, "ingredients_text"),
    is_treat: formData.get("is_treat") === "on",
    notes: optionalStr(formData, "notes"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const when = parseWhen(formData, "logged_at", ctx.household.timezone);
  if (when === "invalid") return { error: "Enter a valid date and time." };

  const { supabase } = await requireUser();
  const { error } = await supabase.from("meal_logs").insert({
    pet_id: petId,
    logged_by: ctx.me.id,
    logged_at: (when ?? new Date()).toISOString(),
    ...parsed.data,
  });
  if (error) return { error: friendlyDbError(error.message) };
  revalidatePath("/", "layout");
  return { ok: Date.now(), message: `${parsed.data.is_treat ? "Treat" : "Food"} logged for ${pet.name}.` };
}

export async function logHealthEvent(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireHousehold();
  const petId = str(formData, "pet_id");
  const pet = ctx.pets.find((p) => p.id === petId);
  if (!pet) return { error: "Choose a pet." };
  const type = z.enum(HEALTH_EVENT_VALUES).safeParse(str(formData, "type"));
  if (!type.success) return { error: "Choose what happened." };
  const notes = optionalStr(formData, "notes");
  if (notes && notes.length > 2000) return { error: "Keep notes under 2000 characters." };
  const when = parseWhen(formData, "occurred_at", ctx.household.timezone);
  if (when === "invalid") return { error: "Enter a valid date and time." };
  if (when && when.getTime() > Date.now() + 5 * 60 * 1000) return { error: "The time can't be in the future." };

  const { supabase } = await requireUser();
  const { error } = await supabase.from("health_events").insert({
    pet_id: petId,
    logged_by: ctx.me.id,
    occurred_at: (when ?? new Date()).toISOString(),
    type: type.data,
    notes,
  });
  if (error) return { error: friendlyDbError(error.message) };
  revalidatePath("/", "layout");
  return { ok: Date.now(), message: `Logged for ${pet.name}.` };
}

export async function logWeight(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireHousehold();
  const petId = str(formData, "pet_id");
  const pet = ctx.pets.find((p) => p.id === petId);
  if (!pet) return { error: "Choose a pet." };
  const weight = Number(str(formData, "weight"));
  if (!Number.isFinite(weight) || weight <= 0 || weight > 400) return { error: "Enter a weight between 0 and 400." };
  const unit = z.enum(["lb", "kg"]).safeParse(str(formData, "unit"));
  if (!unit.success) return { error: "Choose lb or kg." };

  const tz = ctx.household.timezone;
  const date = str(formData, "date");
  let measuredAt = new Date();
  if (date && date !== localDateString(measuredAt, tz)) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    if (!m) return { error: "Enter a valid date." };
    // Past days are stored at local noon so they land on the right calendar day.
    measuredAt = zonedWallTimeToUtc(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, tz);
    if (measuredAt.getTime() > Date.now()) return { error: "The date can't be in the future." };
  }

  const { supabase } = await requireUser();
  const { error } = await supabase.from("weight_logs").insert({
    pet_id: petId,
    logged_by: ctx.me.id,
    measured_at: measuredAt.toISOString(),
    weight: Math.round(weight * 100) / 100,
    unit: unit.data,
  });
  if (error) return { error: friendlyDbError(error.message) };
  revalidatePath("/", "layout");
  return { ok: Date.now(), message: `Weight saved for ${pet.name}.` };
}
