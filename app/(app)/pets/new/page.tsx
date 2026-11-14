import type { Metadata } from "next";
import { PetForm } from "@/components/pet-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = { title: "Add pet" };

export default function NewPetPage() {
  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle className="text-xl">Add a pet</CardTitle>
      </CardHeader>
      <CardContent>
        <PetForm />
      </CardContent>
    </Card>
  );
}
