import type { Metadata } from "next";
import { SectionPage } from "@/components/section-page";

export const metadata: Metadata = { title: "Alerts" };

export default async function Page({ searchParams }: PageProps<"/alerts">) {
  const { pet } = await searchParams;
  return (
    <SectionPage
      title="Alerts"
      comingIn="Phase 4"
      description="Appetite and health flags compared to this pet's own normal, plus refill and grooming reminders."
      petParam={pet}
    />
  );
}
