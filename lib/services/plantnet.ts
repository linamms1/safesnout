import "server-only";
import { getPlantNetKey } from "@/lib/env.server";
import { PLANT_MAX_CANDIDATES } from "@/lib/rules-config";
import { parsePlantNet, type PlantCandidate } from "./parsers";

export type PlantIdResult =
  | { ok: true; candidates: PlantCandidate[] }
  | { ok: false; error: string; kind: "config" | "not_found" | "quota" | "service" };

/**
 * Identify a plant photo with the Pl@ntNet v2 identify API
 * (POST https://my-api.plantnet.org/v2/identify/all, see my.plantnet.org/doc/api/identify).
 * Every failure is returned as an error (the verdict becomes not_sure). The request
 * URL carries the API key, so it is never logged.
 */
export async function identifyPlant(image: Blob): Promise<PlantIdResult> {
  let key: string;
  try {
    key = getPlantNetKey();
  } catch {
    return { ok: false, kind: "config", error: "Plant identification is not set up: PLANTNET_API_KEY is missing." };
  }
  const url = new URL("https://my-api.plantnet.org/v2/identify/all");
  url.searchParams.set("api-key", key);
  url.searchParams.set("nb-results", String(PLANT_MAX_CANDIDATES));
  url.searchParams.set("lang", "en");
  url.searchParams.set("include-related-images", "false");

  const form = new FormData();
  form.append("images", image, "plant.jpg");
  form.append("organs", "auto");

  try {
    const res = await fetch(url, { method: "POST", body: form, signal: AbortSignal.timeout(20_000) });
    if (res.status === 404) return { ok: false, kind: "not_found", error: "No plant species was recognized in this photo." };
    if (res.status === 429) return { ok: false, kind: "quota", error: "Plant identification has reached its daily limit." };
    if (res.status === 401 || res.status === 403) {
      return { ok: false, kind: "config", error: "Plant identification is not set up correctly (the Pl@ntNet key was rejected)." };
    }
    if (!res.ok) return { ok: false, kind: "service", error: `Plant identification failed (status ${res.status}).` };
    const candidates = parsePlantNet(await res.json(), PLANT_MAX_CANDIDATES);
    if (candidates.length === 0) return { ok: false, kind: "not_found", error: "No plant species was recognized in this photo." };
    return { ok: true, candidates };
  } catch {
    return { ok: false, kind: "service", error: "Plant identification could not be reached." };
  }
}
