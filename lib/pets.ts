import { PET_COLORS } from "@/lib/rules-config";

export type Species = "dog" | "cat";

export function petTheme(species: Species) {
  return PET_COLORS[species];
}

export const SEX_OPTIONS = [
  "female (spayed)",
  "female (intact)",
  "male (neutered)",
  "male (intact)",
  "unknown",
] as const;
