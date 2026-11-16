/**
 * Deterministic name normalization for safety lookups: lowercase, trim, collapse
 * whitespace, and singularize each word with a few simple rules. The same function
 * is applied to user input and to reference names, so "Grapes" and "grape" meet.
 */

const KEEP_AS_IS = /(ss|us|is|ous)$/;

export function singularizeWord(word: string): string {
  if (word.length <= 3 || KEEP_AS_IS.test(word)) return word;
  if (word.endsWith("ies") && word.length > 4) return `${word.slice(0, -3)}y`;
  if (/(s|x|z|ch|sh)es$/.test(word)) return word.slice(0, -2);
  if (word.endsWith("oes")) return word.slice(0, -2);
  if (word.endsWith("s")) return word.slice(0, -1);
  return word;
}

export function normalizeName(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[“”"'’`]/g, "")
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .map(singularizeWord)
    .join(" ");
}

/**
 * Scientific names in the reference data look like "Epipremnum aureum",
 * "Lilium spp., Hemerocallis spp.", "Dracaena trifasciata (Sansevieria)" or just "Rosa".
 * Only full binomials ("Genus species") count as exact species names; "spp." and
 * single-word names are genus-level only.
 */
export function parseBinomials(scientificName: string | null | undefined): string[] {
  if (!scientificName) return [];
  return scientificName
    .replace(/\([^)]*\)/g, " ")
    .split(/[,;]/)
    .map((part) => part.trim().split(/\s+/).filter(Boolean))
    .filter((words) => words.length >= 2 && /^[A-Z][a-z-]+$/.test(words[0]) && /^[a-z][a-z-]+$/.test(words[1]))
    .filter((words) => !/^spp?\.?$/.test(words[1]))
    .map((words) => `${words[0]} ${words[1]}`.toLowerCase());
}

/** "Lilium longiflorum L." -> "lilium longiflorum" (drops the author citation). */
export function binomialOf(name: string | null | undefined): string | null {
  if (!name) return null;
  const words = name.trim().split(/\s+/);
  if (words.length < 2) return null;
  if (!/^[A-Z]?[a-z-]+$/i.test(words[0]) || !/^[a-z][a-z-]+$/.test(words[1])) return null;
  return `${words[0]} ${words[1]}`.toLowerCase();
}

/** First word of a scientific name, lowercased: "Lilium longiflorum" -> "lilium". */
export function genusOf(name: string | null | undefined): string | null {
  if (!name) return null;
  const first = name.trim().split(/\s+/)[0];
  return first && /^[A-Za-z-]+$/.test(first) ? first.toLowerCase() : null;
}
