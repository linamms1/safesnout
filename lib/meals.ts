import type { AmountEaten, MealLog } from "@/lib/types";

export const AMOUNT_EATEN_OPTIONS: { value: AmountEaten; label: string; short: string }[] = [
  { value: "all", label: "Ate all", short: "All" },
  { value: "most", label: "Ate most", short: "Most" },
  { value: "half", label: "Ate half", short: "Half" },
  { value: "little", label: "Ate a little", short: "A little" },
  { value: "none", label: "Skipped or refused", short: "None" },
];

export const AMOUNT_EATEN_VALUES = AMOUNT_EATEN_OPTIONS.map((o) => o.value) as [AmountEaten, ...AmountEaten[]];

export function amountLabel(value: AmountEaten): string {
  return AMOUNT_EATEN_OPTIONS.find((o) => o.value === value)?.label ?? value;
}

/**
 * The log for one planned meal slot (same plan, same scheduled instant). If more
 * than one exists, the most recently logged one wins.
 */
export function matchMealLogToSlot<T extends Pick<MealLog, "plan_id" | "scheduled_for" | "logged_at">>(
  logs: T[],
  planId: string,
  scheduledFor: string,
): T | null {
  const target = new Date(scheduledFor).getTime();
  let best: T | null = null;
  for (const log of logs) {
    if (log.plan_id !== planId || !log.scheduled_for) continue;
    if (new Date(log.scheduled_for).getTime() !== target) continue;
    if (!best || new Date(log.logged_at) > new Date(best.logged_at)) best = log;
  }
  return best;
}
