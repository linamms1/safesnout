import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/back-link";
import { FeedingPlanForm } from "@/components/feeding-plan-form";
import { requireHousehold } from "@/lib/household";
import { prefillParam } from "@/lib/prefill";

export const metadata: Metadata = { title: "Add feeding plan" };

export default async function NewPlanPage({ params, searchParams }: PageProps<"/pets/[id]/plans/new">) {
  const { id } = await params;
  const sp = await searchParams;
  // Optional values from a pet food barcode scan on the Check tab.
  const prefill = {
    food_name: prefillParam(sp.food, 120),
    food_barcode: prefillParam(sp.barcode, 14)?.match(/^\d{8,14}$/)?.[0],
    ingredients_text: prefillParam(sp.ingredients, 4000),
  };
  const ctx = await requireHousehold();
  const pet = ctx.pets.find((p) => p.id === id);
  if (!pet) notFound();
  return (
    <div className="flex max-w-xl flex-col gap-4">
      <BackLink href={`/pets/${pet.id}?pet=${pet.id}`} label={`Back to ${pet.name}`} />
      <h1 className="text-2xl font-semibold">Add {pet.name}&apos;s usual food</h1>
      <p className="text-sm text-muted-foreground">Set it once. Each meal then shows on Today as a one-tap check-off.</p>
      <FeedingPlanForm petId={pet.id} prefill={prefill} />
    </div>
  );
}
