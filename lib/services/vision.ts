import "server-only";
import { createAnthropic } from "@ai-sdk/anthropic";
import { generateText, Output } from "ai";
import { z } from "zod";
import { getAnthropicConfig } from "@/lib/env.server";
import { ConfigurationError } from "@/lib/env";
import { VISION_PROMPTS } from "./vision-prompts";

const { IDENTIFY_PROMPT, LABEL_PROMPT, INGREDIENTS_PROMPT } = VISION_PROMPTS;

/**
 * Claude vision, through the Vercel AI SDK. RULE 1: the model only IDENTIFIES items
 * and TRANSCRIBES printed text. None of these prompts ask whether something is safe,
 * toxic, or how much to give; the verdict always comes from safety_reference.
 */

export const identificationSchema = z.object({
  item_name: z.string().describe("Common name of the main item. For a medicine, the active ingredient as printed. Empty string if unknown."),
  category: z.enum(["plant", "food", "medication", "other"]),
  confidence: z.enum(["high", "medium", "low"]),
  visible_text: z.string().describe("Any text printed on the item or packaging, verbatim. Empty string if none."),
});
export type Identification = z.infer<typeof identificationSchema>;

export const medicationLabelSchema = z.object({
  product_name: z.string().nullable(),
  strength: z.string().nullable(),
  count: z.string().nullable(),
  directions: z.string().nullable(),
});
export type MedicationLabel = z.infer<typeof medicationLabelSchema>;

export const ingredientsSchema = z.object({
  ingredients_text: z.string().nullable(),
});

type VisionResult<T> = { ok: true; data: T } | { ok: false; error: string; kind: "config" | "service" };

async function runVision<T>(schema: z.ZodType<T>, prompt: string, image: Uint8Array, mediaType: string): Promise<VisionResult<T>> {
  let config: { apiKey: string; model: string };
  try {
    config = getAnthropicConfig();
  } catch (e) {
    const missing = e instanceof ConfigurationError ? e.missing.join(", ") : "ANTHROPIC_API_KEY";
    return { ok: false, kind: "config", error: `Photo identification is not set up: ${missing} is missing.` };
  }
  const anthropic = createAnthropic({ apiKey: config.apiKey });
  try {
    const result = await generateText({
      model: anthropic(config.model),
      maxOutputTokens: 4000,
      maxRetries: 1,
      abortSignal: AbortSignal.timeout(60_000),
      output: Output.object({ schema }),
      messages: [
        {
          role: "user",
          content: [
            { type: "file", data: image, mediaType },
            { type: "text", text: prompt },
          ],
        },
      ],
    });
    if (result.finishReason !== "stop") {
      return { ok: false, kind: "service", error: "The photo could not be read. Try again with a clearer photo." };
    }
    return { ok: true, data: result.output as T };
  } catch {
    return { ok: false, kind: "service", error: "Photo identification could not be completed. Try again later." };
  }
}

export function identifyItem(image: Uint8Array, mediaType: string) {
  return runVision(identificationSchema, IDENTIFY_PROMPT, image, mediaType);
}

export function transcribeMedicationLabel(image: Uint8Array, mediaType: string) {
  return runVision(medicationLabelSchema, LABEL_PROMPT, image, mediaType);
}

export function transcribeIngredients(image: Uint8Array, mediaType: string) {
  return runVision(ingredientsSchema, INGREDIENTS_PROMPT, image, mediaType);
}
