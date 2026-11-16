import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { Crown, UserMinus } from "lucide-react";
import { removeMember, revokeInvite } from "@/app/actions/household";
import { DemoDataPanel } from "@/components/demo-data-panel";
import {
  HouseholdSettingsForm,
  InviteForm,
  InviteLinkActions,
  MyMembershipForm,
} from "@/components/household-forms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataSourcesCard } from "@/components/data-sources-card";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireHousehold, requireUser } from "@/lib/household";
import { demoAccess } from "@/lib/seed/demo-access";
import { formatDateTime } from "@/lib/time";
import type { Invite, Member } from "@/lib/types";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const ctx = await requireHousehold();
  const { supabase } = await requireUser();
  const [{ data: members }, { data: invites }] = await Promise.all([
    supabase.from("household_members").select("*").eq("household_id", ctx.household.id).order("created_at"),
    ctx.isOwner
      ? supabase
          .from("invites")
          .select("*")
          .eq("household_id", ctx.household.id)
          .eq("status", "pending")
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] as Invite[] }),
  ]);

  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const demo = demoAccess(ctx.user.email, ctx.memberships);
  const tz = ctx.household.timezone;

  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <h1 className="text-2xl font-semibold">Settings</h1>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Household</CardTitle>
          <CardDescription>All times in SafeSnout are shown in the household time zone.</CardDescription>
        </CardHeader>
        <CardContent>
          <HouseholdSettingsForm
            key={`${ctx.household.name}:${ctx.household.timezone}`}
            name={ctx.household.name}
            timezone={ctx.household.timezone}
            canEdit={ctx.isOwner}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Members</CardTitle>
          <CardDescription>Everyone here shares the same pets and logs.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <ul className="flex flex-col gap-2">
            {((members ?? []) as Member[]).map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-2 rounded-lg border p-2 pl-3">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    {m.display_name}
                    {m.role === "owner" && (
                      <Badge variant="secondary">
                        <Crown aria-hidden /> Owner
                      </Badge>
                    )}
                    {m.id === ctx.me.id && <Badge variant="outline">You</Badge>}
                    {!m.user_id && <Badge variant="outline">No account yet</Badge>}
                  </p>
                  <p className="truncate text-sm text-muted-foreground">{m.email}</p>
                </div>
                {ctx.isOwner && m.id !== ctx.me.id && (
                  <form action={removeMember}>
                    <input type="hidden" name="member_id" value={m.id} />
                    <Button type="submit" variant="ghost" size="icon" aria-label={`Remove ${m.display_name}`}>
                      <UserMinus aria-hidden />
                    </Button>
                  </form>
                )}
              </li>
            ))}
          </ul>

          {ctx.isOwner && (
            <>
              <InviteForm />
              {(invites ?? []).length > 0 && (
                <div className="flex flex-col gap-2">
                  <h3 className="text-sm font-medium">Pending invites</h3>
                  <ul className="flex flex-col gap-3">
                    {((invites ?? []) as Invite[]).map((inv) => (
                      <li key={inv.id} className="flex flex-col gap-2 rounded-lg border p-3">
                        <p className="text-sm">
                          <span className="font-medium">{inv.email}</span>
                          <span className="text-muted-foreground"> · created {formatDateTime(inv.created_at, tz)}</span>
                        </p>
                        <code className="break-all rounded bg-muted p-2 text-xs">{`${origin}/invite/${inv.token}`}</code>
                        <div className="flex flex-wrap gap-2">
                          <InviteLinkActions
                            link={`${origin}/invite/${inv.token}`}
                            email={inv.email}
                            householdName={ctx.household.name}
                          />
                          <form action={revokeInvite}>
                            <input type="hidden" name="invite_id" value={inv.id} />
                            <Button type="submit" variant="ghost">
                              Revoke
                            </Button>
                          </form>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">You</CardTitle>
          <CardDescription>Signed in as {ctx.user.email}</CardDescription>
        </CardHeader>
        <CardContent>
          <MyMembershipForm
            key={`${ctx.me.display_name}:${ctx.me.notify_email}`}
            displayName={ctx.me.display_name}
            notifyEmail={ctx.me.notify_email}
          />
        </CardContent>
      </Card>

      {(demo.canLoad || demo.canReset) && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Demo data</CardTitle>
            <CardDescription>
              {demo.canReset
                ? "Reset returns the demo household to the original seed data (data/seed_demo.json). Only the demo household is touched."
                : "Creates the demo household from data/seed_demo.json and makes you its owner."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <DemoDataPanel mode={demo.canReset ? "reset" : "load"} />
          </CardContent>
        </Card>
      )}

      <DataSourcesCard />

      <Button variant="outline" render={<Link href="/onboarding" />}>
        Create another household
      </Button>
    </div>
  );
}
