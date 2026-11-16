/**
 * Prompts sent to the vision model. RULE 1: they only ask to identify an item or
 * transcribe printed text, never whether something is safe or how much to give.
 * A unit test fails if any of them mentions safety, toxicity, or dosing.
 */
const IDENTIFY_PROMPT = `Identify the main item in this photo.
Return JSON with:
- item_name: the plain common name of the item (for example "grapes", "dark chocolate bar", "golden pothos"). For a medicine or supplement package, use the active ingredient name exactly as printed (for example "ibuprofen"), not the brand.
- category: plant, food, medication, or other.
- confidence: "high" only if you are certain what the item is; otherwise "medium" or "low".
- visible_text: any text printed on the item or its packaging, copied exactly; empty if none.
Only identify and transcribe. Do not comment on the item in any other way.`;

const LABEL_PROMPT = `This is a photo of a medication label. Transcribe only what is printed.
Return JSON with:
- product_name: the drug name as printed.
- strength: the strength as printed (for example "25 mg chewable tablets").
- count: the quantity in the package as printed (for example "30").
- directions: the printed directions for use, copied word for word.
Rules: copy text exactly as printed. If a field is not printed, unreadable, or you are not sure of every character, return null for that field. Never fill in, correct, guess, or calculate a value. Do not add any text that is not on the label.`;

const INGREDIENTS_PROMPT = `This is a photo of a pet food ingredient list. Transcribe the ingredient list exactly as printed, in order, separated by commas as on the label.
Return JSON with ingredients_text. If there is no readable ingredient list, return null. Do not add, correct, or summarize anything.`;

export const VISION_PROMPTS = { IDENTIFY_PROMPT, LABEL_PROMPT, INGREDIENTS_PROMPT };
