"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ClipboardPlus, ExternalLink, ImageUp, ListPlus, Search } from "lucide-react";
import { checkIngredients, lookupBarcode, transcribeIngredientPhoto } from "@/app/actions/check";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { normalizeBarcode } from "@/lib/barcode";
import { OPFF_ATTRIBUTION, OPFF_LICENSE_URL } from "@/lib/safety/copy";
import type { CheckActionResult, ProductMissingResult } from "@/lib/safety/results";
import { AllergenWarnings } from "./allergen-warning";
import { BarcodeScanner } from "./barcode-scanner";
import { ErrorNotice } from "./error-notice";
import { downscalePhoto } from "./photo-utils";

function feedingPlanHref(petId: string, name: string | null, barcode: string | null, ingredients: string) {
  const p = new URLSearchParams({ pet: petId, ingredients });
  if (name) p.set("food", name);
  if (barcode) p.set("barcode", barcode);
  return `/pets/${petId}/plans/new?${p}`;
}

function logMealHref(petId: string, name: string | null, ingredients: string) {
  const p = new URLSearchParams({ pet: petId, food: name ?? "Pet food", ingredients, meal: "1" });
  return `/log?${p}#extra-food`;
}

function NoAllergenNote({ petName, show }: { petName: string; show: boolean }) {
  if (!show) return null;
  return (
    <p className="text-sm text-muted-foreground" data-testid="no-allergen-match">
      None of {petName}&apos;s logged allergens were found in the listed ingredients. This is not a safety verdict; check the
      label yourself too.
    </p>
  );
}

function IngredientActions({ petId, name, barcode, ingredients }: { petId: string; name: string | null; barcode: string | null; ingredients: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" className="min-h-11" render={<Link href={feedingPlanHref(petId, name, barcode, ingredients)} />}>
        <ListPlus aria-hidden /> Add to feeding plan
      </Button>
      <Button variant="outline" className="min-h-11" render={<Link href={logMealHref(petId, name, ingredients)} />}>
        <ClipboardPlus aria-hidden /> Log as meal
      </Button>
    </div>
  );
}

/** Pet food barcode: scan or type, look up in Open Pet Food Facts, then the allergen cross-check. */
export function BarcodePanel({ petId }: { petId: string }) {
  const [pending, startTransition] = useTransition();
  const [manual, setManual] = useState("");
  const [result, setResult] = useState<CheckActionResult | null>(null);

  function lookup(raw: string) {
    const check = normalizeBarcode(raw);
    if (!check.ok) {
      // Invalid codes are rejected here: no lookup is made.
      setResult({ kind: "error", message: check.error });
      return;
    }
    setResult(null);
    startTransition(async () => setResult(await lookupBarcode(petId, check.code)));
  }

  return (
    <div className="flex flex-col gap-4">
      <BarcodeScanner onDetected={lookup} disabled={pending} />
      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          lookup(manual);
        }}
      >
        <Label htmlFor="barcode_manual">Or type the barcode digits</Label>
        <div className="flex gap-2">
          <Input
            id="barcode_manual"
            inputMode="numeric"
            autoComplete="off"
            maxLength={18}
            placeholder="8 to 14 digits"
            value={manual}
            onChange={(e) => setManual(e.target.value)}
          />
          <Button type="submit" className="min-h-11" disabled={pending}>
            <Search aria-hidden /> Look up
          </Button>
        </div>
      </form>
      <Button
        type="button"
        variant="link"
        className="min-h-11 self-start px-0"
        onClick={() => setResult({ kind: "product_missing", petId, barcode: null, reason: "manual", product: null })}
      >
        No barcode? Check an ingredient list instead
      </Button>
      {pending && <p role="status">Looking up the product...</p>}
      {result && <BarcodeResult key={result.kind === "product_missing" ? `${result.reason}-${result.barcode}` : result.kind} result={result} petId={petId} />}
    </div>
  );
}

function BarcodeResult({ result, petId }: { result: CheckActionResult; petId: string }) {
  if (result.kind === "error") return <ErrorNotice result={result} />;
  if (result.kind === "product_missing") return <IngredientFallback missing={result} petId={petId} />;
  if (result.kind === "product") {
    const p = result.product;
    return (
      <Card data-testid="product-result">
        <CardHeader>
          <CardTitle className="text-lg">{p.name ?? "Unnamed product"}</CardTitle>
          <CardDescription>
            {p.brand ? `${p.brand} · ` : ""}Barcode {p.barcode}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div>
            <p className="text-sm font-medium">Ingredients</p>
            <p className="text-sm" data-testid="product-ingredients">
              {p.ingredientsText}
            </p>
          </div>
          <AllergenWarnings hits={result.allergens} />
          <NoAllergenNote petName={result.petName} show={result.allergens.length === 0} />
          <IngredientActions petId={petId} name={p.name} barcode={p.barcode} ingredients={p.ingredientsText ?? ""} />
          <p className="text-xs text-muted-foreground">
            <a href={p.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline underline-offset-2">
              {OPFF_ATTRIBUTION} <ExternalLink className="size-3" aria-hidden />
            </a>{" "}
            (
            <a href={OPFF_LICENSE_URL} target="_blank" rel="noreferrer" className="underline underline-offset-2">
              license
            </a>
            )
          </p>
        </CardContent>
      </Card>
    );
  }
  return null;
}

/** Not found / no ingredients: photograph the ingredient list, confirm the text, then cross-check. */
function IngredientFallback({ missing, petId }: { missing: ProductMissingResult; petId: string }) {
  const [pending, startTransition] = useTransition();
  const [text, setText] = useState("");
  const [fromPhoto, setFromPhoto] = useState(false);
  const [notice, setNotice] = useState<CheckActionResult | null>(null);
  const [checked, setChecked] = useState<CheckActionResult | null>(null);
  const name = missing.product?.name ?? null;

  function transcribe(file: File | undefined) {
    if (!file) return;
    setNotice(null);
    startTransition(async () => {
      const fd = new FormData();
      fd.set("photo", await downscalePhoto(file));
      const res = await transcribeIngredientPhoto(fd);
      if (res.kind === "transcription") {
        setText(res.ingredientsText);
        setFromPhoto(true);
      } else setNotice(res);
    });
  }

  return (
    <Card data-testid="ingredient-fallback">
      <CardHeader>
        <CardTitle className="text-lg">
          {missing.reason === "not_found"
            ? "Product not found"
            : missing.reason === "no_ingredients"
              ? `No ingredient list for ${name ?? "this product"}`
              : "Check an ingredient list"}
        </CardTitle>
        <CardDescription>
          {missing.reason === "not_found" && `Barcode ${missing.barcode} is not in Open Pet Food Facts. `}
          {missing.reason === "no_ingredients" && "Open Pet Food Facts has this product but no ingredients. "}
          Take a photo of the ingredient list{missing.reason === "manual" ? " or type it in" : " instead"}. You can check and
          edit the text before anything is compared.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 self-start rounded-lg border px-3 text-sm font-medium hover:bg-muted has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50">
          <ImageUp className="size-4" aria-hidden /> Photograph the ingredient list
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            data-testid="ingredient-photo-input"
            disabled={pending}
            onChange={(e) => {
              transcribe(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
        {pending && <p role="status">Reading the ingredient list...</p>}
        {notice && <ErrorNotice result={notice} />}
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            startTransition(async () =>
              setChecked(await checkIngredients({ petId, text, productName: name, barcode: missing.barcode, fromPhoto })),
            );
          }}
        >
          <Label htmlFor="ingredients_confirm">Ingredient list (check it matches the label)</Label>
          <Textarea
            id="ingredients_confirm"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={4000}
            rows={5}
            placeholder="Chicken, chicken meal, brown rice, ..."
          />
          <Button type="submit" className="min-h-11 self-start" disabled={pending || !text.trim()}>
            Confirm and check ingredients
          </Button>
        </form>
        {checked?.kind === "ingredients" && (
          <div className="flex flex-col gap-3" data-testid="ingredients-result">
            <AllergenWarnings hits={checked.allergens} />
            <NoAllergenNote petName={checked.petName} show={checked.allergens.length === 0} />
            <IngredientActions petId={petId} name={name} barcode={missing.barcode} ingredients={checked.ingredientsText} />
          </div>
        )}
        {checked?.kind === "error" && <ErrorNotice result={checked} />}
      </CardContent>
    </Card>
  );
}
