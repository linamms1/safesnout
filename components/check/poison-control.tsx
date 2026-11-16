import { Phone, Siren } from "lucide-react";
import {
  POISON_CONTROL_FEE,
  POISON_CONTROL_HOURS,
  POISON_CONTROL_NUMBER,
  POISON_CONTROL_TEL,
} from "@/lib/safety/copy";
import { cn } from "@/lib/utils";

/** Persistent emergency button at the top of the Check tab (rule 7). */
export function PoisonEmergencyButton() {
  return (
    <a
      href={POISON_CONTROL_TEL}
      className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-red-700 px-4 py-3 text-base font-semibold text-white shadow-sm hover:bg-red-800 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-red-700"
    >
      <Siren className="size-5" aria-hidden />
      Pet poison emergency? Call {POISON_CONTROL_NUMBER}
    </a>
  );
}

/**
 * "If your pet may have eaten this" line with a tappable number. Prominent on toxic,
 * mild and not_sure results; the fee sentence is always included (rule 7).
 */
export function PoisonControlLine({ prominent = false }: { prominent?: boolean }) {
  return (
    <div
      className={cn(
        "flex items-start gap-2 rounded-lg p-3 text-sm",
        prominent ? "border-2 border-red-700 bg-red-50 text-red-950" : "border bg-muted/40",
      )}
    >
      <Phone className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p>
        <strong>If your pet may have eaten this:</strong> contact your veterinarian or call ASPCA Poison Control at{" "}
        <a href={POISON_CONTROL_TEL} className="font-semibold underline underline-offset-2">
          {POISON_CONTROL_NUMBER}
        </a>{" "}
        ({POISON_CONTROL_HOURS}). {POISON_CONTROL_FEE}
      </p>
    </div>
  );
}
