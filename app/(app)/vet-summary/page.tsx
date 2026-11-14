import type { Metadata } from "next";
import { SectionPage } from "@/components/section-page";

export const metadata: Metadata = { title: "Vet Summary" };

export default async function Page({ searchParams }: PageProps<"/vet-summary">) {
  const { pet } = await searchParams;
  return (
    <SectionPage
      title="Vet Summary"
      comingIn="Phase 5"
      description="A one-page printable summary for your veterinarian."
      petParam={pet}
    />
  );
}
