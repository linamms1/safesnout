import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { PetSummaryCard } from "@/components/pet-summary-card";
import { Button } from "@/components/ui/button";
import { requireHousehold, requireUser } from "@/lib/household";
import { signedPetPhotoUrl } from "@/lib/photos";

export const metadata: Metadata = { title: "Pets" };

export default async function PetsPage() {
  const ctx = await requireHousehold();
  const { supabase } = await requireUser();
  const photos = await Promise.all(ctx.pets.map((p) => signedPetPhotoUrl(supabase, p.photo_url)));
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Pets</h1>
        <Button render={<Link href="/pets/new" />}>
          <Plus aria-hidden /> Add pet
        </Button>
      </div>
      {ctx.pets.length === 0 && <p className="text-muted-foreground">No pets yet.</p>}
      <ul className="flex flex-col gap-3">
        {ctx.pets.map((pet, i) => (
          <li key={pet.id}>
            <PetSummaryCard pet={pet} photoUrl={photos[i]} />
          </li>
        ))}
      </ul>
    </div>
  );
}
