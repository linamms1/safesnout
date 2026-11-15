"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireHousehold, requireUser } from "@/lib/household";
import { friendlyDbError, str, type FormState } from "@/lib/form";
import { initialNextDue, markDone } from "@/lib/care-tasks";
import { zonedWallTimeToUtc } from "@/lib/time";
import type { ActionResult } from "@/app/actions/logging";

const taskSchema = z.object({
  title: z.string().min(1, "Enter a task name").max(120),
  kind: z.enum(["grooming", "dental", "nails", "other"]),
  recurrence_days: z.number().int("Repeat every whole number of days").min(1, "Repeat at least every 1 day").max(365),
});

/** Create (no task_id) or update a care task for one pet or the whole household. */
export async function saveCareTask(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireHousehold();
  const taskId = str(formData, "task_id");
  const petRaw = str(formData, "pet_id");
  const petId = petRaw === "" || petRaw === "household" ? null : petRaw;
  if (petId && !ctx.pets.some((p) => p.id === petId)) return { error: "Pet not found in this household." };

  const parsed = taskSchema.safeParse({
    title: str(formData, "title"),
    kind: str(formData, "kind") || "other",
    recurrence_days: Number(str(formData, "recurrence_days")),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  let lastDone: Date | null = null;
  const lastDoneRaw = str(formData, "last_done_date");
  if (lastDoneRaw) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(lastDoneRaw);
    if (!m) return { error: "Enter a valid date." };
    lastDone = zonedWallTimeToUtc(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, ctx.household.timezone);
    if (lastDone.getTime() > Date.now()) return { error: "Last done can't be in the future." };
  }

  const { supabase } = await requireUser();
  if (taskId) {
    const { data: current } = await supabase.from("care_tasks").select("last_done_at").eq("id", taskId).maybeSingle();
    if (!current) return { error: "Task not found." };
    const base = lastDone ?? (current.last_done_at ? new Date(current.last_done_at) : null);
    const update: Record<string, unknown> = { ...parsed.data, pet_id: petId };
    if (base) {
      update.last_done_at = base.toISOString();
      update.next_due_at = initialNextDue(parsed.data.recurrence_days, base);
    }
    const { error } = await supabase.from("care_tasks").update(update).eq("id", taskId);
    if (error) return { error: friendlyDbError(error.message) };
  } else {
    const { error } = await supabase.from("care_tasks").insert({
      household_id: ctx.household.id,
      pet_id: petId,
      ...parsed.data,
      last_done_at: lastDone?.toISOString() ?? null,
      next_due_at: initialNextDue(parsed.data.recurrence_days, lastDone),
      active: true,
    });
    if (error) return { error: friendlyDbError(error.message) };
  }
  revalidatePath("/", "layout");
  return { ok: Date.now(), message: taskId ? "Task saved." : "Task added." };
}

export async function markCareTaskDone(taskId: string): Promise<ActionResult> {
  await requireHousehold();
  const { supabase } = await requireUser();
  const { data: task } = await supabase.from("care_tasks").select("recurrence_days").eq("id", taskId).maybeSingle();
  if (!task) return { ok: false, error: "Task not found." };
  const { error } = await supabase.from("care_tasks").update(markDone(task)).eq("id", taskId);
  if (error) return { ok: false, error: friendlyDbError(error.message) };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteCareTask(formData: FormData) {
  await requireHousehold();
  const { supabase } = await requireUser();
  await supabase.from("care_tasks").delete().eq("id", str(formData, "task_id"));
  revalidatePath("/", "layout");
}
