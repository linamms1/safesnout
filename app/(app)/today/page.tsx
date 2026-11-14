import type { Metadata } from "next";
import { SectionPage } from "@/components/section-page";

export const metadata: Metadata = { title: "Today" };

export default async function Page({ searchParams }: PageProps<"/today">) {
  const { pet } = await searchParams;
  return (
    <SectionPage
      title="Today"
      comingIn="Phase 2"
      description="Check off the usual meals and medication doses for today in one or two taps."
      petParam={pet}
    />
  );
}
