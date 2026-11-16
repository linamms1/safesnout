"use client";

import { useState, useTransition } from "react";
import { Camera, Keyboard, Pill, ScanBarcode, Search } from "lucide-react";
import { checkPhoto, checkText } from "@/app/actions/check";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DOSING_SENTENCE } from "@/lib/safety/copy";
import type { CheckActionResult } from "@/lib/safety/results";
import { cn } from "@/lib/utils";
import { BarcodePanel } from "./barcode-panel";
import { ErrorNotice } from "./error-notice";
import { LabelScanPanel } from "./label-scan-form";
import { downscalePhoto } from "./photo-utils";
import { VerdictResultCard } from "./result-card";

const MODES = [
  { id: "text", label: "Type a name", Icon: Keyboard },
  { id: "photo", label: "Photo", Icon: Camera },
  { id: "barcode", label: "Pet food barcode", Icon: ScanBarcode },
  { id: "label", label: "Medication label", Icon: Pill },
] as const;
type Mode = (typeof MODES)[number]["id"];

/** The four ways to run a check. The selected pet decides the species for every verdict. */
export function CheckModes({ petId, petName }: { petId: string; petName: string }) {
  const [mode, setMode] = useState<Mode>("text");
  return (
    <div className="flex flex-col gap-4">
      <div role="tablist" aria-label="How to check" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {MODES.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`check-tab-${id}`}
            aria-selected={mode === id}
            aria-controls={`check-panel-${id}`}
            onClick={() => setMode(id)}
            className={cn(
              "flex min-h-12 items-center justify-center gap-2 rounded-lg border-2 px-2 text-sm font-medium",
              mode === id ? "border-foreground bg-foreground text-background" : "border-border hover:bg-muted",
            )}
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`check-panel-${mode}`} aria-labelledby={`check-tab-${mode}`}>
        {mode === "text" && <TextPanel petId={petId} petName={petName} />}
        {mode === "photo" && <PhotoPanel petId={petId} />}
        {mode === "barcode" && <BarcodePanel petId={petId} />}
        {mode === "label" && <LabelScanPanel petId={petId} />}
      </div>
    </div>
  );
}

function ResultView({ result }: { result: CheckActionResult | null }) {
  if (!result) return null;
  if (result.kind === "verdict") return <VerdictResultCard result={result} />;
  if (result.kind === "dosing") {
    return (
      <p role="alert" data-testid="dosing-refusal" className="rounded-lg border-2 border-slate-600 bg-slate-50 p-4 font-medium">
        {DOSING_SENTENCE}
      </p>
    );
  }
  if (result.kind === "error") return <ErrorNotice result={result} />;
  return null;
}

function TextPanel({ petId, petName }: { petId: string; petName: string }) {
  const [pending, startTransition] = useTransition();
  const [value, setValue] = useState("");
  const [result, setResult] = useState<CheckActionResult | null>(null);
  return (
    <div className="flex flex-col gap-4">
      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          startTransition(async () => setResult(await checkText(petId, value)));
        }}
      >
        <Label htmlFor="check_text">Food, plant, or medication name</Label>
        <div className="flex gap-2">
          <Input
            id="check_text"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            maxLength={200}
            autoComplete="off"
            placeholder="grapes, sago palm, ibuprofen..."
            required
          />
          <Button type="submit" className="min-h-11" disabled={pending}>
            <Search aria-hidden /> Check
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Checked for {petName}. Only exact matches in our vetted reference lists can give a verdict.
        </p>
      </form>
      {pending && <p role="status">Checking...</p>}
      {!pending && <ResultView result={result} />}
    </div>
  );
}

function PhotoPanel({ petId }: { petId: string }) {
  const [pending, startTransition] = useTransition();
  const [kind, setKind] = useState<"plant" | "item">("plant");
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<CheckActionResult | null>(null);
  return (
    <div className="flex flex-col gap-4">
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!file) return;
          startTransition(async () => {
            const fd = new FormData();
            fd.set("pet_id", petId);
            fd.set("kind", kind);
            fd.set("photo", await downscalePhoto(file));
            setResult(await checkPhoto(fd));
          });
        }}
      >
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">What is in the photo?</legend>
          {(
            [
              ["plant", "A plant or flower"],
              ["item", "Food, a medicine package, or something else"],
            ] as const
          ).map(([value, label]) => (
            <label key={value} className="flex min-h-11 items-center gap-3 rounded-lg border px-3">
              <input type="radio" name="photo_kind" value={value} checked={kind === value} onChange={() => setKind(value)} className="size-5" />
              {label}
            </label>
          ))}
        </fieldset>
        <div className="grid gap-2">
          <Label htmlFor="check_photo">Photo to check</Label>
          <input
            id="check_photo"
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="min-h-11 text-sm file:mr-3 file:min-h-11 file:rounded-lg file:border file:bg-muted file:px-3 file:font-medium"
          />
        </div>
        <Button type="submit" className="min-h-11 self-start" disabled={pending || !file}>
          <Search aria-hidden /> Identify and check
        </Button>
        <p className="text-xs text-muted-foreground">
          Plants are identified with Pl@ntNet; other photos with an AI model. Either way, the verdict comes only from our
          vetted reference lists. Photos are not saved.
        </p>
      </form>
      {pending && <p role="status">Identifying...</p>}
      {!pending && <ResultView result={result} />}
    </div>
  );
}
