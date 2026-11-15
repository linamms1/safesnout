import type { HealthEventType } from "@/lib/types";

export const HEALTH_EVENT_TYPES: { value: HealthEventType; label: string }[] = [
  { value: "vomiting", label: "Vomiting" },
  { value: "diarrhea", label: "Diarrhea" },
  { value: "stool_issue", label: "Stool issue" },
  { value: "hairball", label: "Hairball" },
  { value: "allergic_flare_up", label: "Allergic flare-up" },
  { value: "scratching", label: "Scratching more than usual" },
  { value: "lethargy", label: "Lethargy" },
  { value: "other", label: "Other" },
];

export const HEALTH_EVENT_VALUES = HEALTH_EVENT_TYPES.map((t) => t.value) as [HealthEventType, ...HealthEventType[]];

export function healthEventLabel(type: HealthEventType): string {
  return HEALTH_EVENT_TYPES.find((t) => t.value === type)?.label ?? type;
}
