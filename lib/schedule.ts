import type { FeedingPlan, Medication } from "@/lib/types";
import { localDateString, zonedWallTimeToUtc } from "@/lib/time";

/**
 * Turns a pet's usual meal times and dose times (local "HH:mm" strings in the
 * household time zone) into today's check-off slots with UTC instants.
 */

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidHHMM(value: string): boolean {
  return HHMM.test(value);
}

/** Sorts "HH:mm" strings and drops duplicates. */
export function normalizeTimes(times: string[]): string[] {
  return [...new Set(times.map((t) => t.trim()).filter(Boolean))].sort();
}

/** Today's local calendar date ("YYYY-MM-DD") in the household time zone. */
export function todayLocalDate(timeZone: string, now: Date = new Date()): string {
  return localDateString(now, timeZone);
}

/** UTC instant of a local "HH:mm" on a local "YYYY-MM-DD" in the given zone. */
export function localSlotToUtc(localDate: string, hhmm: string, timeZone: string): Date {
  const [y, m, d] = localDate.split("-").map(Number);
  const match = HHMM.exec(hhmm);
  if (!match) throw new Error(`Invalid time "${hhmm}" (expected HH:mm)`);
  return zonedWallTimeToUtc(y, m - 1, d, Number(match[1]), Number(match[2]), timeZone);
}

export interface MealSlot {
  planId: string;
  slotIndex: number;
  time: string;
  /** ISO UTC instant; also stored as meal_logs.scheduled_for. */
  scheduledFor: string;
}

export function mealSlotsForDay(plan: Pick<FeedingPlan, "id" | "active" | "meal_times">, localDate: string, timeZone: string): MealSlot[] {
  if (!plan.active) return [];
  return plan.meal_times.filter(isValidHHMM).map((time, slotIndex) => ({
    planId: plan.id,
    slotIndex,
    time,
    scheduledFor: localSlotToUtc(localDate, time, timeZone).toISOString(),
  }));
}

export interface DoseSlot {
  medicationId: string;
  slotIndex: number;
  time: string | null;
  scheduledFor: string | null;
}

/** True when the medication is being taken on this local date (start/end inclusive). */
export function isMedicationOnDate(med: Pick<Medication, "active" | "start_date" | "end_date">, localDate: string): boolean {
  if (!med.active) return false;
  if (med.start_date && localDate < med.start_date) return false;
  if (med.end_date && localDate > med.end_date) return false;
  return true;
}

/**
 * Scheduled dose slots for one day. As-needed medications (doses_per_day null)
 * have no scheduled slots.
 */
export function doseSlotsForDay(
  med: Pick<Medication, "id" | "active" | "start_date" | "end_date" | "doses_per_day" | "dose_times">,
  localDate: string,
  timeZone: string,
): DoseSlot[] {
  if (med.doses_per_day === null || !isMedicationOnDate(med, localDate)) return [];
  const slots: DoseSlot[] = [];
  for (let i = 0; i < med.doses_per_day; i++) {
    const time = med.dose_times[i] && isValidHHMM(med.dose_times[i]) ? med.dose_times[i] : null;
    slots.push({
      medicationId: med.id,
      slotIndex: i,
      time,
      scheduledFor: time ? localSlotToUtc(localDate, time, timeZone).toISOString() : null,
    });
  }
  return slots;
}
