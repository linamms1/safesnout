"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ExternalLink, ImageUp, Pill } from "lucide-react";
import { scanMedicationLabel } from "@/app/actions/check";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DOSING_SENTENCE } from "@/lib/safety/copy";
import type { CheckActionResult, LabelScanResult } from "@/lib/safety/results";
import { ErrorNotice } from "./error-notice";
import { downscalePhoto } from "./photo-utils";

/**
 * Medication label scan: the model transcribes what is printed; fields it is unsure
 * of stay blank. The owner confirms everything. No dose is ever computed (rule 5).
 */
export function LabelScanPanel({ petId }: { petId: string }) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<CheckActionResult | null>(null);

  function scan(file: File | undefined) {
    if (!file) return;
    setResult(null);
    startTransition(async () => {
      const fd = new FormData();
      fd.set("pet_id", petId);
      fd.set("photo", await downscalePhoto(file));
      setResult(await scanMedicationLabel(fd));
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Take a clear photo of a prescription or medicine label. SafeSnout copies the printed name, strength, count, and
        directions for you to check. {DOSING_SENTENCE}
      </p>
      <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 self-start rounded-lg border px-3 text-sm font-medium hover:bg-muted has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50">
        <ImageUp className="size-4" aria-hidden /> Photograph the label
        <input
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          data-testid="label-photo-input"
          disabled={pending}
          onChange={(e) => {
            scan(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </label>
      {pending && <p role="status">Reading the label...</p>}
      {result?.kind === "error" && <ErrorNotice result={result} />}
      {result?.kind === "label" && <LabelFields key={result.checkId ?? "label"} result={result} />}
    </div>
  );
}

function LabelFields({ result }: { result: LabelScanResult }) {
  const [fields, setFields] = useState(result.fields);
  const set = (k: keyof typeof fields) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setFields((f) => ({ ...f, [k]: e.target.value }));
  const blanks = (Object.keys(result.fields) as (keyof typeof fields)[]).filter((k) => !result.fields[k]);
  const href = `/pets/${result.petId}/medications/new?${new URLSearchParams({
    pet: result.petId,
    name: fields.product_name,
    strength: fields.strength,
    directions: fields.directions,
    count: fields.count,
  })}`;

  return (
    <Card data-testid="label-result">
      <CardHeader>
        <CardTitle className="text-lg">Check what was read from the label</CardTitle>
        <CardDescription>
          Edit anything that doesn&apos;t match the label exactly.
          {blanks.length > 0 && " Blank fields could not be read with certainty, so fill them in from the label yourself."}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="grid gap-2">
          <Label htmlFor="label_name">Medication name</Label>
          <Input id="label_name" value={fields.product_name} onChange={set("product_name")} maxLength={120} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="label_strength">Strength</Label>
          <Input id="label_strength" value={fields.strength} onChange={set("strength")} maxLength={120} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="label_count">Count in package</Label>
          <Input id="label_count" value={fields.count} onChange={set("count")} maxLength={40} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="label_directions">Directions (as printed)</Label>
          <Textarea id="label_directions" value={fields.directions} onChange={set("directions")} maxLength={2000} rows={4} />
        </div>
        <p className="rounded-lg border bg-muted/40 p-3 text-sm font-medium">{DOSING_SENTENCE}</p>
        {result.fda ? (
          <p className="text-sm" data-testid="fda-match">
            Matched FDA label: {[result.fda.brandName, result.fda.genericName].filter(Boolean).join(" / ")} (for information
            only).{" "}
            {result.fda.dailyMedUrl && (
              <a href={result.fda.dailyMedUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline underline-offset-2">
                View on DailyMed <ExternalLink className="size-3" aria-hidden />
              </a>
            )}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">No matching FDA drug label was found. Many veterinary medicines are not listed there.</p>
        )}
        <Button className="min-h-11 self-start" render={<Link href={href} />} disabled={!fields.product_name.trim()}>
          <Pill aria-hidden /> Create medication
        </Button>
      </CardContent>
    </Card>
  );
}
