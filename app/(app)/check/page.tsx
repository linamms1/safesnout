import type { Metadata } from "next";
import { SectionPage } from "@/components/section-page";

export const metadata: Metadata = { title: "Check" };

export default async function Page({ searchParams }: PageProps<"/check">) {
  const { pet } = await searchParams;
  return (
    <SectionPage
      title="Check"
      comingIn="Phase 3"
      description="Check whether a food, plant, or medication is safe for this pet, using vetted reference lists only."
      petParam={pet}
    />
  );
}
