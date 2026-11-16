import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/back-link";
import { MedicationForm } from "@/components/medication-form";
import { requireHousehold } from "@/lib/household";
import { prefillParam } from "@/lib/prefill";

export const metadata: Metadata = { title: "Add medication" };

export default async function NewMedicationPage({ params, searchParams }: PageProps<"/pets/[id]/medications/new">) {
  const { id } = await params;
  const sp = await searchParams;
  // Optional values confirmed by the owner from a label scan on the Check tab.
  const prefill = {
    name: prefillParam(sp.name, 120),
    strength_text: prefillParam(sp.strength, 120),
    directions_text: prefillParam(sp.directions, 2000),
    quantity_on_hand: prefillParam(sp.count, 12)?.match(/^\d+(\.\d+)?$/)?.[0],
  };
  const ctx = await requireHousehold();
  const pet = ctx.pets.find((p) => p.id === id);
  if (!pet) notFound();
  return (
    <div className="flex max-w-xl flex-col gap-4">
      <BackLink href={`/pets/${pet.id}?pet=${pet.id}`} label={`Back to ${pet.name}`} />
      <h1 className="text-2xl font-semibold">Add a medication for {pet.name}</h1>
      {prefill.name && (
        <p className="text-sm text-muted-foreground">
          Filled in from the label you confirmed. Check every field, then add the schedule from the label or your vet.
        </p>
      )}
      <MedicationForm petId={pet.id} prefill={prefill} />
    </div>
  );
}
