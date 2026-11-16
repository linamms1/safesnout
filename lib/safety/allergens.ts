import { ALLERGEN_GROUPS, type AllergenGroup } from "@/lib/ingredient-synonyms";

export interface AllergenHit {
  /** The allergy as the owner logged it, e.g. "chicken". */
  allergy: string;
  /** Ingredient phrases found in the text, in the order they appear. */
  found: string[];
  /** "contains" = confirmed; "may_contain" = only ambiguous terms matched. */
  level: "contains" | "may_contain";
  message: string;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Word-boundary, case-insensitive, allowing a plural "s"/"es"; hyphens and spaces are interchangeable. */
function termRegex(term: string): RegExp {
  const body = escapeRegex(term.toLowerCase()).replace(/[-\s]+/g, "[-\\s]+");
  return new RegExp(`(?<![a-z0-9])${body}(?:e?s)?(?![a-z0-9])`, "gi");
}

interface Span {
  term: string;
  start: number;
  end: number;
}

/**
 * Find which of `terms` occur in `text`. A shorter term is dropped when every place it
 * occurs is inside a longer matched term ("chicken" inside "chicken meal"), so the
 * result lists the phrases the owner would actually see on the label.
 */
export function findTerms(text: string, terms: string[]): string[] {
  const spans: Span[] = [];
  for (const term of new Set(terms.map((t) => t.toLowerCase()))) {
    for (const m of text.matchAll(termRegex(term))) {
      spans.push({ term, start: m.index!, end: m.index! + m[0].length });
    }
  }
  const kept = spans.filter(
    (s) => !spans.some((o) => o !== s && o.term.length > s.term.length && o.start <= s.start && o.end >= s.end),
  );
  kept.sort((a, b) => a.start - b.start);
  return [...new Set(kept.map((s) => s.term))];
}

export function groupForAllergy(allergy: string): AllergenGroup | null {
  const a = allergy.trim().toLowerCase();
  return ALLERGEN_GROUPS.find((g) => g.aliases.includes(a) || g.terms.includes(a)) ?? null;
}

function listJoin(items: string[]): string {
  if (items.length <= 1) return items.join("");
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items.at(-1)}`;
}

/**
 * Compare ingredient text (or a food name) with a pet's logged allergies. This runs
 * independently of any toxicity verdict.
 */
export function checkAllergens(text: string, allergies: string[], petName: string): AllergenHit[] {
  if (!text.trim()) return [];
  const hits: AllergenHit[] = [];
  for (const allergy of allergies) {
    const group = groupForAllergy(allergy);
    const confirmTerms = group ? group.terms : [allergy];
    const found = findTerms(text, confirmTerms);
    if (found.length > 0) {
      hits.push({
        allergy,
        found,
        level: "contains",
        message: `Contains ${listJoin(found)}. ${petName} has a logged ${allergy} allergy.`,
      });
      continue;
    }
    const maybe = group ? findTerms(text, group.maybe) : [];
    if (maybe.length > 0) {
      hits.push({
        allergy,
        found: maybe,
        level: "may_contain",
        message: `May contain ${allergy}: ${listJoin(maybe.map((m) => `"${m}"`))} could include it. ${petName} has a logged ${allergy} allergy. Check with the manufacturer.`,
      });
    }
  }
  return hits;
}
