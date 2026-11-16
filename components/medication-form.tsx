"use client";

import { useActionState, useState } from "react";
import { saveMedication } from "@/app/actions/medications";
import { FormMessage } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { TimeListInput } from "@/components/time-list-input";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { initialFormState } from "@/lib/form";
import type { Medication } from "@/lib/types";

/**
 * Every field is typed by the owner (copied from the label or the vet's
 * instructions). SafeSnout never suggests or calculates a dose.
 */
/** Fields confirmed by the owner from a label scan on the Check tab (new medications only). */
export interface MedicationPrefill {
  name?: string;
  strength_text?: string;
  directions_text?: string;
  quantity_on_hand?: string;
}

export function MedicationForm({ petId, medication, prefill }: { petId: string; medication?: Medication; prefill?: MedicationPrefill }) {
  const [state, action] = useActionState(saveMedication, initialFormState);
  const [asNeeded, setAsNeeded] = useState(medication ? medication.doses_per_day === null : false);
  const [count, setCount] = useState(medication?.dose_times.length || 1);

  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="pet_id" value={petId} />
      {medication && <input type="hidden" name="medication_id" value={medication.id} />}
      <FormMessage state={state} />

      <div className="grid gap-2">
        <Label htmlFor="name">Medication name</Label>
        <Input id="name" name="name" defaultValue={medication?.name ?? prefill?.name} required maxLength={120} placeholder="Carprofen" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="strength_text">Strength (from the label)</Label>
        <Input id="strength_text" name="strength_text" defaultValue={medication?.strength_text ?? prefill?.strength_text ?? ""} maxLength={120} placeholder="25 mg chewable tablet" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="form">Form</Label>
        <Input id="form" name="form" defaultValue={medication?.form ?? ""} maxLength={60} placeholder="tablet, capsule, liquid..." />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="directions_text">Directions (copy exactly from the label or your vet)</Label>
        <Textarea id="directions_text" name="directions_text" defaultValue={medication?.directions_text ?? prefill?.directions_text ?? ""} maxLength={2000} />
        <p className="text-xs text-muted-foreground">SafeSnout shows this text as you typed it. It never suggests or changes a dose.</p>
      </div>

      <label className="flex min-h-11 items-center gap-3">
        <input
          type="checkbox"
          name="as_needed"
          checked={asNeeded}
          onChange={(e) => setAsNeeded(e.target.checked)}
          className="size-5"
        />
        As needed (no fixed schedule)
      </label>

      {!asNeeded && (
        <TimeListInput
          name="dose_times"
          label={`Dose times (${count} ${count === 1 ? "dose" : "doses"} per day)`}
          itemLabel="Dose time"
          initial={medication?.dose_times ?? ["08:00"]}
          max={24}
          onCountChange={setCount}
        />
      )}

      <div className="grid grid-cols-2 gap-3">
        <div className="grid gap-2">
          <Label htmlFor="quantity_per_dose">Quantity per dose</Label>
          <Input
            id="quantity_per_dose"
            name="quantity_per_dose"
            type="number"
            inputMode="decimal"
            step="any"
            min="0"
            defaultValue={medication?.quantity_per_dose ?? ""}
            placeholder="1"
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="quantity_on_hand">Quantity on hand</Label>
          <Input
            id="quantity_on_hand"
            name="quantity_on_hand"
            type="number"
            inputMode="decimal"
            step="any"
            min="0"
            defaultValue={medication?.quantity_on_hand ?? prefill?.quantity_on_hand ?? ""}
            placeholder="30"
          />
        </div>
      </div>
      <p className="-mt-3 text-xs text-muted-foreground">
        Used only to count how many days of supply are left. Checking off a dose subtracts the quantity per dose.
      </p>

      <div className="grid grid-cols-2 gap-3">
        <div className="grid gap-2">
          <Label htmlFor="start_date">Start date</Label>
          <Input id="start_date" name="start_date" type="date" defaultValue={medication?.start_date ?? ""} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="end_date">End date (optional)</Label>
          <Input id="end_date" name="end_date" type="date" defaultValue={medication?.end_date ?? ""} />
        </div>
      </div>

      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" name="active" defaultChecked={medication?.active ?? true} className="size-5" />
        Active (shows on Today)
      </label>

      <SubmitButton pendingText="Saving...">{medication ? "Save medication" : "Add medication"}</SubmitButton>
    </form>
  );
}
