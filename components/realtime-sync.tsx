"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { REALTIME_REFRESH_DEBOUNCE_MS } from "@/lib/rules-config";

/** Every user-edited table that carries household_id (see the Phase 1 migration). */
const HOUSEHOLD_TABLES = [
  "household_members",
  "invites",
  "pets",
  "pet_allergies",
  "feeding_plans",
  "meal_logs",
  "health_events",
  "weight_logs",
  "medications",
  "medication_doses",
  "care_tasks",
  "alerts",
  "safety_checks",
] as const;

/**
 * Keeps every open screen in sync with the household. When any member changes
 * data, Supabase Realtime (which applies RLS) notifies this component and the
 * server-rendered page is refreshed without a full reload.
 */
export function RealtimeSync({ householdId }: { householdId: string }) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const supabase = createClient();
    const refresh = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => router.refresh(), REALTIME_REFRESH_DEBOUNCE_MS);
    };

    let channel = supabase.channel(`household:${householdId}`);
    for (const table of HOUSEHOLD_TABLES) {
      // INSERT/UPDATE can be filtered by household. DELETE events carry only the
      // primary key, so they cannot be filtered; any delete triggers a refresh.
      channel = channel
        .on("postgres_changes", { event: "INSERT", schema: "public", table, filter: `household_id=eq.${householdId}` }, refresh)
        .on("postgres_changes", { event: "UPDATE", schema: "public", table, filter: `household_id=eq.${householdId}` }, refresh)
        .on("postgres_changes", { event: "DELETE", schema: "public", table }, refresh);
    }
    channel = channel.on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "households", filter: `id=eq.${householdId}` },
      refresh,
    );
    // SUBSCRIBED arrives before the server is streaming database changes. Only mark
    // the screen live once Postgres changes are flowing, and refresh once then so any
    // change made between the server render and this moment is not missed.
    channel = channel.on("system", {}, (payload: { extension?: string; status?: string }) => {
      if (payload?.extension !== "postgres_changes") return;
      if (payload.status === "ok") {
        document.documentElement.dataset.realtime = "on";
        refresh();
      } else {
        document.documentElement.dataset.realtime = "error";
      }
    });

    let cancelled = false;
    // Make sure Realtime uses the signed-in user's token so RLS lets events through.
    supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      if (data.session) supabase.realtime.setAuth(data.session.access_token);
      channel.subscribe((status) => {
        if (status === "SUBSCRIBED" && document.documentElement.dataset.realtime !== "on") {
          document.documentElement.dataset.realtime = "connecting";
        }
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") document.documentElement.dataset.realtime = "error";
      });
    });

    return () => {
      cancelled = true;
      if (timer.current) clearTimeout(timer.current);
      delete document.documentElement.dataset.realtime;
      supabase.removeChannel(channel);
    };
  }, [householdId, router]);

  return null;
}
