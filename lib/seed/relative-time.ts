import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import { zonedWallTimeToUtc } from "@/lib/time";

/**
 * Seed timestamps are relative so demo scenarios stay fresh:
 *   "-2d@08:00"  2 calendar days before today, 08:00 household local time
 *   "+5d@09:00"  5 days ahead;  "0d@07:30" today
 *   "-30h"       30 hours before `now`
 */
const DAY_AT = /^([+-]?\d+)d@([01]\d|2[0-3]):([0-5]\d)$/;
const HOURS = /^([+-]?\d+)h$/;

export function isRelativeTimestamp(value: unknown): value is string {
  return typeof value === "string" && (DAY_AT.test(value) || HOURS.test(value));
}

/** Resolve a relative timestamp to a UTC instant. */
export function resolveRelative(spec: string, now: Date, timeZone: string): Date {
  const hours = HOURS.exec(spec);
  if (hours) {
    return new Date(now.getTime() + Number(hours[1]) * 60 * 60 * 1000);
  }
  const dayAt = DAY_AT.exec(spec);
  if (dayAt) {
    const localNow = new TZDate(now.getTime(), timeZone);
    return zonedWallTimeToUtc(
      localNow.getFullYear(),
      localNow.getMonth(),
      localNow.getDate() + Number(dayAt[1]),
      Number(dayAt[2]),
      Number(dayAt[3]),
      timeZone,
    );
  }
  throw new Error(`Unrecognized relative timestamp: "${spec}"`);
}

/** Resolve a relative timestamp to a local calendar date "YYYY-MM-DD" (for date columns). */
export function resolveRelativeDate(spec: string, now: Date, timeZone: string): string {
  const instant = resolveRelative(spec, now, timeZone);
  return format(new TZDate(instant.getTime(), timeZone), "yyyy-MM-dd");
}

/** Local "HH:MM" wall-clock time of an instant in a time zone. */
export function localHHMM(instant: Date, timeZone: string): string {
  return format(new TZDate(instant.getTime(), timeZone), "HH:mm");
}
