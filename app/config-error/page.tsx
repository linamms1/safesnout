import { missingPublicEnv } from "@/lib/env";

export const dynamic = "force-dynamic";

export default function ConfigErrorPage() {
  const missing = missingPublicEnv();
  return (
    <main className="mx-auto max-w-lg p-6">
      <div role="alert" className="rounded-xl border-2 border-red-700 bg-red-50 p-5 text-red-950">
        <h1 className="text-xl font-semibold">Configuration error</h1>
        {missing.length > 0 ? (
          <>
            <p className="mt-2">SafeSnout cannot reach its database because these settings are missing or invalid:</p>
            <ul className="mt-2 list-disc pl-6 font-mono text-sm">
              {missing.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
            <p className="mt-3 text-sm">
              Add them to <code>.env.local</code> for local development, or to Vercel under Project Settings &gt;
              Environment Variables, then restart the app.
            </p>
          </>
        ) : (
          <p className="mt-2">All required settings are present. <a className="underline" href="/today">Go to the app</a>.</p>
        )}
      </div>
    </main>
  );
}
