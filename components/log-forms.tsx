"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { saveCareTask } from "@/app/actions/care-tasks";
import { logExtraFood, logHealthEvent, logWeight } from "@/app/actions/logging";
import { FormMessage } from "@/components/form-message";
import { NativeSelect } from "@/components/native-select";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CARE_TASK_KINDS } from "@/lib/care-tasks";
import { initialFormState, type FormState } from "@/lib/form";
import { HEALTH_EVENT_TYPES } from "@/lib/health-events";
import { AMOUNT_EATEN_OPTIONS } from "@/lib/meals";
import type { CareTaskKind, HealthEventType, WeightUnit } from "@/lib/types";

/** Resets the form and shows a toast after each successful submit. */
function useSuccess(state: FormState, onSuccess?: () => void) {
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!state.ok) return;
    formRef.current?.reset();
    if (state.message) toast.success(state.message);
    onSuccess?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once per successful submit
  }, [state.ok]);
  return formRef;
}

export function HealthEventButtons({
  petId,
  petName,
  nowLocal,
  initialType = null,
  initialNotes,
}: {
  petId: string;
  petName: string;
  nowLocal: string;
  /** Opens the dialog for this type on load (used by "Log this" on the Check tab). */
  initialType?: HealthEventType | null;
  initialNotes?: string;
}) {
  const [type, setType] = useState<HealthEventType | null>(initialType);
  const [state, action] = useActionState(logHealthEvent, initialFormState);
  const formRef = useSuccess(state, () => setType(null));
  const label = HEALTH_EVENT_TYPES.find((t) => t.value === type)?.label;

  return (
    <>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {HEALTH_EVENT_TYPES.map((t) => (
          <Button key={t.value} type="button" variant="outline" className="h-auto min-h-14 whitespace-normal" onClick={() => setType(t.value)}>
            {t.label}
          </Button>
        ))}
      </div>
      <Dialog open={type !== null} onOpenChange={(open) => !open && setType(null)}>
        <DialogContent>
          <form ref={formRef} action={action} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>
                {label} · {petName}
              </DialogTitle>
              <DialogDescription>The time defaults to now. Change it if this happened earlier.</DialogDescription>
            </DialogHeader>
            <input type="hidden" name="pet_id" value={petId} />
            <input type="hidden" name="type" value={type ?? ""} />
            <FormMessage state={state.error ? state : {}} />
            <div className="grid gap-2">
              <Label htmlFor="occurred_at">When</Label>
              <Input id="occurred_at" name="occurred_at" type="datetime-local" defaultValue={nowLocal} max={nowLocal} required />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="event_notes">Notes (optional)</Label>
              <Textarea id="event_notes" name="notes" maxLength={2000} defaultValue={initialNotes} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setType(null)}>
                Cancel
              </Button>
              <SubmitButton pendingText="Saving...">Save</SubmitButton>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function ExtraFoodForm({
  petId,
  nowLocal,
  prefill,
}: {
  petId: string;
  nowLocal: string;
  /** Values carried over from the Check tab ("Log this" / "Log as meal"). */
  prefill?: { food_name?: string; ingredients_text?: string; is_treat?: boolean };
}) {
  const [state, action] = useActionState(logExtraFood, initialFormState);
  const formRef = useSuccess(state);
  return (
    <form ref={formRef} action={action} className="flex flex-col gap-4">
      <input type="hidden" name="pet_id" value={petId} />
      <FormMessage state={state.error ? state : {}} />
      <div className="grid gap-2">
        <Label htmlFor="food_name">What was eaten</Label>
        <Input id="food_name" name="food_name" required maxLength={120} placeholder="Chicken jerky" defaultValue={prefill?.food_name} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="grid gap-2">
          <Label htmlFor="amount_served_text">Amount</Label>
          <Input id="amount_served_text" name="amount_served_text" maxLength={60} placeholder="2 pieces" />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="amount_eaten">Amount eaten</Label>
          <NativeSelect id="amount_eaten" name="amount_eaten" defaultValue="all">
            {AMOUNT_EATEN_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" name="is_treat" className="size-5" defaultChecked={prefill?.is_treat ?? true} />
        Treat or human snack
      </label>
      <div className="grid gap-2">
        <Label htmlFor="food_ingredients">Ingredients (optional)</Label>
        <Textarea
          id="food_ingredients"
          name="ingredients_text"
          maxLength={4000}
          placeholder="chicken, glycerin, salt"
          defaultValue={prefill?.ingredients_text}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="food_logged_at">When</Label>
        <Input id="food_logged_at" name="logged_at" type="datetime-local" defaultValue={nowLocal} required />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="food_notes">Notes (optional)</Label>
        <Input id="food_notes" name="notes" maxLength={2000} />
      </div>
      <SubmitButton pendingText="Saving...">Log food</SubmitButton>
    </form>
  );
}

export function WeightForm({ petId, defaultUnit, today }: { petId: string; defaultUnit: WeightUnit; today: string }) {
  const [state, action] = useActionState(logWeight, initialFormState);
  const formRef = useSuccess(state);
  return (
    <form ref={formRef} action={action} className="flex flex-col gap-4">
      <input type="hidden" name="pet_id" value={petId} />
      <FormMessage state={state.error ? state : {}} />
      <div className="grid grid-cols-[1fr_auto] gap-3">
        <div className="grid gap-2">
          <Label htmlFor="weight">Weight</Label>
          <Input id="weight" name="weight" type="number" inputMode="decimal" step="0.01" min="0.01" max="400" required />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="unit">Unit</Label>
          <NativeSelect id="unit" name="unit" defaultValue={defaultUnit} className="w-24">
            <option value="lb">lb</option>
            <option value="kg">kg</option>
          </NativeSelect>
        </div>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="weight_date">Date</Label>
        <Input id="weight_date" name="date" type="date" defaultValue={today} max={today} required />
      </div>
      <SubmitButton pendingText="Saving...">Save weight</SubmitButton>
    </form>
  );
}

export interface CareTaskFormValues {
  id: string;
  title: string;
  kind: CareTaskKind;
  pet_id: string | null;
  recurrence_days: number;
}

export function CareTaskForm({
  pets,
  defaultPetId,
  task,
  today,
  onDone,
}: {
  pets: { id: string; name: string }[];
  defaultPetId: string | null;
  task?: CareTaskFormValues;
  today: string;
  onDone?: () => void;
}) {
  const [state, action] = useActionState(saveCareTask, initialFormState);
  const formRef = useSuccess(state, onDone);
  const p = task?.id ?? "new";
  return (
    <form ref={formRef} action={action} className="flex flex-col gap-4">
      {task && <input type="hidden" name="task_id" value={task.id} />}
      <FormMessage state={state.error ? state : {}} />
      <div className="grid gap-2">
        <Label htmlFor={`task_title_${p}`}>Task</Label>
        <Input id={`task_title_${p}`} name="title" defaultValue={task?.title} required maxLength={120} placeholder="Brush teeth" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="grid gap-2">
          <Label htmlFor={`task_kind_${p}`}>Type</Label>
          <NativeSelect id={`task_kind_${p}`} name="kind" defaultValue={task?.kind ?? "grooming"}>
            {CARE_TASK_KINDS.map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`task_pet_${p}`}>For</Label>
          <NativeSelect id={`task_pet_${p}`} name="pet_id" defaultValue={task ? (task.pet_id ?? "household") : (defaultPetId ?? "household")}>
            {pets.map((pet) => (
              <option key={pet.id} value={pet.id}>
                {pet.name} only
              </option>
            ))}
            <option value="household">Whole household</option>
          </NativeSelect>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="grid gap-2">
          <Label htmlFor={`task_every_${p}`}>Repeat every (days)</Label>
          <Input
            id={`task_every_${p}`}
            name="recurrence_days"
            type="number"
            inputMode="numeric"
            min="1"
            max="365"
            step="1"
            defaultValue={task?.recurrence_days ?? 7}
            required
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`task_last_${p}`}>Last done (optional)</Label>
          <Input id={`task_last_${p}`} name="last_done_date" type="date" max={today} />
        </div>
      </div>
      <SubmitButton pendingText="Saving...">{task ? "Save task" : "Add task"}</SubmitButton>
    </form>
  );
}
