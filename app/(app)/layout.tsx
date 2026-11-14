import Link from "next/link";
import { Suspense } from "react";
import { LogOut, PawPrint, Settings } from "lucide-react";
import { signOut } from "@/app/actions/auth";
import { switchHousehold } from "@/app/actions/household";
import { AppNav } from "@/components/app-nav";
import { PetTabs } from "@/components/pet-tabs";
import { RealtimeSync } from "@/components/realtime-sync";
import { Button } from "@/components/ui/button";
import { requireHousehold } from "@/lib/household";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireHousehold();

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 pb-24 md:pb-8">
      <RealtimeSync householdId={ctx.household.id} />
      <header className="flex items-center justify-between gap-2 py-3">
        <Link href="/today" className="flex min-h-11 items-center gap-2 font-semibold">
          <PawPrint className="size-6 text-blue-700" aria-hidden />
          <span className="sr-only">SafeSnout, </span>
          <span className="truncate">{ctx.household.name}</span>
        </Link>
        <div className="flex items-center gap-1">
          {ctx.memberships.length > 1 && (
            <form action={switchHousehold} className="hidden sm:block">
              <label className="sr-only" htmlFor="household-switch">
                Switch household
              </label>
              <select
                id="household-switch"
                name="household_id"
                defaultValue={ctx.household.id}
                className="h-11 rounded-lg border px-2 text-sm"
              >
                {ctx.memberships.map((m) => (
                  <option key={m.household.id} value={m.household.id}>
                    {m.household.name}
                  </option>
                ))}
              </select>
              <Button type="submit" variant="ghost" size="sm">
                Switch
              </Button>
            </form>
          )}
          <Button variant="ghost" size="icon" render={<Link href="/settings" aria-label="Settings" />}>
            <Settings aria-hidden />
          </Button>
          <form action={signOut}>
            <Button type="submit" variant="ghost" size="icon" aria-label="Sign out">
              <LogOut aria-hidden />
            </Button>
          </form>
        </div>
      </header>

      <Suspense>
        <PetTabs pets={ctx.pets.map((p) => ({ id: p.id, name: p.name, species: p.species }))} />
      </Suspense>

      <div className="mt-4 flex flex-1 gap-6">
        <Suspense>
          <AppNav />
        </Suspense>
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
