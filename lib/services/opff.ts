import "server-only";
import { getOpffContactEmail } from "@/lib/env.server";
import { PRODUCT_CACHE_DAYS, PRODUCT_NOT_FOUND_CACHE_DAYS } from "@/lib/rules-config";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseOpff, type OpffParsed } from "./parsers";

export type ProductLookup =
  | (OpffParsed & { ok: true; fromCache: boolean })
  | { ok: false; error: string; kind: "config" | "service" };

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Look up a pet food barcode with the Open Pet Food Facts v3 API. The result is
 * cached in product_cache, so a product is fetched at most once per cache window:
 * one API call per real user scan, never bulk requests.
 *
 * product_cache is shared reference data: users can read it, only the service role
 * writes it, so the write goes through the server-only admin client.
 */
export async function lookupProduct(barcode: string): Promise<ProductLookup> {
  let contact: string;
  try {
    contact = getOpffContactEmail();
  } catch {
    return {
      ok: false,
      kind: "config",
      error: "Barcode lookup is not set up: OPFF_CONTACT_EMAIL is missing (Open Pet Food Facts requires a contact address).",
    };
  }
  const admin = createAdminClient();

  const cached = await admin.from("product_cache").select("payload, fetched_at").eq("barcode", barcode).maybeSingle();
  if (cached.data) {
    const payload = cached.data.payload as { found: boolean };
    const ageDays = (Date.now() - new Date(cached.data.fetched_at).getTime()) / DAY_MS;
    const maxAge = payload.found ? PRODUCT_CACHE_DAYS : PRODUCT_NOT_FOUND_CACHE_DAYS;
    if (ageDays < maxAge) return { ok: true, fromCache: true, ...(payload as OpffParsed) };
  }

  let parsed: OpffParsed;
  try {
    const url = `https://world.openpetfoodfacts.org/api/v3/product/${encodeURIComponent(barcode)}.json?fields=product_name,product_name_en,brands,ingredients_text,ingredients_text_en,image_front_small_url,image_front_url`;
    const res = await fetch(url, {
      headers: { "User-Agent": `SafeSnout/0.3 (pet care web app; ${contact})`, Accept: "application/json" },
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status === 404) parsed = { found: false };
    else if (!res.ok) return { ok: false, kind: "service", error: `Open Pet Food Facts is not responding (status ${res.status}). Try again later.` };
    else parsed = parseOpff(await res.json(), barcode);
  } catch {
    return { ok: false, kind: "service", error: "Open Pet Food Facts could not be reached. Try again later." };
  }

  await admin
    .from("product_cache")
    .upsert({ barcode, source: "open_pet_food_facts", payload: parsed, fetched_at: new Date().toISOString() });
  return { ok: true, fromCache: false, ...parsed };
}
