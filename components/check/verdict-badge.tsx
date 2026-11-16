import { CircleCheck, CircleHelp, OctagonX, TriangleAlert } from "lucide-react";
import { VERDICT_LABELS } from "@/lib/safety/copy";
import type { SafetyVerdict } from "@/lib/safety/types";
import { cn } from "@/lib/utils";

/** Verdicts always use color AND an icon AND text (never color alone). */
const STYLES: Record<SafetyVerdict, { className: string; Icon: typeof OctagonX }> = {
  toxic: { className: "border-red-800 bg-red-700 text-white", Icon: OctagonX },
  mild: { className: "border-amber-700 bg-amber-100 text-amber-950", Icon: TriangleAlert },
  safe: { className: "border-green-800 bg-green-700 text-white", Icon: CircleCheck },
  not_sure: { className: "border-slate-600 bg-slate-100 text-slate-950", Icon: CircleHelp },
};

export function VerdictBadge({ verdict, possible = false, className }: { verdict: SafetyVerdict; possible?: boolean; className?: string }) {
  const { className: style, Icon } = STYLES[verdict];
  const label = possible && verdict !== "not_sure" ? `Might be ${VERDICT_LABELS[verdict].toLowerCase()}` : VERDICT_LABELS[verdict];
  return (
    <span
      data-testid="verdict-badge"
      data-verdict={verdict}
      className={cn("inline-flex items-center gap-1.5 rounded-full border-2 px-3 py-1 text-sm font-semibold", style, className)}
    >
      <Icon className="size-4" aria-hidden />
      {label}
    </span>
  );
}
