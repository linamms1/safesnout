"use client";

import { useActionState } from "react";
import { Database, RotateCcw } from "lucide-react";
import { loadDemoData } from "@/app/actions/demo";
import { FormMessage } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { initialFormState } from "@/lib/form";

export function DemoDataPanel({ mode }: { mode: "load" | "reset" }) {
  const [state, action] = useActionState(loadDemoData, initialFormState);
  return (
    <form
      action={action}
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        if (mode === "reset" && !window.confirm("Reset the demo household? All demo pets and logs return to the original seed data.")) {
          e.preventDefault();
        }
      }}
    >
      <FormMessage state={state} />
      <SubmitButton pendingText={mode === "reset" ? "Resetting..." : "Loading..."} variant={mode === "reset" ? "outline" : "default"}>
        {mode === "reset" ? (
          <>
            <RotateCcw aria-hidden /> Reset demo data
          </>
        ) : (
          <>
            <Database aria-hidden /> Load demo data
          </>
        )}
      </SubmitButton>
    </form>
  );
}
