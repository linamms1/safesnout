import { describe, expect, it } from "vitest";
import { describeDue, initialNextDue, isDue, markDone, tasksForPet, toCareTaskRow } from "@/lib/care-tasks";
import { buildTimeline, parseTimelineFilter } from "@/lib/history";
import { matchMealLogToSlot } from "@/lib/meals";
import { daysRemaining, duplicateDoseMessage, evaluateDoseAttempt, isAsNeeded } from "@/lib/medications";
import {
  doseSlotsForDay,
  isMedicationOnDate,
  localSlotToUtc,
  mealSlotsForDay,
  normalizeTimes,
  todayLocalDate,
} from "@/lib/schedule";
import { fromLocalDateTimeInput, toLocalDateTimeInput } from "@/lib/time";
import type { CareTask, HealthEvent, MealLog, Medication, MedicationDose, WeightLog } from "@/lib/types";

const TZ = "America/Chicago";

describe("schedule: meal slots", () => {
  const plan = { id: "p1", active: true, meal_times: ["07:30", "18:00"] };

  it("turns local meal times into UTC instants (CST = UTC-6)", () => {
    const slots = mealSlotsForDay(plan, "2026-11-15", TZ);
    expect(slots.map((s) => s.scheduledFor)).toEqual(["2026-11-15T13:30:00.000Z", "2026-11-16T00:00:00.000Z"]);
    expect(slots.map((s) => s.slotIndex)).toEqual([0, 1]);
  });

  it("uses daylight time in summer (CDT = UTC-5)", () => {
    expect(mealSlotsForDay(plan, "2026-07-01", TZ)[0].scheduledFor).toBe("2026-07-01T12:30:00.000Z");
  });

  it("handles the DST change day (Nov 1 2026: 07:30 is already CST)", () => {
    expect(localSlotToUtc("2026-11-01", "07:30", TZ).toISOString()).toBe("2026-11-01T13:30:00.000Z");
    expect(localSlotToUtc("2026-03-08", "07:30", TZ).toISOString()).toBe("2026-03-08T12:30:00.000Z");
  });

  it("inactive plans have no slots", () => {
    expect(mealSlotsForDay({ ...plan, active: false }, "2026-11-15", TZ)).toEqual([]);
  });

  it("today's local date follows the household zone, not UTC", () => {
    // 03:00 UTC on Nov 16 is still Nov 15 in Chicago.
    expect(todayLocalDate(TZ, new Date("2026-11-16T03:00:00Z"))).toBe("2026-11-15");
  });

  it("normalizes time lists", () => {
    expect(normalizeTimes(["18:00", " 07:30", "18:00", ""])).toEqual(["07:30", "18:00"]);
  });
});

describe("schedule: dose slots", () => {
  const med = {
    id: "m1",
    active: true,
    start_date: "2026-11-01",
    end_date: "2026-11-20",
    doses_per_day: 2,
    dose_times: ["08:00", "20:00"],
  };

  it("one slot per dose per day", () => {
    const slots = doseSlotsForDay(med, "2026-11-15", TZ);
    expect(slots).toHaveLength(2);
    expect(slots[0]).toMatchObject({ slotIndex: 0, time: "08:00", scheduledFor: "2026-11-15T14:00:00.000Z" });
  });

  it("respects start and end dates (inclusive)", () => {
    expect(isMedicationOnDate(med, "2026-10-31")).toBe(false);
    expect(isMedicationOnDate(med, "2026-11-01")).toBe(true);
    expect(isMedicationOnDate(med, "2026-11-20")).toBe(true);
    expect(doseSlotsForDay(med, "2026-11-21", TZ)).toEqual([]);
  });

  it("as-needed medications have no scheduled slots", () => {
    expect(doseSlotsForDay({ ...med, doses_per_day: null, dose_times: [] }, "2026-11-15", TZ)).toEqual([]);
  });
});

describe("medications: days remaining", () => {
  const base = { doses_per_day: 1, quantity_per_dose: 1, quantity_on_hand: 6 } as Pick<
    Medication,
    "doses_per_day" | "quantity_per_dose" | "quantity_on_hand"
  >;

  it("quantity_on_hand / (doses_per_day × quantity_per_dose)", () => {
    expect(daysRemaining(base)).toBe(6); // Pepper's carprofen in the demo
    expect(daysRemaining({ ...base, quantity_on_hand: 40 })).toBe(40);
    expect(daysRemaining({ doses_per_day: 2, quantity_per_dose: 1.5, quantity_on_hand: 10 })).toBe(3); // 3.33 floored
  });

  it("decreases after a dose", () => {
    expect(daysRemaining({ ...base, quantity_on_hand: 5 })).toBe(5);
  });

  it("zero on hand is 0 days", () => {
    expect(daysRemaining({ ...base, quantity_on_hand: 0 })).toBe(0);
  });

  it("null when it cannot be computed (missing quantity or as-needed)", () => {
    expect(daysRemaining({ ...base, quantity_on_hand: null })).toBeNull();
    expect(daysRemaining({ ...base, quantity_per_dose: null })).toBeNull();
    expect(daysRemaining({ ...base, doses_per_day: null })).toBeNull();
    expect(isAsNeeded({ doses_per_day: null })).toBe(true);
  });
});

describe("medications: double-dose prevention", () => {
  const dose = (slot: number, at: string, by = "alex") => ({ slot_index: slot, given_at: at, given_by: by });

  it("first check-off of a slot is ok", () => {
    expect(evaluateDoseAttempt([], 0, 1)).toEqual({ status: "ok" });
    expect(evaluateDoseAttempt([dose(0, "2026-11-15T14:02:00Z")], 1, 2)).toEqual({ status: "ok" });
  });

  it("a slot already done needs confirmation, naming who and when", () => {
    const res = evaluateDoseAttempt([dose(0, "2026-11-15T14:02:00Z")], 0, 1);
    expect(res).toEqual({ status: "slot_taken", prior: dose(0, "2026-11-15T14:02:00Z") });
  });

  it("reports the latest dose in the slot", () => {
    const res = evaluateDoseAttempt([dose(0, "2026-11-15T14:02:00Z"), dose(0, "2026-11-15T15:00:00Z", "jordan")], 0, 1);
    expect(res.status === "slot_taken" && res.prior.given_by).toBe("jordan");
  });

  it("exceeding doses per day needs confirmation even in an empty slot", () => {
    const res = evaluateDoseAttempt([dose(0, "2026-11-15T14:00:00Z"), dose(0, "2026-11-15T14:05:00Z")], 1, 2);
    expect(res.status).toBe("over_daily_limit");
  });

  it("as-needed medications never trigger the daily-limit warning", () => {
    const many = [dose(0, "2026-11-15T14:00:00Z"), dose(1, "2026-11-15T16:00:00Z"), dose(2, "2026-11-15T18:00:00Z")];
    expect(evaluateDoseAttempt(many, 0, null)).toEqual({ status: "ok" });
    expect(evaluateDoseAttempt(many, 3, null)).toEqual({ status: "ok" });
  });

  it("builds the confirmation sentence in the household time zone", () => {
    expect(
      duplicateDoseMessage({
        givenByName: "Alex",
        petName: "Pepper",
        medicationName: "Carprofen",
        givenAt: "2026-11-15T14:02:00Z",
        timeZone: TZ,
        reason: "slot_taken",
      }),
    ).toBe("Alex gave Pepper's Carprofen at 8:02 AM. Give another dose?");
  });
});

describe("meals: slot matching", () => {
  const log = (id: string, plan: string | null, sched: string | null, at: string) =>
    ({ id, plan_id: plan, scheduled_for: sched, logged_at: at }) as Pick<MealLog, "plan_id" | "scheduled_for" | "logged_at"> & { id: string };

  it("matches by plan and scheduled instant, ignoring format differences", () => {
    const logs = [
      log("a", "p1", "2026-11-15T13:30:00+00:00", "2026-11-15T13:45:00Z"),
      log("b", "p2", "2026-11-15T13:30:00Z", "2026-11-15T13:46:00Z"),
      log("c", null, null, "2026-11-15T13:50:00Z"),
    ];
    expect(matchMealLogToSlot(logs, "p1", "2026-11-15T13:30:00.000Z")?.id).toBe("a");
    expect(matchMealLogToSlot(logs, "p1", "2026-11-16T00:00:00.000Z")).toBeNull();
  });

  it("the most recent log wins if there are two", () => {
    const logs = [
      log("old", "p1", "2026-11-15T13:30:00Z", "2026-11-15T13:45:00Z"),
      log("new", "p1", "2026-11-15T13:30:00Z", "2026-11-15T14:00:00Z"),
    ];
    expect(matchMealLogToSlot(logs, "p1", "2026-11-15T13:30:00Z")?.id).toBe("new");
  });
});

describe("care tasks", () => {
  const task = (id: string, petId: string | null, active = true) =>
    ({ id, pet_id: petId, active, next_due_at: "2026-11-14T01:00:00Z", recurrence_days: 2 }) as CareTask;
  const MISO = "cat-miso";
  const PEPPER = "dog-pepper";
  const tasks = [task("miso-teeth", MISO), task("pepper-coat", PEPPER), task("filter", null), task("old", MISO, false)];

  it("a cat task never appears on the dog", () => {
    const ids = tasksForPet(tasks, PEPPER).map((t) => t.id);
    expect(ids).toEqual(["pepper-coat", "filter"]);
    expect(ids).not.toContain("miso-teeth");
  });

  it("pet tasks plus household tasks; inactive hidden", () => {
    expect(tasksForPet(tasks, MISO).map((t) => t.id)).toEqual(["miso-teeth", "filter"]);
  });

  it("marking done sets last_done_at = now and next_due_at = now + recurrence", () => {
    const now = new Date("2026-11-15T15:00:00Z");
    expect(markDone({ recurrence_days: 7 }, now)).toEqual({
      last_done_at: "2026-11-15T15:00:00.000Z",
      next_due_at: "2026-11-22T15:00:00.000Z",
    });
  });

  it("initial due date", () => {
    const now = new Date("2026-11-15T15:00:00Z");
    expect(initialNextDue(7, null, now)).toBe(now.toISOString());
    expect(initialNextDue(7, new Date("2026-11-10T18:00:00Z"), now)).toBe("2026-11-17T18:00:00.000Z");
  });

  it("due labels in the household zone", () => {
    const now = new Date("2026-11-15T18:00:00Z"); // noon in Chicago
    expect(isDue({ next_due_at: "2026-11-15T17:00:00Z" }, now)).toBe(true);
    expect(describeDue({ next_due_at: "2026-11-15T23:00:00Z" }, TZ, now)).toBe("Due today");
    expect(describeDue({ next_due_at: "2026-11-14T01:00:00Z" }, TZ, now)).toBe("Overdue since Nov 13");
    expect(describeDue({ next_due_at: "2026-11-20T18:00:00Z" }, TZ, now)).toBe("Due Fri, Nov 20");
    expect(toCareTaskRow(task("t", null), TZ, now)).toMatchObject({ due: true, householdWide: true });
  });
});

describe("history timeline", () => {
  const meal = (id: string, at: string, amount: MealLog["amount_eaten"]) =>
    ({ id, logged_at: at, logged_by: "alex", amount_eaten: amount }) as MealLog;
  const data = {
    meals: [meal("m1", "2026-11-15T13:00:00Z", "half"), meal("m2", "2026-11-14T13:00:00Z", "none")],
    events: [{ id: "e1", occurred_at: "2026-11-15T14:00:00Z", logged_by: "jordan" } as HealthEvent],
    doses: [{ id: "d1", given_at: "2026-11-15T12:00:00Z", given_by: "alex", medication_id: "med" } as MedicationDose],
    weights: [{ id: "w1", measured_at: "2026-11-10T18:00:00Z", logged_by: null } as WeightLog],
    medications: [{ id: "med", name: "Carprofen" } as Medication],
  };

  it("merges all kinds newest first, keeping who logged each", () => {
    const t = buildTimeline(data);
    expect(t.map((e) => e.id)).toEqual(["e1", "m1", "d1", "m2", "w1"]);
    expect(t[0].by).toBe("jordan");
    const dose = t.find((e) => e.kind === "dose");
    expect(dose?.kind === "dose" && dose.medication?.name).toBe("Carprofen");
  });

  it("filters by type", () => {
    expect(buildTimeline(data, "meal").map((e) => e.id)).toEqual(["m1", "m2"]);
    expect(buildTimeline(data, "weight").map((e) => e.id)).toEqual(["w1"]);
  });

  it("parses the filter query parameter", () => {
    expect(parseTimelineFilter("dose")).toBe("dose");
    expect(parseTimelineFilter("bogus")).toBe("all");
    expect(parseTimelineFilter(undefined)).toBe("all");
  });
});

describe("datetime-local round trip in the household zone", () => {
  it("converts both ways", () => {
    expect(toLocalDateTimeInput("2026-11-15T14:02:00Z", TZ)).toBe("2026-11-15T08:02");
    expect(fromLocalDateTimeInput("2026-11-15T08:02", TZ)?.toISOString()).toBe("2026-11-15T14:02:00.000Z");
    expect(fromLocalDateTimeInput("not a date", TZ)).toBeNull();
  });
});
