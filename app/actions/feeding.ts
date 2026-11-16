"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireHousehold, requireUser } from "@/lib/household";
import { friendlyDbError, optionalStr, str, type FormState } from "@/lib/form";
import { isValidHHMM, normalizeTimes } from "@/lib/schedule";

const planSchema = z
  .object({
    label: z.string().max(60).nullable(),
    food_name: z.string().min(1, "Enter the food name").max(120),
    amount_text: z.string().max(60).nullable(),
    meal_times: z
      .array(z.string().refine(isValidHHMM, "Meal times must look like 07:30"))
      .min(1, "Add at least one meal time")
      .max(12, "Up to 12 meals per day"),
    meals_per_day: z.number().int().min(1).max(12),
    ingredients_text: z.string().max(4000).nullable(),
    food_barcode: z.string().regex(/^\d{8,14}$/, "Barcode must be 8 to 14 digits").nullable(),
    active: z.boolean(),
  })
  .refine((p) => p.meal_times.length === p.meals_per_day, {
    message: "The number of meal times must match meals per day",
  });

function parsePlan(formData: FormData) {
  const times = normalizeTimes(formData.getAll("meal_times").map(String));
  const perDayRaw = str(formData, "meals_per_day");
  return planSchema.safeParse({
    label: optionalStr(formData, "label"),
    food_name: str(formData, "food_name"),
    amount_text: optionalStr(formData, "amount_text"),
    meal_times: times,
    meals_per_day: perDayRaw === "" ? times.length : Number(perDayRaw),
    ingredients_text: optionalStr(formData, "ingredients_text"),
    food_barcode: optionalStr(formData, "food_barcode"),
    active: formData.get("active") === "on",
  });
}

/** Create (no plan_id) or update a feeding plan. */
export async function saveFeedingPlan(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireHousehold();
  const petId = str(formData, "pet_id");
  const planId = str(formData, "plan_id");
  if (!ctx.pets.some((p) => p.id === petId)) return { error: "Pet not found in this household." };
  const parsed = parsePlan(formData);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { supabase } = await requireUser();
  if (planId) {
    const { data, error } = await supabase
      .from("feeding_plans")
      .update(parsed.data)
      .eq("id", planId)
      .eq("pet_id", petId)
      .select("id");
    if (error) return { error: friendlyDbError(error.message) };
    if (!data?.length) return { error: "Feeding plan not found." };
  } else {
    const { error } = await supabase.from("feeding_plans").insert({ pet_id: petId, ...parsed.data });
    if (error) return { error: friendlyDbError(error.message) };
  }
  revalidatePath("/", "layout");
  redirect(`/pets/${petId}?pet=${petId}&saved=plan`);
}

export async function setFeedingPlanActive(formData: FormData) {
  await requireHousehold();
  const { supabase } = await requireUser();
  await supabase
    .from("feeding_plans")
    .update({ active: str(formData, "active") === "true" })
    .eq("id", str(formData, "plan_id"));
  revalidatePath("/", "layout");
}
