/**
 * Detects questions that ask for a dose. The app never answers these (rule 5); it
 * shows DOSING_SENTENCE instead and does not run a lookup.
 */
const DOSING_PATTERNS = [
  /\bhow (much|many)\b/i,
  /\bdos(e|es|age|ing)\b/i,
  /\b\d+(\.\d+)?\s*(mg|mcg|ml|cc|g|tablets?|pills?|caps(ules)?)\b.*\b(per|for|\/)\b/i,
  /\bmg\s*(per|\/)\s*(kg|lb|pound)/i,
  /\b(should|can|could|may) i (give|administer)\b/i,
  /\bgive (him|her|them|my (dog|cat|pet))\b.*\b(\d|half|two|extra|another|more)\b/i,
];

export function isDosingQuestion(text: string): boolean {
  return DOSING_PATTERNS.some((re) => re.test(text));
}
