import "server-only";
import { parseOpenFda, type FdaLabelMatch } from "./parsers";

/**
 * Optional, information-only check of a transcribed drug name against openFDA drug
 * labels. Any failure (rate limit, no match, network) returns null and never blocks
 * saving the medication.
 */
export async function findFdaLabel(name: string | null): Promise<FdaLabelMatch | null> {
  const term = name?.replace(/[^A-Za-z0-9 -]/g, " ").trim();
  if (!term || term.length < 3) return null;
  const quoted = `"${term}"`;
  const search = `openfda.brand_name:${quoted}+openfda.generic_name:${quoted}`;
  const url = `https://api.fda.gov/drug/label.json?search=${encodeURIComponent(search).replace(/%2B/g, "+")}&limit=1`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8_000) });
    if (!res.ok) return null;
    return parseOpenFda(await res.json());
  } catch {
    return null;
  }
}
