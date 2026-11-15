import type { CareTask, CareTaskKind } from "@/lib/types";
import { formatInTimeZone, localDateString } from "@/lib/time";

export const CARE_TASK_KINDS: { value: CareTaskKind; label: string }[] = [
  { value: "grooming", label: "Grooming" },
  { value: "dental", label: "Dental care" },
  { value: "nails", label: "Nails" },
  { value: "other", label: "Other" },
];

const DAY_MS = 24 * 60 * 60 * 1000;

/** Marking a task done: last_done_at = now, next_due_at = now + recurrence_days. */
export function markDone(task: Pick<CareTask, "recurrence_days">, now: Date = new Date()) {
  return {
    last_done_at: now.toISOString(),
    next_due_at: new Date(now.getTime() + task.recurrence_days * DAY_MS).toISOString(),
  };
}

/** next_due_at for a brand-new task: first due today unless a last-done date is given. */
export function initialNextDue(recurrenceDays: number, lastDoneAt: Date | null, now: Date = new Date()): string {
  if (!lastDoneAt) return now.toISOString();
  return new Date(lastDoneAt.getTime() + recurrenceDays * DAY_MS).toISOString();
}

/**
 * Tasks shown on one pet's screens: that pet's own tasks plus household-wide
 * tasks (pet_id null). Another pet's task never appears.
 */
export function tasksForPet<T extends Pick<CareTask, "pet_id" | "active">>(tasks: T[], petId: string): T[] {
  return tasks.filter((t) => t.active && (t.pet_id === petId || t.pet_id === null));
}

export function isDue(task: Pick<CareTask, "next_due_at">, now: Date = new Date()): boolean {
  return new Date(task.next_due_at).getTime() <= now.getTime();
}

/** Due first (most overdue first), then upcoming by due date. */
export function sortTasks<T extends Pick<CareTask, "next_due_at">>(tasks: T[]): T[] {
  return [...tasks].sort((a, b) => new Date(a.next_due_at).getTime() - new Date(b.next_due_at).getTime());
}

/** "Due today", "Overdue since Nov 13", or "Due Nov 20" in the household zone. */
export function describeDue(task: Pick<CareTask, "next_due_at">, timeZone: string, now: Date = new Date()): string {
  const dueDay = localDateString(task.next_due_at, timeZone);
  const today = localDateString(now, timeZone);
  if (dueDay === today) return "Due today";
  if (dueDay < today) return `Overdue since ${formatInTimeZone(task.next_due_at, timeZone, "MMM d")}`;
  return `Due ${formatInTimeZone(task.next_due_at, timeZone, "EEE, MMM d")}`;
}

/** Shape used by the CareTaskList component. */
export function toCareTaskRow(task: CareTask, timeZone: string, now: Date = new Date()) {
  return {
    id: task.id,
    title: task.title,
    kind: task.kind,
    householdWide: task.pet_id === null,
    due: isDue(task, now) || localDateString(task.next_due_at, timeZone) === localDateString(now, timeZone),
    dueLabel: describeDue(task, timeZone, now),
    lastDoneLabel: task.last_done_at ? formatInTimeZone(task.last_done_at, timeZone, "MMM d") : null,
    recurrenceDays: task.recurrence_days,
  };
}
