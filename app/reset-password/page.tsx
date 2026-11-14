import type { Metadata } from "next";
import { PawPrint } from "lucide-react";
import { ResetPasswordForm } from "@/components/auth-forms";

export const metadata: Metadata = { title: "New password" };

// Public route (reached from the reset email); the action itself requires the
// recovery session created by /auth/callback.
export default function ResetPasswordPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-10">
      <div className="flex items-center justify-center gap-2 text-2xl font-semibold">
        <PawPrint className="size-7 text-blue-700" aria-hidden />
        SafeSnout
      </div>
      <ResetPasswordForm />
    </main>
  );
}
