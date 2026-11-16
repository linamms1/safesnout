import { AlertCircle, Settings } from "lucide-react";
import type { ErrorResult } from "@/lib/safety/results";

/** A user error, or a clear configuration error when a key is missing (rule 8: no fake results). */
export function ErrorNotice({ result }: { result: ErrorResult | { kind: string; message?: string; config?: boolean } }) {
  const message = "message" in result && result.message ? result.message : "Something went wrong. Please try again.";
  const config = "config" in result && result.config;
  return (
    <p
      role="alert"
      data-testid={config ? "config-error" : "check-error"}
      className="flex items-start gap-2 rounded-lg border border-red-700 bg-red-50 p-3 text-sm text-red-900"
    >
      {config ? <Settings className="mt-0.5 size-4 shrink-0" aria-hidden /> : <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />}
      <span>
        {config && <strong>Configuration error: </strong>}
        {message}
      </span>
    </p>
  );
}
