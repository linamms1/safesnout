import type { Metadata } from "next";
import Link from "next/link";
import { History } from "lucide-react";
import { CareTaskManager } from "@/components/care-task-manager";
import { CareTaskForm, ExtraFoodForm, HealthEventButtons, WeightForm } from "@/components/log-forms";
import { PetHeader } from "@/components/pet-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { describeDue, sortTasks, tasksForPet } from "@/lib/care-tasks";
import { loadCareTasks } from "@/lib/data";
import { requireHousehold, requireUser, selectPet } from "@/lib/household";
import { todayLocalDate } from "@/lib/schedule";
import { toLocalDateTimeInput } from "@/lib/time";
import { prefillParam } from "@/lib/prefill";

export const metadata: Metadata = { title: "Log" };

export default async function LogPage({ searchParams }: PageProps<"/log">) {
  const sp = await searchParams;
  const petParam = sp.pet;
  // Optional values from the Check tab ("Log this", "Log as meal").
  const foodPrefill = {
    food_name: prefillParam(sp.food, 120),
    ingredients_text: prefillParam(sp.ingredients, 4000),
    is_treat: sp.meal === "1" ? false : undefined,
  };
  const eventNote = prefillParam(sp.note, 2000);
  const ctx = await requireHousehold();
  const pet = selectPet(ctx.pets, petParam);

  if (!pet) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold">Log</h1>
        <PetHeader pet={null} />
      </div>
    );
  }

  const { supabase } = await requireUser();
  const tz = ctx.household.timezone;
  const now = new Date();
  const nowLocal = toLocalDateTimeInput(now, tz);
  const today = todayLocalDate(tz, now);
  const tasks = sortTasks(tasksForPet(await loadCareTasks(supabase, ctx.household.id), pet.id));
  const pets = ctx.pets.map((p) => ({ id: p.id, name: p.name }));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-end justify-between gap-2">
        <h1 className="text-2xl font-semibold">Log</h1>
        <Button variant="outline" render={<Link href={`/history?pet=${pet.id}`} />}>
          <History aria-hidden /> History
        </Button>
      </div>
      <PetHeader pet={pet} />

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Something happened</CardTitle>
          <CardDescription>Tap what you noticed in {pet.name}. You can add a note and change the time.</CardDescription>
        </CardHeader>
        <CardContent>
          <HealthEventButtons
            petId={pet.id}
            petName={pet.name}
            nowLocal={nowLocal}
            initialType={sp.event === "other" ? "other" : null}
            initialNotes={eventNote}
          />
        </CardContent>
      </Card>

      <Card id="extra-food">
        <CardHeader>
          <CardTitle className="text-lg">Extra food or treat</CardTitle>
          <CardDescription>Anything outside the usual meals. Usual meals are checked off on Today.</CardDescription>
        </CardHeader>
        <CardContent>
          <ExtraFoodForm petId={pet.id} nowLocal={nowLocal} prefill={foodPrefill} />
        </CardContent>
      </Card>

      <Card id="log-weight">
        <CardHeader>
          <CardTitle className="text-lg">Weight</CardTitle>
        </CardHeader>
        <CardContent>
          <WeightForm petId={pet.id} defaultUnit={pet.weight_unit} today={today} />
        </CardContent>
      </Card>

      <Card id="care-tasks">
        <CardHeader>
          <CardTitle className="text-lg">Care tasks</CardTitle>
          <CardDescription>
            Grooming, dental care, nails, and more. A task for one pet only shows on that pet&apos;s screens.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <CareTaskManager
            pets={pets}
            today={today}
            tasks={tasks.map((t) => ({
              id: t.id,
              title: t.title,
              kind: t.kind,
              pet_id: t.pet_id,
              recurrence_days: t.recurrence_days,
              dueLabel: describeDue(t, tz, now),
              forLabel: t.pet_id ? `${pet.name} only` : "Whole household",
            }))}
          />
          <details className="rounded-lg border p-3">
            <summary className="flex min-h-11 cursor-pointer items-center font-medium">Add a care task</summary>
            <div className="pt-3">
              <CareTaskForm pets={pets} defaultPetId={pet.id} today={today} />
            </div>
          </details>
        </CardContent>
      </Card>
    </div>
  );
}
