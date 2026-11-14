import { describe, expect, it } from "vitest";
import seedJson from "@/data/seed_demo.json";
import { buildDemoPayload, parseDemoSeed, seedOwnerEmail } from "@/lib/seed/build-demo-payload";
import { localHHMM } from "@/lib/seed/relative-time";
import { formatTime, localDateString } from "@/lib/time";

const seed = parseDemoSeed(seedJson);
const TZ = seed.household.timezone;

function counter() {
  let n = 0;
  return () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
}

// 2026-11-14 10:00 Chicago: after breakfast logs (07:32) but before dinner (18:07).
const MORNING = new Date("2026-11-14T16:00:00Z");
// 2026-11-14 22:00 Chicago: after every "today" record.
const NIGHT = new Date("2026-11-15T04:00:00Z");

describe("seed file", () => {
  it("parses and names Alex as the owner", () => {
    expect(seed.household.timezone).toBe("America/Chicago");
    const alex = seed.household_members.find((m) => m.key === "alex")!;
    expect(seedOwnerEmail(seed)).toBe(alex.email.toLowerCase());
  });
});

describe("buildDemoPayload", () => {
  const { payload, summary } = buildDemoPayload(seed, { now: NIGHT, newId: counter() });

  it("keeps every record from the seed (no invented data)", () => {
    expect(payload.pets.map((p) => p.name)).toEqual(["Pepper", "Miso", "Biscuit", "Luna"]);
    expect(payload.household_members).toHaveLength(seed.household_members.length);
    expect(payload.pet_allergies).toHaveLength(seed.pet_allergies.length);
    expect(payload.feeding_plans).toHaveLength(seed.feeding_plans.length);
    expect(payload.meal_logs).toHaveLength(seed.meal_logs.length);
    expect(payload.health_events).toHaveLength(seed.health_events.length);
    expect(payload.weight_logs).toHaveLength(seed.weight_logs.length);
    expect(payload.medications).toHaveLength(seed.medications.length);
    expect(payload.medication_doses).toHaveLength(seed.medication_doses.length);
    expect(payload.care_tasks).toHaveLength(seed.care_tasks.length);
    expect(summary.skipped_future_records).toBe(0);
  });

  it("strips non-column fields", () => {
    const all = JSON.stringify(payload);
    expect(all).not.toContain('"key"');
    expect(all).not.toContain("only_if_past");
    expect(all.match(/"\w+_key":/g)).toEqual(['"demo_key":']);
    expect(payload.household.demo_key).toBe(seed.household.key);
  });

  it("resolves *_key references to the generated ids", () => {
    const pepper = payload.pets.find((p) => p.name === "Pepper")!;
    const alex = payload.household_members.find((m) => m.display_name === "Alex Rivera")!;
    const pepperLogs = payload.meal_logs.filter((l) => l.pet_id === pepper.id);
    expect(pepperLogs.length).toBeGreaterThan(0);
    const plan = payload.feeding_plans.find((f) => f.id === pepperLogs[0].plan_id)!;
    expect(plan.pet_id).toBe(pepper.id);
    expect(payload.meal_logs.some((l) => l.logged_by === alex.id)).toBe(true);
    const ids = new Set(payload.pets.map((p) => p.id));
    expect(payload.meal_logs.every((l) => ids.has(l.pet_id))).toBe(true);
    const householdTask = payload.care_tasks.find((t) => t.title === "Replace water fountain filter")!;
    expect(householdTask.pet_id).toBeNull();
  });

  it("keeps created_at from the seed (pets older than 24 hours)", () => {
    for (const pet of payload.pets) {
      expect(NIGHT.getTime() - new Date(pet.created_at!).getTime()).toBeGreaterThan(24 * 3600 * 1000);
    }
  });

  it("does not decrement quantity_on_hand for seeded doses", () => {
    const carprofen = payload.medications.find((m) => m.name === "Carprofen")!;
    expect(carprofen.quantity_on_hand).toBe(6);
  });

  it("maps dose scheduled_for to local date + slot index", () => {
    for (const dose of payload.medication_doses) {
      const med = payload.medications.find((m) => m.id === dose.medication_id)!;
      expect(med.dose_times[dose.slot_index]).toBe(localHHMM(new Date(dose.scheduled_for), TZ));
      expect(dose.scheduled_date).toBe(localDateString(dose.scheduled_for, TZ));
    }
    expect(payload.medication_doses.filter((d) => d.was_duplicate_confirmed)).toHaveLength(1);
  });

  it("stores timestamps in UTC that display at the seed local time", () => {
    const pepper = payload.pets.find((p) => p.name === "Pepper")!;
    // Seed "-1d@18:14": Pepper's dinner log yesterday.
    const dinner = payload.meal_logs.find(
      (l) => l.pet_id === pepper.id && l.notes === "Barely touched dinner, scratching a lot.",
    )!;
    expect(dinner.logged_at.endsWith("Z")).toBe(true);
    expect(formatTime(dinner.logged_at, TZ)).toBe("6:14 PM");
    expect(localDateString(dinner.logged_at, TZ)).toBe("2026-11-13");
  });

  it("links members that already have accounts", () => {
    const alexEmail = seedOwnerEmail(seed);
    const { payload: p, summary: s } = buildDemoPayload(seed, {
      now: NIGHT,
      userIdsByEmail: { [alexEmail]: "11111111-1111-4111-8111-111111111111" },
    });
    expect(p.household_members.find((m) => m.email.toLowerCase() === alexEmail)!.user_id).toBe(
      "11111111-1111-4111-8111-111111111111",
    );
    expect(s.members_linked_to_accounts).toBe(1);
  });
});

describe("only_if_past", () => {
  it("skips records whose time has not happened yet", () => {
    const { payload, summary } = buildDemoPayload(seed, { now: MORNING, newId: counter() });
    expect(seed.meal_logs.filter((l) => l.only_if_past)).toHaveLength(4);
    // In the morning only the two dinner logs (18:07 / 18:37) are still in the future.
    expect(summary.skipped_future_records).toBe(2);
    expect(payload.meal_logs).toHaveLength(seed.meal_logs.length - 2);
    for (const log of payload.meal_logs) {
      expect(new Date(log.logged_at).getTime()).toBeLessThanOrEqual(MORNING.getTime());
    }
  });
});

describe("validation", () => {
  it("rejects unknown references", () => {
    const broken = structuredClone(seedJson) as typeof seedJson;
    broken.health_events[0].pet_key = "nobody";
    expect(() => buildDemoPayload(parseDemoSeed(broken), { now: NIGHT })).toThrow(/Unknown pet key/);
  });

  it("rejects species other than dog or cat", () => {
    const broken = structuredClone(seedJson) as unknown as { pets: { species: string }[] };
    broken.pets[0].species = "rabbit";
    expect(() => parseDemoSeed(broken)).toThrow();
  });
});
