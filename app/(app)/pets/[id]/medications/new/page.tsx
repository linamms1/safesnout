import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/back-link";
import { MedicationForm } from "@/components/medication-form";
import { requireHousehold } from "@/lib/household";

export const metadata: Metadata = { title: "Add medication" };

export default async function NewMedicationPage({ params }: PageProps<"/pets/[id]/medications/new">) {
  const { id } = await params;
  const ctx = await requireHousehold();
  const pet = ctx.pets.find((p) => p.id === id);
  if (!pet) notFound();
  return (
    <div className="flex max-w-xl flex-col gap-4">
      <BackLink href={`/pets/${pet.id}?pet=${pet.id}`} label={`Back to ${pet.name}`} />
      <h1 className="text-2xl font-semibold">Add a medication for {pet.name}</h1>
      <MedicationForm petId={pet.id} />
    </div>
  );
}
