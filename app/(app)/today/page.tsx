import type { Metadata } from "next";
import Link from "next/link";
import { History, Plus } from "lucide-react";
import { CareTaskList } from "@/components/care-task-list";
import { DoseCard, type DoseInfo } from "@/components/dose-card";
import { MealCard, type MealCardData } from "@/components/meal-card";
import { PetHeader } from "@/components/pet-header";
import { Button } from "@/components/ui/button";
import { sortTasks, tasksForPet, toCareTaskRow } from "@/lib/care-tasks";
import {
  loadCareTasks,
  loadDosesOnDate,
  loadFeedingPlans,
  loadLastDoses,
  loadMealLogsBetween,
  loadMedications,
  loadMemberNames,
} from "@/lib/data";
import { requireHousehold, requireUser, selectPet } from "@/lib/household";
import { matchMealLogToSlot } from "@/lib/meals";
import { daysRemaining, describeDaysRemaining, isAsNeeded } from "@/lib/medications";
import { PET_COLORS } from "@/lib/rules-config";
import { doseSlotsForDay, isMedicationOnDate, mealSlotsForDay, todayLocalDate } from "@/lib/schedule";
import { formatCalendarDate, formatDateTime, formatTime } from "@/lib/time";

export const metadata: Metadata = { title: "Today" };

export default async function TodayPage({ searchParams }: PageProps<"/today">) {
  const { pet: petParam } = await searchParams;
  const ctx = await requireHousehold();
  const pet = selectPet(ctx.pets, petParam);

  if (!pet) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold">Today</h1>
        <PetHeader pet={null} />
      </div>
    );
  }

  const { supabase } = await requireUser();
  const tz = ctx.household.timezone;
  const now = new Date();
  const today = todayLocalDate(tz, now);
  const accent = PET_COLORS[pet.species].solid;

  const [plans, meds, doses, tasks, names] = await Promise.all([
    loadFeedingPlans(supabase, pet.id),
    loadMedications(supabase, pet.id),
    loadDosesOnDate(supabase, pet.id, today),
    loadCareTasks(supabase, ctx.household.id),
    loadMemberNames(supabase, ctx.household.id),
  ]);
  const nameOf = (id: string | null) => (id && names[id]) || "someone";

  // Meals
  const slots = plans
    .flatMap((plan) => mealSlotsForDay(plan, today, tz).map((slot) => ({ plan, slot })))
    .sort((a, b) => a.slot.scheduledFor.localeCompare(b.slot.scheduledFor));
  const mealLogs = slots.length
    ? await loadMealLogsBetween(supabase, pet.id, slots[0].slot.scheduledFor, slots.at(-1)!.slot.scheduledFor)
    : [];
  const mealCards: MealCardData[] = slots.map(({ plan, slot }) => {
    const log = matchMealLogToSlot(mealLogs, plan.id, slot.scheduledFor);
    return {
      planId: plan.id,
      scheduledFor: slot.scheduledFor,
      timeLabel: formatTime(slot.scheduledFor, tz),
      foodName: plan.food_name,
      amountText: plan.amount_text,
      planLabel: plan.label,
      log: log
        ? { id: log.id, amount: log.amount_eaten, byName: nameOf(log.logged_by), atLabel: formatTime(log.logged_at, tz) }
        : null,
    };
  });

  // Medications
  const todaysMeds = meds.filter((m) => isMedicationOnDate(m, today));
  const asNeededIds = todaysMeds.filter(isAsNeeded).map((m) => m.id);
  const lastDoses = await loadLastDoses(supabase, asNeededIds);
  const doseInfo = (medId: string): DoseInfo[] =>
    doses
      .filter((d) => d.medication_id === medId)
      .map((d) => ({
        id: d.id,
        slot_index: d.slot_index,
        given_at: d.given_at,
        given_by: d.given_by,
        byName: nameOf(d.given_by),
        was_duplicate_confirmed: d.was_duplicate_confirmed,
      }));

  type DoseCardEntry = {
    key: string;
    sortKey: string;
    props: Pick<
      React.ComponentProps<typeof DoseCard>,
      "medication" | "slotIndex" | "timeLabel" | "dosesToday" | "lastGiven"
    >;
  };
  const doseCards = todaysMeds.flatMap((m): DoseCardEntry[] => {
    const medication = {
      id: m.id,
      name: m.name,
      strengthText: m.strength_text,
      directionsText: m.directions_text,
      dosesPerDay: m.doses_per_day,
      daysRemainingLabel: describeDaysRemaining(daysRemaining(m)),
    };
    const dosesToday = doseInfo(m.id);
    if (isAsNeeded(m)) {
      const last = lastDoses[m.id];
      return [
        {
          key: m.id,
          sortKey: "~",
          props: {
            medication,
            slotIndex: null,
            timeLabel: null,
            dosesToday,
            lastGiven: last ? { atLabel: formatDateTime(last.given_at, tz), byName: nameOf(last.given_by) } : null,
          },
        },
      ];
    }
    return doseSlotsForDay(m, today, tz).map((slot) => ({
      key: `${m.id}:${slot.slotIndex}`,
      sortKey: slot.scheduledFor ?? "~",
      props: {
        medication,
        slotIndex: slot.slotIndex,
        timeLabel: slot.scheduledFor ? formatTime(slot.scheduledFor, tz) : null,
        dosesToday,
        lastGiven: null,
      },
    }));
  });
  doseCards.sort((a, b) => a.sortKey.localeCompare(b.sortKey));

  const taskRows = sortTasks(tasksForPet(tasks, pet.id)).map((t) => toCareTaskRow(t, tz, now));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold">Today</h1>
          <p className="text-sm text-muted-foreground">{formatCalendarDate(today)}</p>
        </div>
        <Button variant="outline" render={<Link href={`/history?pet=${pet.id}`} />}>
          <History aria-hidden /> History
        </Button>
      </div>
      <PetHeader pet={pet} />

      <section aria-labelledby="meals-heading" className="flex flex-col gap-3">
        <h2 id="meals-heading" className="text-lg font-semibold">
          Meals
        </h2>
        {mealCards.length === 0 ? (
          <EmptyHint
            text={`No usual meals set for ${pet.name}. Set the usual food once, then check it off here.`}
            href={`/pets/${pet.id}/plans/new?pet=${pet.id}`}
            action="Add a feeding plan"
          />
        ) : (
          <ul className="flex flex-col gap-3">
            {mealCards.map((m) => (
              <MealCard key={`${m.planId}:${m.scheduledFor}`} data={m} petName={pet.name} accent={accent} />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="meds-heading" className="flex flex-col gap-3">
        <h2 id="meds-heading" className="text-lg font-semibold">
          Medications
        </h2>
        {doseCards.length === 0 ? (
          <EmptyHint
            text={`No medications today for ${pet.name}.`}
            href={`/pets/${pet.id}/medications/new?pet=${pet.id}`}
            action="Add a medication"
          />
        ) : (
          <ul className="flex flex-col gap-3">
            {doseCards.map((d) => (
              <DoseCard
                key={d.key}
                {...d.props}
                scheduledDate={today}
                petName={pet.name}
                timeZone={tz}
                accent={accent}
              />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="care-heading" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="care-heading" className="text-lg font-semibold">
            Care tasks
          </h2>
          <Button variant="ghost" size="sm" render={<Link href={`/log?pet=${pet.id}#care-tasks`} />}>
            Manage
          </Button>
        </div>
        <CareTaskList tasks={taskRows} emptyText={`No care tasks for ${pet.name}.`} />
      </section>
    </div>
  );
}

function EmptyHint({ text, href, action }: { text: string; href: string; action: string }) {
  return (
    <div className="rounded-xl border-2 border-dashed p-4">
      <p className="mb-3 text-sm">{text}</p>
      <Button variant="outline" render={<Link href={href} />}>
        <Plus aria-hidden /> {action}
      </Button>
    </div>
  );
}
