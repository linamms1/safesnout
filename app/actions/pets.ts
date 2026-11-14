"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireHousehold, requireUser } from "@/lib/household";
import { friendlyDbError, optionalStr, str, type FormState } from "@/lib/form";
import { PET_PHOTO_BUCKET } from "@/lib/photos";
import { birthDateFromApproxAge } from "@/lib/time";

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
};

const petSchema = z.object({
  name: z.string().min(1, "Enter a name").max(60),
  species: z.enum(["dog", "cat"], { message: "SafeSnout supports dogs and cats only" }),
  breed: z.string().max(80).nullable(),
  birth_date: z.iso.date().nullable(),
  birth_date_is_estimate: z.boolean(),
  sex: z.string().max(40).nullable(),
  target_weight: z.number().positive("Weight must be more than 0").max(400).nullable(),
  weight_unit: z.enum(["lb", "kg"]),
  notes: z.string().max(2000).nullable(),
});

function parsePetForm(formData: FormData) {
  const ageMode = str(formData, "age_mode") === "approx";
  let birthDate = optionalStr(formData, "birth_date");
  if (ageMode) {
    const years = Number(str(formData, "approx_age_years"));
    birthDate = Number.isFinite(years) && years > 0 && years < 40 ? birthDateFromApproxAge(years) : null;
  }
  const weightRaw = str(formData, "target_weight");
  return petSchema.safeParse({
    name: str(formData, "name"),
    species: str(formData, "species"),
    breed: optionalStr(formData, "breed"),
    birth_date: birthDate,
    birth_date_is_estimate: ageMode && birthDate !== null,
    sex: optionalStr(formData, "sex"),
    target_weight: weightRaw === "" ? null : Number(weightRaw),
    weight_unit: str(formData, "weight_unit") || "lb",
    notes: optionalStr(formData, "notes"),
  });
}

async function uploadPhoto(householdId: string, petId: string, formData: FormData): Promise<string | null | { error: string }> {
  const file = formData.get("photo");
  if (!(file instanceof File) || file.size === 0) return null;
  const ext = PHOTO_TYPES[file.type];
  if (!ext) return { error: "Photo must be a JPEG, PNG, WebP, or HEIC image." };
  if (file.size > MAX_PHOTO_BYTES) return { error: "Photo must be 5 MB or smaller." };
  const { supabase } = await requireUser();
  const path = `${householdId}/${petId}-${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from(PET_PHOTO_BUCKET).upload(path, file, { contentType: file.type });
  if (error) return { error: `Photo upload failed: ${error.message}` };
  return path;
}

export async function createPet(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireHousehold();
  const parsed = parsePetForm(formData);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { supabase } = await requireUser();
  const petId = crypto.randomUUID();
  const photo = await uploadPhoto(ctx.household.id, petId, formData);
  if (photo && typeof photo === "object") return photo;

  const { error } = await supabase
    .from("pets")
    .insert({ id: petId, household_id: ctx.household.id, ...parsed.data, photo_url: photo });
  if (error) return { error: friendlyDbError(error.message) };
  revalidatePath("/", "layout");
  redirect(`/pets/${petId}?pet=${petId}&created=1`);
}

export async function updatePet(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireHousehold();
  const petId = str(formData, "pet_id");
  const parsed = parsePetForm(formData);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { supabase } = await requireUser();
  const photo = await uploadPhoto(ctx.household.id, petId, formData);
  if (photo && typeof photo === "object") return photo;

  const update: Record<string, unknown> = { ...parsed.data };
  if (photo) update.photo_url = photo;
  if (formData.get("remove_photo") === "on") update.photo_url = null;

  const { data, error } = await supabase.from("pets").update(update).eq("id", petId).select("id");
  if (error) return { error: friendlyDbError(error.message) };
  if (!data?.length) return { error: "Pet not found in this household." };
  revalidatePath("/", "layout");
  // Redirect (rather than return a message) so the confirmation survives the form
  // remounting with the saved values.
  redirect(`/pets/${petId}?pet=${petId}&saved=1`);
}

export async function deletePet(formData: FormData) {
  await requireHousehold();
  const { supabase } = await requireUser();
  await supabase.from("pets").delete().eq("id", str(formData, "pet_id"));
  revalidatePath("/", "layout");
  redirect("/pets");
}

export async function addAllergy(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireHousehold();
  const term = str(formData, "ingredient_term").toLowerCase();
  if (!term) return { error: "Enter an ingredient, for example chicken." };
  if (term.length > 80) return { error: "Keep the ingredient under 80 characters." };
  const { supabase } = await requireUser();
  const { error } = await supabase
    .from("pet_allergies")
    .insert({ pet_id: str(formData, "pet_id"), ingredient_term: term, source: "owner_entered" });
  if (error) {
    if (error.code === "23505") return { error: `"${term}" is already on the list.` };
    return { error: friendlyDbError(error.message) };
  }
  revalidatePath("/pets");
  return { ok: Date.now() };
}

export async function removeAllergy(formData: FormData) {
  await requireHousehold();
  const { supabase } = await requireUser();
  await supabase.from("pet_allergies").delete().eq("id", str(formData, "allergy_id"));
  revalidatePath("/pets");
}
