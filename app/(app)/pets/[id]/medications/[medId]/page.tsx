import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/back-link";
import { MedicationForm } from "@/components/medication-form";
import { requireHousehold, requireUser } from "@/lib/household";
import type { Medication } from "@/lib/types";

export const metadata: Metadata = { title: "Edit medication" };

export default async function EditMedicationPage({ params }: PageProps<"/pets/[id]/medications/[medId]">) {
  const { id, medId } = await params;
  const ctx = await requireHousehold();
  const pet = ctx.pets.find((p) => p.id === id);
  if (!pet) notFound();
  const { supabase } = await requireUser();
  const { data: med } = await supabase.from("medications").select("*").eq("id", medId).eq("pet_id", pet.id).maybeSingle();
  if (!med) notFound();
  return (
    <div className="flex max-w-xl flex-col gap-4">
      <BackLink href={`/pets/${pet.id}?pet=${pet.id}`} label={`Back to ${pet.name}`} />
      <h1 className="text-2xl font-semibold">Edit {med.name}</h1>
      <MedicationForm key={JSON.stringify(med)} petId={pet.id} medication={med as Medication} />
    </div>
  );
}
