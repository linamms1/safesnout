import { PawPrint } from "lucide-react";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-10">
      <div className="flex items-center justify-center gap-2 text-2xl font-semibold">
        <PawPrint className="size-7 text-blue-700" aria-hidden />
        SafeSnout
      </div>
      {children}
    </main>
  );
}
