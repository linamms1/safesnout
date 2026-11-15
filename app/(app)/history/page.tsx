import type { Metadata } from "next";
import Link from "next/link";
import { Activity, Pill, Scale, Utensils } from "lucide-react";
import { DeleteMealButton } from "@/components/delete-meal-button";
import { PetHeader } from "@/components/pet-header";
import { loadHistory, loadMedications, loadMemberNames } from "@/lib/data";
import { healthEventLabel } from "@/lib/health-events";
import { buildTimeline, parseTimelineFilter, TIMELINE_FILTERS, type TimelineEntry } from "@/lib/history";
import { requireHousehold, requireUser, selectPet } from "@/lib/household";
import { amountLabel } from "@/lib/meals";
import { HISTORY_DAYS_DEFAULT } from "@/lib/rules-config";
import { daysAgoIso, formatDateTime, formatInTimeZone } from "@/lib/time";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "History" };

const ICONS = { meal: Utensils, health: Activity, dose: Pill, weight: Scale } as const;

export default async function HistoryPage({ searchParams }: PageProps<"/history">) {
  const sp = await searchParams;
  const ctx = await requireHousehold();
  const pet = selectPet(ctx.pets, sp.pet);
  const filter = parseTimelineFilter(sp.type);

  if (!pet) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold">History</h1>
        <PetHeader pet={null} />
      </div>
    );
  }

  const { supabase } = await requireUser();
  const tz = ctx.household.timezone;
  const since = daysAgoIso(HISTORY_DAYS_DEFAULT);
  const [history, medications, names] = await Promise.all([
    loadHistory(supabase, pet.id, since),
    loadMedications(supabase, pet.id),
    loadMemberNames(supabase, ctx.household.id),
  ]);
  const entries = buildTimeline({ ...history, medications }, filter);
  const who = (id: string | null) => (id && names[id]) || "someone";

  // Group by local day for easier scanning.
  const days = new Map<string, TimelineEntry[]>();
  for (const e of entries) {
    const day = formatInTimeZone(e.at, tz, "EEEE, MMM d");
    days.set(day, [...(days.get(day) ?? []), e]);
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">History</h1>
      <PetHeader pet={pet} />

      <nav aria-label="Filter history" className="-mx-4 overflow-x-auto px-4">
        <ul className="flex gap-2">
          {TIMELINE_FILTERS.map((f) => {
            const active = f.value === filter;
            return (
              <li key={f.value}>
                <Link
                  href={`/history?pet=${pet.id}${f.value === "all" ? "" : `&type=${f.value}`}`}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 items-center rounded-full border-2 px-4 text-sm font-medium whitespace-nowrap",
                    active ? "border-foreground bg-foreground text-background" : "bg-background",
                  )}
                >
                  {f.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <p className="text-sm text-muted-foreground">Last {HISTORY_DAYS_DEFAULT} days, newest first.</p>

      {entries.length === 0 ? (
        <p className="rounded-xl border-2 border-dashed p-6 text-center text-sm">Nothing logged yet for {pet.name}.</p>
      ) : (
        [...days.entries()].map(([day, list]) => (
          <section key={day} aria-label={day} className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold text-muted-foreground">{day}</h2>
            <ul className="flex flex-col gap-2" data-testid="timeline">
              {list.map((e) => {
                const Icon = ICONS[e.kind];
                const time = formatInTimeZone(e.at, tz, "h:mm a");
                return (
                  <li key={`${e.kind}:${e.id}`} className="flex items-start gap-3 rounded-xl border bg-card p-3" data-kind={e.kind}>
                    <Icon className="mt-0.5 size-5 shrink-0" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <EntryText entry={e} />
                      <p className="text-xs text-muted-foreground">
                        {time} · logged by {who(e.by)}
                      </p>
                    </div>
                    {e.kind === "meal" && (
                      <DeleteMealButton
                        logId={e.id}
                        description={`${e.meal.food_name}, ${amountLabel(e.meal.amount_eaten).toLowerCase()}, ${formatDateTime(e.at, tz)}`}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}

function EntryText({ entry: e }: { entry: TimelineEntry }) {
  switch (e.kind) {
    case "meal":
      return (
        <>
          <p className="font-medium">
            {e.meal.is_treat ? "Treat: " : "Meal: "}
            {e.meal.food_name}
            {e.meal.amount_served_text ? ` (${e.meal.amount_served_text})` : ""}
          </p>
          <p className="text-sm" data-testid="meal-amount">
            {amountLabel(e.meal.amount_eaten)}
          </p>
          {e.meal.notes && <p className="text-sm text-muted-foreground">{e.meal.notes}</p>}
        </>
      );
    case "health":
      return (
        <>
          <p className="font-medium">{healthEventLabel(e.event.type)}</p>
          {e.event.notes && <p className="text-sm">{e.event.notes}</p>}
        </>
      );
    case "dose":
      return (
        <>
          <p className="font-medium">
            Medication: {e.medication?.name ?? "Removed medication"}
            {e.medication?.strength_text ? ` · ${e.medication.strength_text}` : ""}
          </p>
          {e.dose.was_duplicate_confirmed && <p className="text-sm text-amber-900">Extra dose (confirmed)</p>}
        </>
      );
    case "weight":
      return (
        <p className="font-medium">
          Weight: {e.weight.weight} {e.weight.unit}
        </p>
      );
  }
}
