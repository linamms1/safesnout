import Link from "next/link";
import { Plus } from "lucide-react";
import { PetSummaryCard } from "@/components/pet-summary-card";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/household";
import { signedPetPhotoUrl } from "@/lib/photos";
import type { Pet } from "@/lib/types";

/** Selected-pet header for section screens, or an "add a pet" prompt. */
export async function PetHeader({ pet }: { pet: Pet | null }) {
  if (!pet) {
    return (
      <div className="rounded-xl border-2 border-dashed p-6 text-center">
        <p className="mb-3">No pets yet. Add your first dog or cat to get started.</p>
        <Button render={<Link href="/pets/new" />}>
          <Plus aria-hidden /> Add a pet
        </Button>
      </div>
    );
  }
  const { supabase } = await requireUser();
  return <PetSummaryCard pet={pet} photoUrl={await signedPetPhotoUrl(supabase, pet.photo_url)} />;
}
