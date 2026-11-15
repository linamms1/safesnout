"use client";

import { useOptimistic, useState, useTransition } from "react";
import { CheckCircle2, Circle, ChevronDown, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { deleteMealLog, logPlannedMeal } from "@/app/actions/logging";
import { Button } from "@/components/ui/button";
import { AMOUNT_EATEN_OPTIONS, amountLabel } from "@/lib/meals";
import { UNDO_TOAST_MS } from "@/lib/rules-config";
import type { AmountEaten } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface MealCardData {
  planId: string;
  scheduledFor: string;
  timeLabel: string;
  foodName: string;
  amountText: string | null;
  planLabel: string | null;
  log: { id: string; amount: AmountEaten; byName: string; atLabel: string } | null;
}

type Optimistic = { state: "idle" } | { state: "logging"; amount: AmountEaten } | { state: "removing" };

/**
 * One planned meal. Tap the card = logged as "ate all" (1 tap). "Other amount"
 * then a choice = 2 taps. Logged meals can be changed or undone.
 */
export function MealCard({ data, petName, accent }: { data: MealCardData; petName: string; accent: string }) {
  const [pending, startTransition] = useTransition();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [optimistic, setOptimistic] = useOptimistic<Optimistic, Optimistic>({ state: "idle" }, (_s, next) => next);

  const shownAmount: AmountEaten | null =
    optimistic.state === "logging" ? optimistic.amount : optimistic.state === "removing" ? null : (data.log?.amount ?? null);
  const logged = shownAmount !== null;
  const mealName = `${petName}'s ${data.timeLabel} meal`;

  function log(amount: AmountEaten) {
    setPickerOpen(false);
    const wasLogged = Boolean(data.log);
    startTransition(async () => {
      setOptimistic({ state: "logging", amount });
      const res = await logPlannedMeal({ planId: data.planId, scheduledFor: data.scheduledFor, amountEaten: amount });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      if (wasLogged) {
        toast.success(`${mealName} changed to "${amountLabel(amount).toLowerCase()}".`);
      } else {
        const logId = res.logId;
        toast.success(`Logged ${mealName}: ${amountLabel(amount).toLowerCase()}.`, {
          duration: UNDO_TOAST_MS,
          action: { label: "Undo", onClick: () => undo(logId) },
        });
      }
    });
  }

  function undo(logId: string) {
    startTransition(async () => {
      setOptimistic({ state: "removing" });
      const res = await deleteMealLog(logId);
      if (!res.ok) toast.error(res.error);
      else toast.success(`Removed the log for ${mealName}.`);
    });
  }

  const subtitle = [data.foodName, data.amountText].filter(Boolean).join(" · ");

  return (
    <li
      className={cn("rounded-xl border-2 bg-card", logged && "bg-green-50")}
      style={{ borderLeftWidth: 6, borderLeftColor: accent }}
      data-testid="meal-card"
      data-logged={logged ? "true" : "false"}
    >
      {logged ? (
        <div className="flex min-h-16 items-start gap-3 p-3">
          <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-green-700" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">
              {data.timeLabel}
              {data.planLabel ? ` · ${data.planLabel}` : ""}
            </p>
            <p className="text-sm">{subtitle}</p>
            <p className="mt-1 text-sm font-medium text-green-900" role="status">
              {amountLabel(shownAmount)}
              {data.log && optimistic.state === "idle" ? ` · logged by ${data.log.byName} at ${data.log.atLabel}` : " · saving..."}
            </p>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => log("all")}
          disabled={pending}
          className="flex min-h-16 w-full items-start gap-3 rounded-t-xl p-3 text-left hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          aria-label={`Log ${mealName} (${subtitle}) as ate all`}
        >
          <Circle className="mt-0.5 size-6 shrink-0 text-muted-foreground" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">
              {data.timeLabel}
              {data.planLabel ? ` · ${data.planLabel}` : ""}
            </span>
            <span className="block text-sm">{subtitle}</span>
            <span className="mt-1 block text-sm text-muted-foreground">Tap to log as ate all</span>
          </span>
        </button>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t px-3 py-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-expanded={pickerOpen}
          onClick={() => setPickerOpen((o) => !o)}
          disabled={pending}
        >
          {logged ? "Change amount" : "Other amount"} <ChevronDown aria-hidden />
        </Button>
        {logged && data.log && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => undo(data.log!.id)}
            disabled={pending}
            aria-label={`Undo ${mealName} log`}
          >
            <Undo2 aria-hidden /> Undo
          </Button>
        )}
      </div>

      {pickerOpen && (
        <div role="group" aria-label={`How much of ${mealName} was eaten`} className="grid grid-cols-2 gap-2 px-3 pb-3 sm:grid-cols-5">
          {AMOUNT_EATEN_OPTIONS.map((o) => (
            <Button
              key={o.value}
              type="button"
              variant={shownAmount === o.value ? "default" : "outline"}
              onClick={() => log(o.value)}
              disabled={pending}
              aria-pressed={shownAmount === o.value}
            >
              {o.label}
            </Button>
          ))}
        </div>
      )}
    </li>
  );
}
