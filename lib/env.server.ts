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

export { getPublicEnv };
