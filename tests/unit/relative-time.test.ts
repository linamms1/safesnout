import { describe, expect, it } from "vitest";
import { isRelativeTimestamp, localHHMM, resolveRelative, resolveRelativeDate } from "@/lib/seed/relative-time";

const CHI = "America/Chicago";
// 2026-11-14 15:30 local Chicago (CST, UTC-6) = 21:30Z
const NOW = new Date("2026-11-14T21:30:00Z");

describe("resolveRelative", () => {
  it("resolves -Nd@HH:MM to that local wall time N days ago", () => {
    expect(resolveRelative("-2d@08:00", NOW, CHI).toISOString()).toBe("2026-11-12T14:00:00.000Z");
  });

  it("resolves 0d@ to today and +Nd@ to the future", () => {
    expect(resolveRelative("0d@07:30", NOW, CHI).toISOString()).toBe("2026-11-14T13:30:00.000Z");
    expect(resolveRelative("+5d@09:00", NOW, CHI).toISOString()).toBe("2026-11-19T15:00:00.000Z");
  });

  it("resolves -Nh relative to now, not to the local day", () => {
    expect(resolveRelative("-30h", NOW, CHI).toISOString()).toBe("2026-11-13T15:30:00.000Z");
    expect(resolveRelative("-1h", NOW, CHI).toISOString()).toBe("2026-11-14T20:30:00.000Z");
  });

  it("uses the household's local date, not the UTC date", () => {
    // 2026-11-15 03:00Z is still Nov 14 21:00 in Chicago
    const lateEvening = new Date("2026-11-15T03:00:00Z");
    expect(resolveRelative("0d@08:00", lateEvening, CHI).toISOString()).toBe("2026-11-14T14:00:00.000Z");
  });

  it("keeps the wall-clock time across a DST change", () => {
    // DST ended in Chicago on 2026-11-01. 20 days before Nov 14 is Oct 25 (CDT, UTC-5).
    expect(resolveRelative("-20d@08:00", NOW, CHI).toISOString()).toBe("2026-10-25T13:00:00.000Z");
    expect(localHHMM(resolveRelative("-20d@08:00", NOW, CHI), CHI)).toBe("08:00");
  });

  it("returns local calendar dates for date columns", () => {
    expect(resolveRelativeDate("-1520d@00:00", NOW, CHI)).toBe("2022-09-16");
    expect(resolveRelativeDate("-90d@00:00", NOW, CHI)).toBe("2026-08-16");
  });

  it("rejects malformed values", () => {
    expect(() => resolveRelative("yesterday", NOW, CHI)).toThrow();
    expect(() => resolveRelative("-2d@25:00", NOW, CHI)).toThrow();
    expect(isRelativeTimestamp("-2d@08:00")).toBe(true);
    expect(isRelativeTimestamp("-30h")).toBe(true);
    expect(isRelativeTimestamp("2026-01-01")).toBe(false);
  });
});
