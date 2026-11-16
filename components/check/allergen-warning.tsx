import { ShieldAlert, ShieldQuestion } from "lucide-react";
import type { AllergenHit } from "@/lib/safety/allergens";

/** Allergen cross-check results. Shown independently of any toxicity verdict. */
export function AllergenWarnings({ hits }: { hits: AllergenHit[] }) {
  if (hits.length === 0) return null;
  return (
    <div className="flex flex-col gap-2" data-testid="allergen-warnings">
      {hits.map((hit) =>
        hit.level === "contains" ? (
          <p
            key={hit.allergy}
            role="alert"
            data-testid="allergen-warning"
            className="flex items-start gap-2 rounded-lg border-2 border-red-700 bg-red-50 p-3 font-medium text-red-950"
          >
            <ShieldAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
            <span>
              <span className="sr-only">Allergy warning: </span>
              {hit.message}
            </span>
          </p>
        ) : (
          <p
            key={hit.allergy}
            data-testid="allergen-maybe"
            className="flex items-start gap-2 rounded-lg border-2 border-amber-600 bg-amber-50 p-3 text-amber-950"
          >
            <ShieldQuestion className="mt-0.5 size-5 shrink-0" aria-hidden />
            <span>{hit.message}</span>
          </p>
        ),
      )}
    </div>
  );
}
