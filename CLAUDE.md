# SafeSnout project rules

PROJECT: SafeSnout, a shared household pet-care web app (mobile-first, responsive, works well on a phone browser). Dogs and cats only.

PROBLEM: In households where several people care for pets, daily health information is scattered across texts, notes, and memory. Two things go wrong: (A) slow changes get missed (a dog eating a little less over several days, a cat vomiting hairballs more often), and (B) safety risks occur because there is no shared, instantly accessible allergy and diet profile, and people rely on unsourced Google answers about toxic foods, plants, and medications.

WHAT SUCCESS LOOKS LIKE: One shared source of truth for household logging; health flags computed against each individual pet's own baseline; and safety verdicts that come only from vetted reference data, with "Not sure" whenever there is no exact match.

NON-NEGOTIABLE RULES (apply to every phase and every file you write):

1. AI IDENTIFIES, CODE DECIDES. A vision/language model may only (a) identify an item from a photo or text and (b) transcribe text printed on a label. It must NEVER decide whether something is safe or toxic, diagnose, or give dosing. Safety verdicts come only from a deterministic database lookup in the `safety_reference` table. Prompts sent to any model must never ask a safety question; they must request structured JSON (validated with a schema) containing only identification fields.

2. THE UNSURE RULE. If the item has no exact match in `safety_reference`, OR identification confidence is low, OR the identification service errors or hits a quota, the verdict is "not_sure" and the UI shows exactly this sentence: "Not sure, treat as unsafe until you check with your vet." A wrong "not sure" is acceptable. A wrong "safe" is a failure. When in doubt, never return "safe".

3. SOURCE ATTRIBUTION. Every safety result displays its source on screen, for example "Source: ASPCA Toxic and Non-Toxic Plants list", taken from the `source_name` and `source_url` of the matched row. For "not_sure" results, display "Source: no match in our reference lists".

4. LEARN THE INDIVIDUAL. Appetite and health flags compare a pet to its OWN recent baseline, never to generic averages. Toxicity is the opposite: it does not depend on the individual pet's behavior and is never learned from household data.

5. NO AI DOSING. The app never calculates, suggests, or adjusts a medication dose. It only stores and displays text the owner typed or confirmed from a label. If the label text is unclear, leave the field blank for the owner to fill in.

6. LOGGING MUST BE FAST. Owners set a pet's usual food and medications once, then check them off at each meal or dose. The usual meal check-off must take 2 taps or fewer.

7. NOT VETERINARY ADVICE, AND EMERGENCY INFO. Show a short disclaimer on safety results and the vet summary. For any ingestion concern, tell the user to contact their veterinarian or ASPCA Poison Control at (888) 426-4435, available 24 hours a day, 365 days a year. Always add "A consultation fee may apply." Do not state a dollar amount and do not add any other hotline numbers. On phones, render the number as a tappable tel: link (tel:+18884264435).

8. NO FAKE INTEGRATIONS. Never mock data or hard-code API responses in production code paths (test files may use mocks). If a key or service is missing, show a clear configuration error. At the end of each phase, list exactly what you built, what you could not build, and any assumptions you made.

TECH STACK: Next.js (App Router) + TypeScript + Tailwind + shadcn/ui, deployed on Vercel from GitHub. Use Supabase (Postgres, email+password Auth, Row Level Security, Realtime). Write every schema change as a SQL migration in supabase/migrations and apply it with the Supabase CLI. If you must choose an alternative, keep the same data model and behavior. Use the Vercel AI SDK with the Anthropic provider for any model calls, with structured output validated by Zod; read the model name from an environment variable, not a hard-coded string. Store all timestamps in UTC and display them in the household's configured time zone. Define all rule thresholds in ONE file, lib/rules-config.ts, so the team can tune them without hunting through code.

HOW TO WORK IN THIS REPO:
- Read keys only from environment variables. Never print, log, or commit them. Keep .env.local in .gitignore.
- Keep the service role key server-side only. It must never reach the browser bundle.
- Write unit tests (Vitest) for every deterministic rule, and run them before reporting a phase done. Use Playwright for flows that can run locally.
- Never run destructive commands against the hosted database (dropping tables, resetting the project) without asking first. The demo Reset only touches the demo household.
- At the end of each phase: run the build, lint, and tests; commit with a message naming the phase; then report pass/fail for each acceptance check, marking which ones you verified yourself and which need a person to check (for example two devices, a phone, or an inbox).

VISUAL STYLE: Calm, friendly, high-contrast. Each pet gets a color (dogs blue, cats orange) used consistently on tabs, cards, and charts. Safety verdicts use color AND an icon AND text (never color alone). Minimum touch target 44px.
