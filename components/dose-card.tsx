"use client";

import { useOptimistic, useRef, useState, useTransition } from "react";
import { CheckCircle2, Circle, Pill } from "lucide-react";
import { toast } from "sonner";
import { giveDose } from "@/app/actions/medications";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { duplicateDoseMessage, evaluateDoseAttempt } from "@/lib/medications";
import { formatTime } from "@/lib/time";
import { cn } from "@/lib/utils";

export interface DoseInfo {
  id: string;
  slot_index: number;
  given_at: string;
  given_by: string | null;
  byName: string;
  was_duplicate_confirmed: boolean;
}

export interface DoseMedication {
  id: string;
  name: string;
  strengthText: string | null;
  directionsText: string | null;
  dosesPerDay: number | null;
  daysRemainingLabel: string;
}

interface Conflict {
  reason: "slot_taken" | "over_daily_limit";
  givenAt: string;
  givenByName: string;
}

/**
 * One scheduled dose slot (or the "give a dose" card for an as-needed medication).
 * A second check-off of the same slot, or one beyond doses per day, shows a
 * confirmation BEFORE anything is saved. Cancel is the default.
 */
export function DoseCard({
  medication,
  slotIndex,
  timeLabel,
  scheduledDate,
  dosesToday,
  lastGiven,
  petName,
  timeZone,
  accent,
}: {
  medication: DoseMedication;
  /** null for an as-needed medication. */
  slotIndex: number | null;
  timeLabel: string | null;
  scheduledDate: string;
  dosesToday: DoseInfo[];
  lastGiven: { atLabel: string; byName: string } | null;
  petName: string;
  timeZone: string;
  accent: string;
}) {
  const asNeeded = slotIndex === null;
  const [pending, startTransition] = useTransition();
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [optimisticGiven, setOptimisticGiven] = useOptimistic(false, (_s, v: boolean) => v);

  const slotDoses = asNeeded ? dosesToday : dosesToday.filter((d) => d.slot_index === slotIndex);
  const given = slotDoses.length > 0 || optimisticGiven;
  const latest = slotDoses.at(-1);

  function save(confirm: boolean) {
    setConflict(null);
    startTransition(async () => {
      setOptimisticGiven(true);
      const res = await giveDose({
        medicationId: medication.id,
        scheduledDate,
        slotIndex: slotIndex ?? 0,
        confirm,
      });
      if (res.status === "error") {
        toast.error(res.error);
      } else if (res.status === "conflict") {
        // Someone else gave it after this screen loaded: ask before saving anything.
        setConflict({ reason: res.reason, givenAt: res.givenAt, givenByName: res.givenByName });
      } else {
        toast.success(
          res.wasDuplicateConfirmed
            ? `Extra dose of ${medication.name} saved for ${petName}.`
            : `${petName}'s ${medication.name} checked off.`,
        );
      }
    });
  }

  function onTap() {
    if (asNeeded) return save(false);
    const attempt = evaluateDoseAttempt(dosesToday, slotIndex, medication.dosesPerDay);
    if (attempt.status === "ok") return save(false);
    const prior = dosesToday.find((d) => d.given_at === attempt.prior.given_at && d.given_by === attempt.prior.given_by);
    setConflict({ reason: attempt.status, givenAt: attempt.prior.given_at, givenByName: prior?.byName ?? "Someone" });
  }

  const title = [medication.name, medication.strengthText].filter(Boolean).join(" · ");
  const doseLabel = asNeeded ? `${petName}'s ${medication.name} (as needed)` : `${petName}'s ${timeLabel ?? ""} ${medication.name}`.replace(/\s+/g, " ");

  return (
    <li
      className={cn("rounded-xl border-2 bg-card", given && !asNeeded && "bg-green-50")}
      style={{ borderLeftWidth: 6, borderLeftColor: accent }}
      data-testid="dose-card"
      data-given={given ? "true" : "false"}
    >
      <button
        type="button"
        onClick={onTap}
        disabled={pending}
        className="flex min-h-16 w-full items-start gap-3 rounded-xl p-3 text-left hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        aria-label={
          asNeeded
            ? `Give a dose of ${doseLabel}`
            : given
              ? `${doseLabel} already given. Tap to give another dose`
              : `Check off ${doseLabel}`
        }
      >
        {asNeeded ? (
          <Pill className="mt-0.5 size-6 shrink-0 text-muted-foreground" aria-hidden />
        ) : given ? (
          <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-green-700" aria-hidden />
        ) : (
          <Circle className="mt-0.5 size-6 shrink-0 text-muted-foreground" aria-hidden />
        )}
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">
            {asNeeded ? "As needed" : (timeLabel ?? `Dose ${(slotIndex ?? 0) + 1}`)} · {title}
          </span>
          {medication.directionsText && <span className="block text-sm">{medication.directionsText}</span>}
          <span className="mt-1 block text-sm text-muted-foreground">Supply: {medication.daysRemainingLabel}</span>
          <span className="mt-1 block text-sm font-medium" role="status">
            {asNeeded ? (
              <>
                {dosesToday.length > 0 && `${dosesToday.length} given today. `}
                {lastGiven ? `Last given by ${lastGiven.byName}, ${lastGiven.atLabel}.` : "Not given yet."}
                <span className="text-muted-foreground"> Tap to give a dose.</span>
              </>
            ) : latest ? (
              <span className="text-green-900">
                Given by {latest.byName} at {formatTime(latest.given_at, timeZone)}
                {slotDoses.length > 1 && ` (${slotDoses.length} doses, extra confirmed)`}
              </span>
            ) : optimisticGiven ? (
              "Saving..."
            ) : (
              <span className="text-muted-foreground">Tap to check off</span>
            )}
          </span>
        </span>
      </button>

      <Dialog open={conflict !== null} onOpenChange={(open) => !open && setConflict(null)}>
        <DialogContent showCloseButton={false} initialFocus={cancelRef} role="alertdialog">
          <DialogHeader>
            <DialogTitle>Dose already given</DialogTitle>
            <DialogDescription className="text-base text-foreground">
              {conflict &&
                duplicateDoseMessage({
                  givenByName: conflict.givenByName,
                  petName,
                  medicationName: medication.name,
                  givenAt: conflict.givenAt,
                  timeZone,
                  reason: conflict.reason,
                })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button ref={cancelRef} type="button" onClick={() => setConflict(null)} autoFocus>
              Cancel
            </Button>
            <Button type="button" variant="destructive" onClick={() => save(true)}>
              Give another dose
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </li>
  );
}
