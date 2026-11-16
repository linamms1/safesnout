import "server-only";
import { z } from "zod";
import { ConfigurationError, getPublicEnv } from "./env";

const serverSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
});

/** Server-only configuration. Never import this from a client component. */
export function getServiceRoleKey(): string {
  const result = serverSchema.safeParse({
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  });
  if (!result.success) throw new ConfigurationError(["SUPABASE_SERVICE_ROLE_KEY"]);
  return result.data.SUPABASE_SERVICE_ROLE_KEY;
}

/**
 * Read a server-only variable or throw a ConfigurationError naming it. Used by the
 * Phase 3 services so a missing key shows a clear configuration message (never a
 * fake result). Values are never logged.
 */
function requireVar(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new ConfigurationError([name]);
  return value;
}

/** Anthropic model id for identification and label transcription (e.g. set in Vercel). */
export function getAnthropicConfig(): { apiKey: string; model: string } {
  const missing = ["ANTHROPIC_API_KEY", "ANTHROPIC_MODEL"].filter((n) => !process.env[n]?.trim());
  if (missing.length > 0) throw new ConfigurationError(missing);
  return { apiKey: requireVar("ANTHROPIC_API_KEY"), model: requireVar("ANTHROPIC_MODEL") };
}

export function getPlantNetKey(): string {
  return requireVar("PLANTNET_API_KEY");
}

export function getOpffContactEmail(): string {
  return requireVar("OPFF_CONTACT_EMAIL");
}

export { getPublicEnv };
