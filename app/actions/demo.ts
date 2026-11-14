"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { ACTIVE_HOUSEHOLD_COOKIE, getMemberships, requireUser } from "@/lib/household";
import type { FormState } from "@/lib/form";
import { createAdminClient } from "@/lib/supabase/admin";
import { demoAccess } from "@/lib/seed/demo-access";
import { runDemoLoader } from "@/lib/seed/run-demo-loader";

/**
 * Load or reset the demo household from data/seed_demo.json.
 * Allowed only for the seed's owner email (first load) or an owner of the demo
 * household (reset). Re-checked here on the server before the service role is used.
 */
export async function loadDemoData(prev: FormState): Promise<FormState> {
  void prev;
  const { user } = await requireUser();
  const memberships = await getMemberships();
  const access = demoAccess(user.email ?? "", memberships);
  if (!access.canLoad && !access.canReset) {
    return { error: "Only the owner of the demo household can load or reset demo data." };
  }

  try {
    const result = await runDemoLoader(createAdminClient());
    const cookieStore = await cookies();
    cookieStore.set(ACTIVE_HOUSEHOLD_COOKIE, result.householdId, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 365,
    });
    revalidatePath("/", "layout");
    const s = result.summary;
    const unlinked = result.unlinkedMemberEmails.length
      ? ` Not yet signed up (linked automatically when they create an account): ${result.unlinkedMemberEmails.join(", ")}.`
      : "";
    return {
      ok: Date.now(),
      message: `Demo data ${access.canReset ? "reset" : "loaded"}: ${s.pets} pets, ${s.meal_logs} meal logs, ${s.health_events} health events, ${s.weight_logs} weights, ${s.medications} medications, ${s.medication_doses} doses, ${s.care_tasks} care tasks.${unlinked}`,
    };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Demo load failed." };
  }
}
