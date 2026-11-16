import type { Metadata } from "next";
import { ClipboardCheck, Pill, ScanBarcode } from "lucide-react";
import { BackLink } from "@/components/back-link";
import { VerdictBadge } from "@/components/check/verdict-badge";
import { requireHousehold, requireUser } from "@/lib/household";
import { SAFETY_HISTORY_LIMIT } from "@/lib/rules-config";
import type { SafetyVerdict } from "@/lib/safety/types";
import { formatDateTime } from "@/lib/time";

export const metadata: Metadata = { title: "Safety history" };

interface CheckRow {
  id: string;
  pet_id: string | null;
  user_id: string | null;
  check_type: string;
  input_kind: string;
  input_text: string | null;
  identified_name: string | null;
  verdict: SafetyVerdict;
  verdict_text: string;
  source_attribution: string;
  created_at: string;
}

/** Barcode, ingredient, and label checks have no toxicity verdict, so they get a neutral tag. */
const NEUTRAL_TAGS: Record<string, { label: string; Icon: typeof Pill }> = {
  barcode: { label: "Product looked up", Icon: ScanBarcode },
  ingredients: { label: "Ingredients checked", Icon: ClipboardCheck },
  label: { label: "Label scanned", Icon: Pill },
};

export default async function SafetyHistoryPage({ searchParams }: PageProps<"/check/history">) {
  const { pet: petParam } = await searchParams;
  const ctx = await requireHousehold();
  const { supabase } = await requireUser();
  const tz = ctx.household.timezone;

  const [checks, members] = await Promise.all([
    supabase
      .from("safety_checks")
      .select("id, pet_id, user_id, check_type, input_kind, input_text, identified_name, verdict, verdict_text, source_attribution, created_at")
      .eq("household_id", ctx.household.id)
      .order("created_at", { ascending: false })
      .limit(SAFETY_HISTORY_LIMIT),
    supabase.from("household_members").select("user_id, display_name").eq("household_id", ctx.household.id),
  ]);
  if (checks.error) throw new Error(`Could not load safety history: ${checks.error.message}`);
  const rows = (checks.data ?? []) as CheckRow[];
  const names = new Map((members.data ?? []).map((m) => [m.user_id as string, m.display_name as string]));
  const petNames = new Map(ctx.pets.map((p) => [p.id, p.name]));
  const backPet = typeof petParam === "string" ? `?pet=${petParam}` : "";

  return (
    <div className="flex flex-col gap-4">
      <BackLink href={`/check${backPet}`} label="Back to Check" />
      <h1 className="text-2xl font-semibold">Safety history</h1>
      <p className="text-sm text-muted-foreground">Every check anyone in {ctx.household.name} has run, newest first.</p>
      {rows.length === 0 ? (
        <p className="rounded-xl border-2 border-dashed p-6 text-center">No safety checks yet.</p>
      ) : (
        <ul className="flex flex-col gap-3" data-testid="safety-history">
          {rows.map((r) => {
            const neutral = NEUTRAL_TAGS[r.check_type];
            return (
              <li key={r.id} className="flex flex-col gap-2 rounded-xl border p-4" data-testid="safety-check-row">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {neutral ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-slate-400 px-3 py-1 text-sm font-semibold">
                      <neutral.Icon className="size-4" aria-hidden /> {neutral.label}
                    </span>
                  ) : (
                    <VerdictBadge verdict={r.verdict} />
                  )}
                  <span className="text-sm text-muted-foreground">{formatDateTime(r.created_at, tz)}</span>
                </div>
                <p className="font-medium">
                  {r.identified_name ?? r.input_text ?? "Unidentified item"}
                  {r.identified_name && r.input_text && r.input_kind === "text" && r.identified_name !== r.input_text
                    ? ` (typed "${r.input_text}")`
                    : ""}
                </p>
                <p className="text-sm">{r.verdict_text}</p>
                <p className="text-sm font-medium">{r.source_attribution}</p>
                <p className="text-xs text-muted-foreground">
                  For {(r.pet_id && petNames.get(r.pet_id)) || "a removed pet"} · checked by {(r.user_id && names.get(r.user_id)) || "a former member"}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
