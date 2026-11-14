import type { Metadata } from "next";
import Link from "next/link";
import { PawPrint } from "lucide-react";
import { signOut } from "@/app/actions/auth";
import { AcceptInviteForm } from "@/components/household-forms";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/household";

export const metadata: Metadata = { title: "Household invite" };

// Signed-out visitors are sent to /sign-in?next=/invite/<token> by the proxy and come back here.
export default async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const { supabase, user } = await requireUser();
  const { data } = await supabase.rpc("get_invite", { p_token: token });
  const invite = (data as { household_name: string; invited_email: string; status: string }[] | null)?.[0];

  const emailMatches = invite && invite.invited_email.toLowerCase() === (user.email ?? "").toLowerCase();

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-10">
      <div className="flex items-center justify-center gap-2 text-2xl font-semibold">
        <PawPrint className="size-7 text-blue-700" aria-hidden />
        SafeSnout
      </div>
      <Card>
        {!invite ? (
          <CardHeader>
            <CardTitle className="text-xl">Invite not found</CardTitle>
            <CardDescription>This invite link is not valid. Ask the household owner to send a new one.</CardDescription>
          </CardHeader>
        ) : (
          <>
            <CardHeader>
              <CardTitle className="text-xl">Join {invite.household_name}</CardTitle>
              <CardDescription>
                You were invited to share pet care in this household. Everyone in a household sees the same pets and logs.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {invite.status !== "pending" ? (
                <FormMessage state={{ error: "This invite has already been used or was revoked." }} />
              ) : !emailMatches ? (
                <>
                  <FormMessage
                    state={{
                      error: `This invite was sent to ${invite.invited_email}, but you are signed in as ${user.email}. Sign in with the invited address to join.`,
                    }}
                  />
                  <form action={signOut}>
                    <Button type="submit" variant="outline" className="w-full">
                      Sign out and switch account
                    </Button>
                  </form>
                </>
              ) : (
                <AcceptInviteForm token={token} />
              )}
            </CardContent>
          </>
        )}
      </Card>
      <Button variant="ghost" render={<Link href="/today" />}>
        Not now
      </Button>
    </main>
  );
}
