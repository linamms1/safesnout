import { AlertCircle, CheckCircle2 } from "lucide-react";
import type { FormState } from "@/lib/form";

export function FormMessage({ state }: { state: FormState }) {
  if (state.error) {
    return (
      <p
        role="alert"
        className="flex items-start gap-2 rounded-lg border border-red-700 bg-red-50 p-3 text-sm text-red-900"
      >
        <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>{state.error}</span>
      </p>
    );
  }
  if (state.message) {
    return (
      <p
        role="status"
        className="flex items-start gap-2 rounded-lg border border-green-700 bg-green-50 p-3 text-sm text-green-900"
      >
        <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>{state.message}</span>
      </p>
    );
  }
  return null;
}

export function FieldError({ state, name }: { state: FormState; name: string }) {
  const msg = state.fieldErrors?.[name];
  if (!msg) return null;
  return (
    <p id={`${name}-error`} className="text-sm text-red-800">
      {msg}
    </p>
  );
}
