import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export const PET_PHOTO_BUCKET = "pet-photos";

/** Pet photos live in a private bucket; pages get short-lived signed URLs. */
export async function signedPetPhotoUrl(supabase: SupabaseClient, path: string | null): Promise<string | null> {
  if (!path) return null;
  const { data } = await supabase.storage.from(PET_PHOTO_BUCKET).createSignedUrl(path, 60 * 60);
  return data?.signedUrl ?? null;
}
