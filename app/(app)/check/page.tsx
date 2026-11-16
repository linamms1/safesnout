import type { Metadata } from "next";
import Link from "next/link";
import { History } from "lucide-react";
import { CheckModes } from "@/components/check/check-modes";
import { PoisonEmergencyButton } from "@/components/check/poison-control";
import { PetHeader } from "@/components/pet-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requireHousehold, selectPet } from "@/lib/household";

export const metadata: Metadata = { title: "Check" };

export default async function CheckPage({ searchParams }: PageProps<"/check">) {
  const { pet: petParam } = await searchParams;
  const ctx = await requireHousehold();
  const pet = selectPet(ctx.pets, petParam);

  return (
    <div className="flex flex-col gap-4">
      <PoisonEmergencyButton />
      <div className="flex items-end justify-between gap-2">
        <h1 className="text-2xl font-semibold">Check</h1>
        <Button variant="outline" render={<Link href={`/check/history${pet ? `?pet=${pet.id}` : ""}`} />}>
          <History aria-hidden /> Safety history
        </Button>
      </div>
      <PetHeader pet={pet} />
      {pet && (
        <>
          <p className="text-sm text-muted-foreground">
            Is a food, plant, or medicine safe for {pet.name}? Results come only from vetted reference lists and are checked
            for {pet.species === "dog" ? "dogs" : "cats"}. Switch pets above to check for another pet.
          </p>
          <Card>
            <CardContent className="pt-6">
              {/* key: switching pets clears any previous result */}
              <CheckModes key={pet.id} petId={pet.id} petName={pet.name} />
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
