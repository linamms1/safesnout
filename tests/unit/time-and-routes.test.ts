import { describe, expect, it } from "vitest";
import { birthDateFromApproxAge, describeAge, formatDateTime, isValidTimeZone } from "@/lib/time";
import { isPublicPath, safeNextPath } from "@/lib/routes";
import { ConfigurationError, parsePublicEnv } from "@/lib/env";
import { PET_COLORS } from "@/lib/rules-config";
import { petTheme } from "@/lib/pets";

describe("time display", () => {
  it("shows UTC instants in the household time zone", () => {
    expect(formatDateTime("2026-11-13T00:14:00Z", "America/Chicago")).toBe("Thu, Nov 12, 6:14 PM");
    expect(formatDateTime("2026-11-13T00:14:00Z", "Asia/Tokyo")).toBe("Fri, Nov 13, 9:14 AM");
  });
  it("validates time zones", () => {
    expect(isValidTimeZone("America/Chicago")).toBe(true);
    expect(isValidTimeZone("Mars/Olympus")).toBe(false);
  });
  it("describes age and approximates birth dates", () => {
    expect(describeAge("2022-09-16", new Date(2026, 10, 14))).toBe("4 yr 1 mo");
    expect(birthDateFromApproxAge(3, new Date(2026, 10, 14))).toBe("2023-11-01");
  });
});

describe("routes", () => {
  it("only sign-in style pages are public", () => {
    expect(isPublicPath("/sign-in")).toBe(true);
    expect(isPublicPath("/today")).toBe(false);
    expect(isPublicPath("/invite/abc")).toBe(false);
    expect(isPublicPath("/pets")).toBe(false);
  });
  it("blocks open redirects", () => {
    expect(safeNextPath("/invite/abc")).toBe("/invite/abc");
    expect(safeNextPath("//evil.com")).toBe("/today");
    expect(safeNextPath("https://evil.com")).toBe("/today");
    expect(safeNextPath(null)).toBe("/today");
  });
});

describe("env", () => {
  it("raises a configuration error naming missing variables", () => {
    expect(() => parsePublicEnv({})).toThrow(ConfigurationError);
    let missing: string[] = [];
    try {
      parsePublicEnv({ NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co" });
    } catch (e) {
      missing = (e as ConfigurationError).missing;
    }
    expect(missing).toEqual(["NEXT_PUBLIC_SUPABASE_ANON_KEY"]);
  });
});

describe("pet colors", () => {
  it("dogs are blue and cats are orange", () => {
    expect(petTheme("dog")).toBe(PET_COLORS.dog);
    expect(petTheme("cat")).toBe(PET_COLORS.cat);
    expect(PET_COLORS.dog.solid).toBe("#1d4ed8");
    expect(PET_COLORS.cat.solid).toBe("#c2410c");
  });
});
