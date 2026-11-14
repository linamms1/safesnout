"use client";

import { Trash2 } from "lucide-react";
import { deletePet } from "@/app/actions/pets";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export function DeletePetButton({ petId, petName }: { petId: string; petName: string }) {
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" className="border-red-700 text-red-800" />}>
        <Trash2 aria-hidden /> Delete {petName}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete {petName}?</DialogTitle>
          <DialogDescription>
            This permanently removes {petName} and every meal, medication, health, and weight log for everyone in the
            household. This cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" autoFocus />}>Cancel</DialogClose>
          <form action={deletePet}>
            <input type="hidden" name="pet_id" value={petId} />
            <SubmitButton variant="destructive" pendingText="Deleting...">
              Delete
            </SubmitButton>
          </form>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
