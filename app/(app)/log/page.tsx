import type { Metadata } from "next";
import { SectionPage } from "@/components/section-page";

export const metadata: Metadata = { title: "Log" };

export default async function Page({ searchParams }: PageProps<"/log">) {
  const { pet } = await searchParams;
  return (
    <SectionPage
      title="Log"
      comingIn="Phase 2"
      description="Log extra food and treats, health events, and weight."
      petParam={pet}
    />
  );
}
