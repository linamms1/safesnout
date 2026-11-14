import type { Metadata } from "next";
import Link from "next/link";
import { Mail, PawPrint } from "lucide-react";
import { signOut } from "@/app/actions/auth";
import { CreateHouseholdForm } from "@/components/household-forms";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { getMemberships, requireUser } from "@/lib/household";

export const metadata: Metadata = { title: "Get started" };

export default async function OnboardingPage() {
  const { user } = await requireUser();
  const memberships = await getMemberships();
  const displayName = (user.user_metadata?.display_name as string | undefined) ?? "";

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 py-10">
      <div className="flex items-center justify-center gap-2 text-2xl font-semibold">
        <PawPrint className="size-7 text-blue-700" aria-hidden />
        SafeSnout
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Create a household</CardTitle>
          <CardDescription>
            A household is the group of people who share care of your pets. You will be its owner and can invite others.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <CreateHouseholdForm defaultDisplayName={displayName} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Mail className="size-5" aria-hidden /> Joining someone else&apos;s household?
          </CardTitle>
          <CardDescription>
            Ask a household owner to invite <strong>{user.email}</strong>, then open the invite link they send you.
          </CardDescription>
        </CardHeader>
      </Card>

      <div className="flex flex-col gap-2">
        {memberships.length > 0 && (
          <Button variant="outline" render={<Link href="/today" />}>
            Back to my household
          </Button>
        )}
        <form action={signOut}>
          <Button type="submit" variant="ghost" className="w-full">
            Sign out
          </Button>
        </form>
      </div>
    </main>
  );
}
