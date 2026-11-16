"use client";

import { useActionState, useState } from "react";
import { saveFeedingPlan } from "@/app/actions/feeding";
import { FormMessage } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { TimeListInput } from "@/components/time-list-input";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { initialFormState } from "@/lib/form";
import type { FeedingPlan } from "@/lib/types";

/** Values carried over from a barcode scan on the Check tab (new plans only). */
export interface FeedingPlanPrefill {
  food_name?: string;
  food_barcode?: string;
  ingredients_text?: string;
}

export function FeedingPlanForm({ petId, plan, prefill }: { petId: string; plan?: FeedingPlan; prefill?: FeedingPlanPrefill }) {
  const [state, action] = useActionState(saveFeedingPlan, initialFormState);
  const [count, setCount] = useState(plan?.meal_times.length || 1);

  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="pet_id" value={petId} />
      {plan && <input type="hidden" name="plan_id" value={plan.id} />}
      <input type="hidden" name="meals_per_day" value={count} />
      <input type="hidden" name="food_barcode" value={plan?.food_barcode ?? prefill?.food_barcode ?? ""} />
      <FormMessage state={state} />

      <div className="grid gap-2">
        <Label htmlFor="food_name">Food name</Label>
        <Input id="food_name" name="food_name" defaultValue={plan?.food_name ?? prefill?.food_name} required maxLength={120} placeholder="Salmon & Rice Adult" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="amount_text">Amount per meal</Label>
        <Input id="amount_text" name="amount_text" defaultValue={plan?.amount_text ?? ""} maxLength={60} placeholder="1 cup" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="label">Label (optional)</Label>
        <Input id="label" name="label" defaultValue={plan?.label ?? ""} maxLength={60} placeholder="Dry food" />
      </div>

      <TimeListInput
        name="meal_times"
        label={`Meal times (${count} ${count === 1 ? "meal" : "meals"} per day)`}
        itemLabel="Meal time"
        initial={plan?.meal_times ?? ["07:30", "18:00"]}
        onCountChange={setCount}
      />

      <div className="grid gap-2">
        <Label htmlFor="ingredients_text">Ingredients (optional)</Label>
        <Textarea
          id="ingredients_text"
          name="ingredients_text"
          defaultValue={plan?.ingredients_text ?? prefill?.ingredients_text ?? ""}
          maxLength={4000}
          placeholder="Copy from the bag: salmon, rice, oatmeal, ..."
        />
      </div>

      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" name="active" defaultChecked={plan?.active ?? true} className="size-5" />
        Active (shows on Today)
      </label>

      <SubmitButton pendingText="Saving...">{plan ? "Save plan" : "Add plan"}</SubmitButton>
    </form>
  );
}
