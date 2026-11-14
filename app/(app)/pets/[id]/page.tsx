import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AllergyList } from "@/components/allergy-list";
import { DeletePetButton } from "@/components/delete-pet-button";
import { FormMessage } from "@/components/form-message";
import { PetForm } from "@/components/pet-form";
import { PetSummaryCard } from "@/components/pet-summary-card";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireHousehold, requireUser } from "@/lib/household";
import { signedPetPhotoUrl } from "@/lib/photos";
import type { PetAllergy } from "@/lib/types";

export const metadata: Metadata = { title: "Pet profile" };

export default async function PetPage({ params, searchParams }: PageProps<"/pets/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const ctx = await requireHousehold();
  const pet = ctx.pets.find((p) => p.id === id);
  if (!pet) notFound();

  const { supabase } = await requireUser();
  const [{ data: allergies }, photoUrl] = await Promise.all([
    supabase.from("pet_allergies").select("*").eq("pet_id", pet.id).order("created_at"),
    signedPetPhotoUrl(supabase, pet.photo_url),
  ]);

  return (
    <div className="flex max-w-xl flex-col gap-4">
      {sp.created === "1" && <FormMessage state={{ message: `${pet.name} was added to the household.` }} />}
      {sp.saved === "1" && <FormMessage state={{ message: `${pet.name} was saved.` }} />}
      <PetSummaryCard pet={pet} photoUrl={photoUrl} />

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Allergies</CardTitle>
          <CardDescription>Ingredients {pet.name} should avoid. Everyone in the household sees this list.</CardDescription>
        </CardHeader>
        <CardContent>
          <AllergyList petId={pet.id} petName={pet.name} allergies={(allergies ?? []) as PetAllergy[]} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Profile</CardTitle>
        </CardHeader>
        <CardContent>
          {/* key forces the form to pick up changes made by another member (Realtime refresh). */}
          <PetForm key={`${pet.id}:${pet.name}:${pet.breed}:${pet.notes}:${pet.target_weight}:${pet.photo_url}`} pet={pet} hasPhoto={!!pet.photo_url} />
        </CardContent>
      </Card>

      <DeletePetButton petId={pet.id} petName={pet.name} />
    </div>
  );
}
