# SafeSnout

A shared household pet-care web app for dogs and cats: one source of truth for the whole household, health flags against each pet's own baseline, and safety verdicts from vetted reference data only. Project rules live in [CLAUDE.md](CLAUDE.md), and the phased build plan is in [docs/](docs/SafeSnout_ClaudeCode_Phased_Prompts.md).

**Status: Phase 1 (Foundation) complete.** That covers auth, households and roles, pet profiles, the complete database schema with Row Level Security and Realtime, and the demo-data loader. The Today, Log, Check, Alerts, and Vet Summary screens are placeholders until Phases 2 to 5.

## Stack

Next.js 16 (App Router, `proxy.ts` for auth), TypeScript, Tailwind v4, shadcn/ui (Base UI), Supabase (Postgres, Auth, RLS, Realtime, Storage), Vitest, Playwright.

## Setup

1. `npm install`
2. Create `.env.local` (git-ignored) with:

   | Variable | Used for |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Database and sign-in |
   | `SUPABASE_SERVICE_ROLE_KEY` | Server only: demo loader and tests. Never reaches the browser. |

   Later phases add `ANTHROPIC_API_KEY`, `PLANTNET_API_KEY`, `EMAIL_API_KEY`, `EMAIL_FROM`, `CRON_SECRET`, `OPFF_CONTACT_EMAIL`. If a required variable is missing, the app shows a configuration error page instead of failing silently.
3. Apply the schema: `npx supabase login`, `npx supabase link --project-ref <ref>`, then `npx supabase db push --remote`. Run login and link in a real terminal, because they are interactive.
4. `npm run dev`

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` / `build` / `start` / `lint` / `typecheck` | Standard Next.js tasks |
| `npm test` | Unit tests (Vitest), no network |
| `npm run test:rls` | Integration tests against the **hosted** Supabase project: household isolation (RLS) and demo load/reset. Creates throwaway `rls-test-*@example.com` users and deletes them. |
| `npm run test:e2e` | Playwright on a phone viewport against `npm run start` (run `npm run build` first). Covers invite/join and live sync between two sessions. |
| `npm run test:cleanup` | Removes leftover test accounts if a test run was interrupted |
| `npm run seed:demo` | Loads or resets the demo household from `data/seed_demo.json` |

## Demo data

`data/seed_demo.json` is the only source of demo data. Its timestamps are relative (`-2d@08:00`, `-30h`) and are resolved in the household time zone when the loader runs. Load it **after 3:00 AM household time** so "hours ago" records land on the same local day.

- **Settings → Demo data → Load** appears for the account whose email matches the seed's owner (Alex). **Reset** appears for owners of the demo household. Reset only ever touches the demo household.
- The seed doesn't create accounts. Replace the `example.com` emails in the seed with real team addresses. Members are linked to accounts by email, either when the loader runs or when that person signs up later.

## Manual setup in the Supabase dashboard

- **Authentication → Sign In / Providers → Email:** turn off **Confirm email** (assumption 5 in the docs). If it stays on, sign-up shows "check your email" and the person must confirm first.
- **Authentication → URL Configuration:** set the Site URL to your Vercel URL, and add `http://localhost:3000/**` and `https://<your-vercel-domain>/**` to Redirect URLs. Password-reset links need these.
- Supabase's built-in email sender (used for password resets) is rate-limited to a few emails per hour on the free plan.

## Vercel

Add the same environment variables under Project Settings → Environment Variables, then push to GitHub to deploy a preview.
