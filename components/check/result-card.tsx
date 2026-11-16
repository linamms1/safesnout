import Link from "next/link";
import { ClipboardPlus, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DISCLAIMER, NOT_SURE_SENTENCE, VERDICT_LABELS, speciesWord } from "@/lib/safety/copy";
import type { VerdictCheckResult } from "@/lib/safety/results";
import { AllergenWarnings } from "./allergen-warning";
import { PoisonControlLine } from "./poison-control";
import { VerdictBadge } from "./verdict-badge";

const STATUS_TEXT = { toxic: "toxic", mild: "mild", non_toxic: "non-toxic", unknown: "not assessed" } as const;

function logHref(r: VerdictCheckResult): string {
  const name = r.identifiedName ?? r.input;
  const params = new URLSearchParams({ pet: r.petId });
  if (r.logAs === "food") {
    params.set("food", name);
    return `/log?${params}#extra-food`;
  }
  params.set("event", "other");
  params.set("note", `Safety check: ${name} (${VERDICT_LABELS[r.verdict]} for ${speciesWord(r.species)}).`);
  return `/log?${params}`;
}

/** Toxicity verdict card (Phase 3, step 4). */
export function VerdictResultCard({ result: r }: { result: VerdictCheckResult }) {
  const warn = r.verdict !== "safe";
  return (
    <Card data-testid="verdict-result" aria-live="polite">
      <CardHeader className="gap-3">
        <VerdictBadge verdict={r.verdict} possible={r.possible} className="self-start" />
        <CardTitle className="text-lg leading-snug" data-testid="verdict-headline">
          {r.verdict === "not_sure" ? NOT_SURE_SENTENCE : r.headline}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {r.serviceError && (
          <p role="alert" className="rounded-lg border border-amber-700 bg-amber-50 p-3 text-sm text-amber-950" data-testid="service-error">
            {r.serviceError}
          </p>
        )}

        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          <dt className="font-medium">Checked for</dt>
          <dd>
            {r.petName} ({r.species})
          </dd>
          <dt className="font-medium">You entered</dt>
          <dd>{r.input}</dd>
          <dt className="font-medium">Identified as</dt>
          <dd>{r.identifiedName ?? "Not identified"}</dd>
          {r.matched && (
            <>
              <dt className="font-medium">Matched</dt>
              <dd>
                {r.matched.names.join(", ")}
                {r.matched.scientificName ? ` (${r.matched.scientificName})` : ""}
                {r.matched.matchKind === "genus" ? " · same plant genus" : ""}
              </dd>
            </>
          )}
          <dt className="font-medium">Identification</dt>
          <dd>{r.confidenceText}</dd>
          {r.matched?.toxicPrinciple && (
            <>
              <dt className="font-medium">Toxic principle</dt>
              <dd>{r.matched.toxicPrinciple}</dd>
            </>
          )}
          {r.matched?.symptoms && (
            <>
              <dt className="font-medium">Symptoms</dt>
              <dd>{r.matched.symptoms}</dd>
            </>
          )}
        </dl>

        {r.matched?.notes && r.verdict !== "not_sure" && <p className="text-sm text-muted-foreground">{r.matched.notes.split(" Additional sources:")[0]}</p>}

        {r.candidates.length > 0 && (
          <div className="text-sm">
            <p className="font-medium">Possible plants (Pl@ntNet)</p>
            <ul className="mt-1 flex flex-col gap-1" data-testid="plant-candidates">
              {r.candidates.map((c) => (
                <li key={c.scientificName} className="flex flex-wrap justify-between gap-2 rounded border px-2 py-1">
                  <span>
                    {c.commonName ? `${c.commonName} · ` : ""}
                    <i>{c.scientificName}</i>
                  </span>
                  <span className="text-muted-foreground">
                    {Math.round(c.score * 100)}%{c.status ? ` · ${STATUS_TEXT[c.status]}` : " · not in our lists"}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <AllergenWarnings hits={r.allergens} />

        <p className="text-sm font-medium" data-testid="source-line">
          {r.matched ? (
            <>
              {r.sourceLine}{" "}
              <a href={r.matched.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline underline-offset-2">
                View source <ExternalLink className="size-3" aria-hidden />
              </a>
            </>
          ) : (
            r.sourceLine
          )}
        </p>

        <PoisonControlLine prominent={warn} />
        <p className="text-xs text-muted-foreground">{DISCLAIMER}</p>

        <Button variant="outline" className="min-h-11 self-start" render={<Link href={logHref(r)} />}>
          <ClipboardPlus aria-hidden /> Log this
        </Button>
      </CardContent>
    </Card>
  );
}
