"use client";

import { useActionState, useEffect, useRef } from "react";
import { Plus, X } from "lucide-react";
import { addAllergy, removeAllergy } from "@/app/actions/pets";
import { FormMessage } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { initialFormState } from "@/lib/form";
import type { PetAllergy } from "@/lib/types";

const SOURCE_LABEL: Record<PetAllergy["source"], string> = {
  owner_entered: "Owner entered",
  flare_up_investigation: "From flare-up investigation",
};

export function AllergyList({ petId, petName, allergies }: { petId: string; petName: string; allergies: PetAllergy[] }) {
  const [state, action] = useActionState(addAllergy, initialFormState);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state.ok]);

  return (
    <div className="flex flex-col gap-4">
      {allergies.length === 0 ? (
        <p className="text-sm text-muted-foreground">No allergies recorded for {petName}.</p>
      ) : (
        <ul className="flex flex-col gap-2" aria-label={`${petName}'s allergies`}>
          {allergies.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-2 rounded-lg border p-2 pl-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{a.ingredient_term}</span>
                <Badge variant="secondary">{SOURCE_LABEL[a.source]}</Badge>
              </div>
              <form action={removeAllergy}>
                <input type="hidden" name="allergy_id" value={a.id} />
                <Button type="submit" variant="ghost" size="icon" aria-label={`Remove ${a.ingredient_term}`}>
                  <X aria-hidden />
                </Button>
              </form>
            </li>
          ))}
        </ul>
      )}
      <form ref={formRef} action={action} className="flex flex-col gap-2">
        <input type="hidden" name="pet_id" value={petId} />
        <FormMessage state={state} />
        <label htmlFor="ingredient_term" className="text-sm font-medium">
          Add an ingredient {petName} reacts to
        </label>
        <div className="flex gap-2">
          <Input id="ingredient_term" name="ingredient_term" placeholder="chicken" required maxLength={80} />
          <SubmitButton pendingText="Adding..." variant="outline">
            <Plus aria-hidden /> Add
          </SubmitButton>
        </div>
      </form>
    </div>
  );
}
