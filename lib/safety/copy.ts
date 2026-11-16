/** Fixed wording used on safety screens. Several sentences are required verbatim by CLAUDE.md. */

export const NOT_SURE_SENTENCE = "Not sure, treat as unsafe until you check with your vet.";
export const NO_MATCH_SOURCE = "Source: no match in our reference lists";
export const DOSING_SENTENCE = "Dosing must come from your vet or the label.";
export const DISCLAIMER = "This is not veterinary advice. When in doubt, contact your veterinarian.";

export const POISON_CONTROL_NUMBER = "(888) 426-4435";
export const POISON_CONTROL_TEL = "tel:+18884264435";
export const POISON_CONTROL_FEE = "A consultation fee may apply.";
export const POISON_CONTROL_HOURS = "available 24 hours a day, 365 days a year";

export const OPFF_ATTRIBUTION = "Data from Open Pet Food Facts, ODbL";
export const OPFF_LICENSE_URL = "https://opendatacommons.org/licenses/odbl/1-0/";

export function sourceLine(sourceName: string | null | undefined): string {
  return sourceName ? `Source: ${sourceName}` : NO_MATCH_SOURCE;
}

export const VERDICT_LABELS = {
  toxic: "Toxic",
  mild: "Mild: use caution",
  safe: "Safe",
  not_sure: "Not sure",
} as const;

export function speciesWord(species: "dog" | "cat"): string {
  return species === "dog" ? "dogs" : "cats";
}

/** The headline sentence on a result card. */
export function verdictHeadline(
  verdict: keyof typeof VERDICT_LABELS,
  itemName: string | null,
  species: "dog" | "cat",
  possible: boolean,
): string {
  if (verdict === "not_sure" || !itemName) return NOT_SURE_SENTENCE;
  const who = speciesWord(species);
  if (verdict === "toxic") {
    return possible ? `This might be ${itemName}, which is toxic to ${who}.` : `${capitalize(itemName)} is toxic to ${who}.`;
  }
  if (verdict === "mild") {
    return possible
      ? `This might be ${itemName}, which can cause mild to moderate problems in ${who}.`
      : `${capitalize(itemName)} can cause mild to moderate problems in ${who}. Avoid or limit it.`;
  }
  return `${capitalize(itemName)} is listed as non-toxic to ${who}.`;
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
