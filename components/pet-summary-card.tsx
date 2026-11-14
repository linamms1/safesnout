import Link from "next/link";
import { Pencil } from "lucide-react";
import { SpeciesIcon } from "@/components/pet-tabs";
import { Button } from "@/components/ui/button";
import { PET_COLORS } from "@/lib/rules-config";
import { describeAge } from "@/lib/time";
import type { Pet } from "@/lib/types";

/** Color-coded pet header card used on every section screen. */
export function PetSummaryCard({ pet, photoUrl }: { pet: Pet; photoUrl?: string | null }) {
  const colors = PET_COLORS[pet.species];
  const details = [
    colors.label,
    pet.breed,
    pet.birth_date ? `${pet.birth_date_is_estimate ? "about " : ""}${describeAge(pet.birth_date)}` : null,
    pet.sex,
    pet.target_weight ? `target ${pet.target_weight} ${pet.weight_unit}` : null,
  ].filter(Boolean);

  return (
    <section
      aria-label={`${pet.name} summary`}
      className="flex items-center gap-4 rounded-xl border-2 p-4"
      style={{ borderColor: colors.solid, background: colors.soft, color: colors.text }}
    >
      {photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- signed Supabase Storage URL
        <img src={photoUrl} alt={`Photo of ${pet.name}`} className="size-16 shrink-0 rounded-full object-cover" />
      ) : (
        <div
          className="flex size-16 shrink-0 items-center justify-center rounded-full"
          style={{ background: colors.solid, color: "#fff" }}
        >
          <SpeciesIcon species={pet.species} className="size-8" />
        </div>
      )}
      <div className="min-w-0 flex-1">
        <h2 className="text-xl font-semibold">{pet.name}</h2>
        <p className="text-sm">{details.join(" · ")}</p>
      </div>
      <Button
        variant="outline"
        size="icon"
        className="bg-white"
        render={<Link href={`/pets/${pet.id}?pet=${pet.id}`} aria-label={`Edit ${pet.name}`} />}
      >
        <Pencil aria-hidden />
      </Button>
    </section>
  );
}
