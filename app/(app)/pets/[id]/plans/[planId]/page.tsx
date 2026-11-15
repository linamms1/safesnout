import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/back-link";
import { FeedingPlanForm } from "@/components/feeding-plan-form";
import { requireHousehold, requireUser } from "@/lib/household";
import type { FeedingPlan } from "@/lib/types";

export const metadata: Metadata = { title: "Edit feeding plan" };

export default async function EditPlanPage({ params }: PageProps<"/pets/[id]/plans/[planId]">) {
  const { id, planId } = await params;
  const ctx = await requireHousehold();
  const pet = ctx.pets.find((p) => p.id === id);
  if (!pet) notFound();
  const { supabase } = await requireUser();
  const { data: plan } = await supabase.from("feeding_plans").select("*").eq("id", planId).eq("pet_id", pet.id).maybeSingle();
  if (!plan) notFound();
  return (
    <div className="flex max-w-xl flex-col gap-4">
      <BackLink href={`/pets/${pet.id}?pet=${pet.id}`} label={`Back to ${pet.name}`} />
      <h1 className="text-2xl font-semibold">Edit {pet.name}&apos;s feeding plan</h1>
      <FeedingPlanForm key={JSON.stringify(plan)} petId={pet.id} plan={plan as FeedingPlan} />
    </div>
  );
}
