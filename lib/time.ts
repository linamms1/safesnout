import { TZDate, tz } from "@date-fns/tz";
import { format } from "date-fns";

/**
 * All timestamps are stored in UTC. These helpers display them in the
 * household's configured IANA time zone.
 */

export function formatInTimeZone(value: string | Date, timeZone: string, pattern: string): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return format(date, pattern, { in: tz(timeZone) });
}

/** e.g. "Fri, Nov 13, 6:00 PM" */
export function formatDateTime(value: string | Date, timeZone: string): string {
  return formatInTimeZone(value, timeZone, "EEE, MMM d, h:mm a");
}

/** e.g. "6:00 PM" */
export function formatTime(value: string | Date, timeZone: string): string {
  return formatInTimeZone(value, timeZone, "h:mm a");
}

/** Local calendar date "YYYY-MM-DD" of an instant in the given time zone. */
export function localDateString(value: string | Date, timeZone: string): string {
  return formatInTimeZone(value, timeZone, "yyyy-MM-dd");
}

/** Format a plain calendar date ("YYYY-MM-DD", no time zone) for display. */
export function formatCalendarDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  return format(new Date(y, m - 1, d), "MMM d, yyyy");
}

/** UTC instant for a local wall-clock time on a local calendar day. */
export function zonedWallTimeToUtc(
  year: number,
  monthIndex: number,
  day: number,
  hours: number,
  minutes: number,
  timeZone: string,
): Date {
  return new Date(new TZDate(year, monthIndex, day, hours, minutes, 0, 0, timeZone).getTime());
}

/** Age in whole years and months between a birth date (YYYY-MM-DD) and today. */
export function describeAge(birthDate: string, today: Date = new Date()): string {
  const [y, m, d] = birthDate.split("-").map(Number);
  let months = (today.getFullYear() - y) * 12 + (today.getMonth() - (m - 1));
  if (today.getDate() < d) months -= 1;
  if (months < 0) return "Not born yet";
  const years = Math.floor(months / 12);
  const rest = months % 12;
  if (years === 0) return `${rest} mo`;
  return rest === 0 ? `${years} yr` : `${years} yr ${rest} mo`;
}

/** Approximate birth date (YYYY-MM-DD) from an age in years, used when the exact date is unknown. */
export function birthDateFromApproxAge(years: number, today: Date = new Date()): string {
  const months = Math.round(years * 12);
  const d = new Date(today.getFullYear(), today.getMonth() - months, 1);
  return format(d, "yyyy-MM-dd");
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** Value for an <input type="datetime-local"> ("YYYY-MM-DDTHH:mm") showing an instant in the household zone. */
export function toLocalDateTimeInput(value: string | Date, timeZone: string): string {
  return formatInTimeZone(value, timeZone, "yyyy-MM-dd'T'HH:mm");
}

/** UTC instant for a "YYYY-MM-DDTHH:mm" wall-clock value entered in the household zone. null if malformed. */
export function fromLocalDateTimeInput(value: string, timeZone: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
  return zonedWallTimeToUtc(y, mo - 1, d, h, mi, timeZone);
}

/** ISO instant `days` days before `now`. */
export function daysAgoIso(days: number, now: Date = new Date()): string {
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString();
}
