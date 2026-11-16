import { CANDIDATE_WARN_MIN, PLANT_CONFIDENCE_MIN } from "@/lib/rules-config";
import { findMatches, mostSevere, severityRank, statusFor, type ReferenceIndex } from "./match";
import type { IdCandidate, ReferenceMatch, SafetyStatus, VerdictInput, VerdictResult } from "./types";

const notSure = (
  reason: VerdictResult["reason"],
  extra: Partial<VerdictResult> = {},
): VerdictResult => ({ verdict: "not_sure", matched: null, matchKind: null, candidate: null, possible: false, reason, ...extra });

/** Turn one match into a verdict. A genus-level match can only ever be toxic or mild. */
function verdictFromMatch(match: ReferenceMatch, input: VerdictInput, candidate: IdCandidate): VerdictResult {
  const status: SafetyStatus = statusFor(match.row, input.species);
  const base = { matched: match.row, matchKind: match.kind, candidate, possible: false };
  if (status === "toxic" || status === "mild") return { verdict: status, reason: "match", ...base };
  if (status === "unknown") return notSure("unknown_status", base);
  // non_toxic
  if (match.kind !== "exact") return notSure("genus_only", base);
  return { verdict: "safe", reason: "match", ...base };
}

/**
 * The verdict pipeline (Phase 3, step 3). Deterministic: the same identification and
 * reference data always give the same verdict. When in doubt it returns not_sure.
 */
export function decideVerdict(index: ReferenceIndex, input: VerdictInput): VerdictResult {
  if (input.serviceError) return notSure("service_error");
  const candidates = input.candidates.filter((c) => c.name.trim() !== "");
  if (candidates.length === 0) return notSure("no_candidates");

  if (input.source === "plant") return decidePlant(index, input, candidates);

  const candidate = candidates[0];
  if (input.source === "vision" && input.confidence !== "high") {
    return notSure("low_confidence", { candidate });
  }
  const match = mostSevere(findMatches(index, candidate), input.species);
  if (!match) return notSure("no_match", { candidate });
  return verdictFromMatch(match, input, candidate);
}

function decidePlant(index: ReferenceIndex, input: VerdictInput, candidates: IdCandidate[]): VerdictResult {
  const sorted = [...candidates].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  const top = sorted[0];
  const considered = sorted.filter((c) => (c.score ?? 0) >= CANDIDATE_WARN_MIN);

  // Any toxic or mild candidate above the warning threshold wins, even if the top looks safe.
  let worst: { match: ReferenceMatch; candidate: IdCandidate; status: SafetyStatus } | null = null;
  let anyUnknown: { match: ReferenceMatch; candidate: IdCandidate } | null = null;
  for (const candidate of considered) {
    const match = mostSevere(findMatches(index, candidate), input.species);
    if (!match) continue;
    const status = statusFor(match.row, input.species);
    if (status === "unknown") anyUnknown ??= { match, candidate };
    if (status !== "toxic" && status !== "mild") continue;
    if (!worst || severityRank(status) > severityRank(worst.status)) worst = { match, candidate, status };
  }
  if (worst) {
    const isConfidentTop = worst.candidate === top && (top.score ?? 0) >= PLANT_CONFIDENCE_MIN;
    return {
      verdict: worst.status as "toxic" | "mild",
      matched: worst.match.row,
      matchKind: worst.match.kind,
      candidate: worst.candidate,
      possible: !isConfidentTop,
      reason: isConfidentTop ? "match" : "possible_match",
    };
  }

  if ((top.score ?? 0) < PLANT_CONFIDENCE_MIN) return notSure("low_confidence", { candidate: top });
  if (anyUnknown) {
    return notSure("unknown_status", { matched: anyUnknown.match.row, matchKind: anyUnknown.match.kind, candidate: anyUnknown.candidate });
  }
  const match = mostSevere(findMatches(index, top), input.species);
  if (!match) return notSure("no_match", { candidate: top });
  return verdictFromMatch(match, input, top);
}
