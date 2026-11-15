import Link from "next/link";
import { Pencil, Plus } from "lucide-react";
import { setFeedingPlanActive } from "@/app/actions/feeding";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { daysRemaining, describeDaysRemaining, isAsNeeded } from "@/lib/medications";
import { formatCalendarDate, formatInTimeZone } from "@/lib/time";
import type { FeedingPlan, Medication, Pet, WeightLog } from "@/lib/types";

function to12h(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function FeedingPlansCard({ pet, plans }: { pet: Pet; plans: FeedingPlan[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Feeding plans</CardTitle>
        <CardDescription>Usual meals. Active plans appear on Today as check-off cards.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {plans.length === 0 && <p className="text-sm text-muted-foreground">No feeding plans yet.</p>}
        <ul className="flex flex-col gap-2">
          {plans.map((plan) => (
            <li key={plan.id} className="flex items-start gap-2 rounded-lg border p-3" data-testid="feeding-plan">
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  {plan.food_name}
                  {plan.label && <span className="text-muted-foreground"> · {plan.label}</span>}
                  {!plan.active && (
                    <Badge variant="secondary" className="ml-2">
                      Paused
                    </Badge>
                  )}
                </p>
                <p className="text-sm">
                  {[plan.amount_text, `${plan.meals_per_day}× a day`, plan.meal_times.map(to12h).join(", ")]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <form action={setFeedingPlanActive}>
                <input type="hidden" name="plan_id" value={plan.id} />
                <input type="hidden" name="active" value={plan.active ? "false" : "true"} />
                <Button type="submit" variant="ghost" size="sm">
                  {plan.active ? "Pause" : "Resume"}
                </Button>
              </form>
              <Button
                variant="outline"
                size="icon"
                render={<Link href={`/pets/${pet.id}/plans/${plan.id}?pet=${pet.id}`} aria-label={`Edit ${plan.food_name}`} />}
              >
                <Pencil aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
        <Button variant="outline" className="w-fit" render={<Link href={`/pets/${pet.id}/plans/new?pet=${pet.id}`} />}>
          <Plus aria-hidden /> Add feeding plan
        </Button>
      </CardContent>
    </Card>
  );
}

export function MedicationsCard({ pet, medications }: { pet: Pet; medications: Medication[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Medications</CardTitle>
        <CardDescription>Exactly as written on the label or by your vet. SafeSnout never suggests a dose.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {medications.length === 0 && <p className="text-sm text-muted-foreground">No medications yet.</p>}
        <ul className="flex flex-col gap-2">
          {medications.map((m) => (
            <li key={m.id} className="flex items-start gap-2 rounded-lg border p-3" data-testid="medication">
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  {m.name}
                  {m.strength_text && <span className="text-muted-foreground"> · {m.strength_text}</span>}
                  {!m.active && (
                    <Badge variant="secondary" className="ml-2">
                      Inactive
                    </Badge>
                  )}
                </p>
                {m.directions_text && <p className="text-sm">{m.directions_text}</p>}
                <p className="text-sm text-muted-foreground">
                  {isAsNeeded(m) ? "As needed" : `${m.doses_per_day}× a day at ${m.dose_times.map(to12h).join(", ")}`}
                  {m.quantity_on_hand !== null && ` · ${m.quantity_on_hand} on hand`}
                  {` · Supply: ${describeDaysRemaining(daysRemaining(m))}`}
                </p>
                {(m.start_date || m.end_date) && (
                  <p className="text-xs text-muted-foreground">
                    {m.start_date && `From ${formatCalendarDate(m.start_date)}`}
                    {m.end_date && ` until ${formatCalendarDate(m.end_date)}`}
                  </p>
                )}
              </div>
              <Button
                variant="outline"
                size="icon"
                render={<Link href={`/pets/${pet.id}/medications/${m.id}?pet=${pet.id}`} aria-label={`Edit ${m.name}`} />}
              >
                <Pencil aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
        <Button variant="outline" className="w-fit" render={<Link href={`/pets/${pet.id}/medications/new?pet=${pet.id}`} />}>
          <Plus aria-hidden /> Add medication
        </Button>
      </CardContent>
    </Card>
  );
}

export function WeightsCard({
  pet,
  weights,
  names,
  timeZone,
}: {
  pet: Pet;
  weights: WeightLog[];
  names: Record<string, string>;
  timeZone: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Recent weights</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {weights.length === 0 ? (
          <p className="text-sm text-muted-foreground">No weights logged yet.</p>
        ) : (
          <ul className="flex flex-col divide-y" aria-label={`${pet.name}'s recent weights`}>
            {weights.map((w) => (
              <li key={w.id} className="flex justify-between gap-2 py-2 text-sm" data-testid="weight-row">
                <span className="font-medium">
                  {w.weight} {w.unit}
                </span>
                <span className="text-muted-foreground">
                  {formatInTimeZone(w.measured_at, timeZone, "MMM d, yyyy")}
                  {w.logged_by && names[w.logged_by] ? ` · ${names[w.logged_by]}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
        <Button variant="outline" className="w-fit" render={<Link href={`/log?pet=${pet.id}#log-weight`} />}>
          <Plus aria-hidden /> Log weight
        </Button>
      </CardContent>
    </Card>
  );
}
