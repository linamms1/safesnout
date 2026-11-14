"use client";

import { useActionState, useState } from "react";
import { Cat, Dog } from "lucide-react";
import { createPet, updatePet } from "@/app/actions/pets";
import { FormMessage } from "@/components/form-message";
import { NativeSelect } from "@/components/native-select";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { initialFormState } from "@/lib/form";
import { SEX_OPTIONS } from "@/lib/pets";
import { PET_COLORS } from "@/lib/rules-config";
import type { Pet, Species } from "@/lib/types";

export function PetForm({ pet, hasPhoto }: { pet?: Pet; hasPhoto?: boolean }) {
  const [state, action] = useActionState(pet ? updatePet : createPet, initialFormState);
  const [species, setSpecies] = useState<Species>(pet?.species ?? "dog");
  const [ageMode, setAgeMode] = useState<"date" | "approx">(pet?.birth_date_is_estimate ? "approx" : "date");

  return (
    <form action={action} className="flex flex-col gap-5">
      {pet && <input type="hidden" name="pet_id" value={pet.id} />}
      <FormMessage state={state} />

      <div className="grid gap-2">
        <Label htmlFor="name">Name</Label>
        <Input id="name" name="name" defaultValue={pet?.name} required maxLength={60} />
      </div>

      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">Species</legend>
        <div className="grid grid-cols-2 gap-3">
          {(["dog", "cat"] as const).map((s) => {
            const colors = PET_COLORS[s];
            const checked = species === s;
            const Icon = s === "dog" ? Dog : Cat;
            return (
              <label
                key={s}
                className="flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 text-base font-semibold has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
                style={
                  checked
                    ? { background: colors.solid, borderColor: colors.solid, color: "#fff" }
                    : { background: colors.soft, borderColor: colors.solid, color: colors.text }
                }
              >
                <input
                  type="radio"
                  name="species"
                  value={s}
                  checked={checked}
                  onChange={() => setSpecies(s)}
                  className="sr-only"
                />
                <Icon className="size-5" aria-hidden />
                {colors.label}
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="grid gap-2">
        <Label htmlFor="breed">Breed</Label>
        <Input id="breed" name="breed" defaultValue={pet?.breed ?? ""} maxLength={80} placeholder="Border Collie mix" />
      </div>

      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">Age</legend>
        <div className="flex gap-2">
          <label className="flex min-h-11 flex-1 cursor-pointer items-center gap-2 rounded-lg border px-3">
            <input type="radio" name="age_mode" value="date" checked={ageMode === "date"} onChange={() => setAgeMode("date")} />
            Birth date
          </label>
          <label className="flex min-h-11 flex-1 cursor-pointer items-center gap-2 rounded-lg border px-3">
            <input type="radio" name="age_mode" value="approx" checked={ageMode === "approx"} onChange={() => setAgeMode("approx")} />
            Approximate age
          </label>
        </div>
        {ageMode === "date" ? (
          <Input
            aria-label="Birth date"
            type="date"
            name="birth_date"
            defaultValue={pet && !pet.birth_date_is_estimate ? (pet.birth_date ?? "") : ""}
            max={new Date().toISOString().slice(0, 10)}
          />
        ) : (
          <div className="flex items-center gap-2">
            <Input
              aria-label="Approximate age in years"
              type="number"
              name="approx_age_years"
              min={0.1}
              max={39}
              step={0.5}
              inputMode="decimal"
              defaultValue={pet?.birth_date && pet.birth_date_is_estimate ? approxYears(pet.birth_date) : ""}
              className="w-32"
            />
            <span>years</span>
          </div>
        )}
      </fieldset>

      <div className="grid gap-2">
        <Label htmlFor="sex">Sex</Label>
        <NativeSelect id="sex" name="sex" defaultValue={pet?.sex ?? ""}>
          <option value="">Not specified</option>
          {SEX_OPTIONS.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
          {pet?.sex && !SEX_OPTIONS.includes(pet.sex as (typeof SEX_OPTIONS)[number]) && (
            <option value={pet.sex}>{pet.sex}</option>
          )}
        </NativeSelect>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="target_weight">Target weight</Label>
        <div className="flex gap-2">
          <Input
            id="target_weight"
            name="target_weight"
            type="number"
            inputMode="decimal"
            min={0.1}
            max={400}
            step={0.1}
            defaultValue={pet?.target_weight ?? ""}
            className="flex-1"
          />
          <div className="w-24">
            <NativeSelect aria-label="Weight unit" name="weight_unit" defaultValue={pet?.weight_unit ?? "lb"}>
              <option value="lb">lb</option>
              <option value="kg">kg</option>
            </NativeSelect>
          </div>
        </div>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="photo">Photo (optional)</Label>
        <Input id="photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp,image/heic" className="pt-2" />
        {hasPhoto && (
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" name="remove_photo" /> Remove current photo
          </label>
        )}
      </div>

      <div className="grid gap-2">
        <Label htmlFor="notes">Notes</Label>
        <Textarea id="notes" name="notes" defaultValue={pet?.notes ?? ""} maxLength={2000} rows={3} />
      </div>

      <SubmitButton pendingText="Saving...">{pet ? "Save changes" : "Add pet"}</SubmitButton>
    </form>
  );
}

function approxYears(birthDate: string): number {
  const [y, m] = birthDate.split("-").map(Number);
  const now = new Date();
  const months = (now.getFullYear() - y) * 12 + (now.getMonth() + 1 - m);
  return Math.max(0.5, Math.round((months / 12) * 2) / 2);
}
