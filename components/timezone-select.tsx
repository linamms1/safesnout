"use client";

import { useSyncExternalStore } from "react";
import { NativeSelect } from "@/components/native-select";

const COMMON = [
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Phoenix",
  "America/Los_Angeles",
  "America/Anchorage",
  "Pacific/Honolulu",
];

function allZones(): string[] {
  try {
    return Intl.supportedValuesOf("timeZone");
  } catch {
    return COMMON;
  }
}

const subscribe = () => () => {};

/** IANA time-zone picker. New households default to the browser's zone. */
export function TimeZoneSelect({ name = "timezone", defaultValue, id = "timezone" }: { name?: string; defaultValue?: string; id?: string }) {
  const browserZone = useSyncExternalStore(
    subscribe,
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    () => "",
  );
  const value = defaultValue ?? browserZone ?? "America/Chicago";
  const zones = allZones();
  const others = zones.filter((z) => !COMMON.includes(z));
  return (
    <NativeSelect id={id} name={name} key={value} defaultValue={value || "America/Chicago"} required>
      <optgroup label="United States">
        {COMMON.map((z) => (
          <option key={z} value={z}>
            {z.replace("_", " ")}
          </option>
        ))}
      </optgroup>
      <optgroup label="All time zones">
        {others.map((z) => (
          <option key={z} value={z}>
            {z.replaceAll("_", " ")}
          </option>
        ))}
      </optgroup>
    </NativeSelect>
  );
}
