import { z } from "zod";

/**
 * Public (browser-safe) configuration. Next.js inlines NEXT_PUBLIC_* values at
 * build time, so they must be referenced literally here.
 */
const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url({ message: "NEXT_PUBLIC_SUPABASE_URL must be a URL" }),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20, "NEXT_PUBLIC_SUPABASE_ANON_KEY is missing"),
});

export type PublicEnv = z.infer<typeof publicSchema>;

export class ConfigurationError extends Error {
  constructor(public readonly missing: string[]) {
    super(
      `SafeSnout is not configured: missing or invalid ${missing.join(", ")}. ` +
        "Add them to .env.local (local) or Vercel Project Settings > Environment Variables.",
    );
    this.name = "ConfigurationError";
  }
}

export function parsePublicEnv(source: Record<string, string | undefined>): PublicEnv {
  const result = publicSchema.safeParse(source);
  if (!result.success) {
    throw new ConfigurationError(result.error.issues.map((i) => String(i.path[0])));
  }
  return result.data;
}

export function getPublicEnv(): PublicEnv {
  return parsePublicEnv({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });
}

/** Returns the list of missing public variables without throwing. */
export function missingPublicEnv(): string[] {
  try {
    getPublicEnv();
    return [];
  } catch (e) {
    return e instanceof ConfigurationError ? e.missing : ["NEXT_PUBLIC_SUPABASE_URL"];
  }
}
