import Link from "next/link";
import { Construction, Plus } from "lucide-react";
import { PetSummaryCard } from "@/components/pet-summary-card";
import { Button } from "@/components/ui/button";
import { requireHousehold, requireUser, selectPet } from "@/lib/household";
import { signedPetPhotoUrl } from "@/lib/photos";

/**
 * Shared shell for the five sections. In Phase 1 the sections are placeholders;
 * later phases replace the body while keeping the selected-pet header.
 */
export async function SectionPage({
  title,
  comingIn,
  description,
  petParam,
}: {
  title: string;
  comingIn: string;
  description: string;
  petParam: string | string[] | undefined;
}) {
  const ctx = await requireHousehold();
  const { supabase } = await requireUser();
  const pet = selectPet(ctx.pets, petParam);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">{title}</h1>
      {pet ? (
        <PetSummaryCard pet={pet} photoUrl={await signedPetPhotoUrl(supabase, pet.photo_url)} />
      ) : (
        <div className="rounded-xl border-2 border-dashed p-6 text-center">
          <p className="mb-3">No pets yet. Add your first dog or cat to get started.</p>
          <Button render={<Link href="/pets/new" />}>
            <Plus aria-hidden /> Add a pet
          </Button>
        </div>
      )}
      <div className="flex items-start gap-3 rounded-xl border bg-muted/40 p-4">
        <Construction className="mt-0.5 size-5 shrink-0" aria-hidden />
        <div>
          <p className="font-medium">Coming in {comingIn}</p>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
      </div>
    </div>
  );
}
