import type { Medication, MedicationDose } from "@/lib/types";
import { formatTime } from "@/lib/time";

/**
 * Medication bookkeeping. SafeSnout never calculates, suggests, or adjusts a
 * dose: these helpers only count what the owner entered.
 */

export function isAsNeeded(med: Pick<Medication, "doses_per_day">): boolean {
  return med.doses_per_day === null;
}

/**
 * days_remaining = quantity_on_hand / (doses_per_day × quantity_per_dose), floored
 * to whole days (conservative for refills). null when it cannot be computed:
 * as-needed medication, or a quantity the owner has not entered.
 */
export function daysRemaining(
  med: Pick<Medication, "doses_per_day" | "quantity_per_dose" | "quantity_on_hand">,
): number | null {
  const perDay = med.doses_per_day;
  const perDose = med.quantity_per_dose === null ? null : Number(med.quantity_per_dose);
  const onHand = med.quantity_on_hand === null ? null : Number(med.quantity_on_hand);
  if (perDay === null || perDose === null || onHand === null) return null;
  if (perDay <= 0 || perDose <= 0) return null;
  return Math.floor(onHand / (perDay * perDose));
}

export function describeDaysRemaining(days: number | null): string {
  if (days === null) return "—";
  if (days === 1) return "1 day left";
  return `${days} days left`;
}

export type DoseAttempt =
  | { status: "ok" }
  | {
      status: "slot_taken" | "over_daily_limit";
      prior: Pick<MedicationDose, "given_at" | "given_by">;
    };

/**
 * Decides whether checking off a dose needs a confirmation first. The same rules
 * run inside the give_medication_dose() database function.
 * - slot_taken: this slot already has a dose today.
 * - over_daily_limit: every dose for the day is already given (other slots).
 * As-needed medications (dosesPerDay null) never need confirmation.
 */
export function evaluateDoseAttempt(
  dosesToday: Pick<MedicationDose, "slot_index" | "given_at" | "given_by">[],
  slotIndex: number,
  dosesPerDay: number | null,
): DoseAttempt {
  if (dosesPerDay === null) return { status: "ok" };
  const latest = (list: typeof dosesToday) =>
    list.reduce((a, b) => (new Date(b.given_at) > new Date(a.given_at) ? b : a));
  const inSlot = dosesToday.filter((d) => d.slot_index === slotIndex);
  if (inSlot.length > 0) return { status: "slot_taken", prior: latest(inSlot) };
  if (dosesToday.length >= dosesPerDay) return { status: "over_daily_limit", prior: latest(dosesToday) };
  return { status: "ok" };
}

/** e.g. "Alex gave Pepper's Carprofen at 8:02 AM. Give another dose?" */
export function duplicateDoseMessage(args: {
  givenByName: string | null;
  petName: string;
  medicationName: string;
  givenAt: string;
  timeZone: string;
  reason: "slot_taken" | "over_daily_limit";
}): string {
  const who = args.givenByName ?? "Someone";
  const time = formatTime(args.givenAt, args.timeZone);
  const first = `${who} gave ${args.petName}'s ${args.medicationName} at ${time}.`;
  if (args.reason === "over_daily_limit") {
    return `${first} All of today's doses are already checked off. Give another dose?`;
  }
  return `${first} Give another dose?`;
}
