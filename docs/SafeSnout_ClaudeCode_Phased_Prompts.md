# SafeSnout: Phased Prompts for Claude Code + Vercel

**Team:** Group 10 (Lina Monsalve, Melanie Hasbun, Myles Jackson)
**Version:** v3. Replaces the v0 version. Rules, data model, and phases are unchanged except where noted in Appendix A.

---

## How to use this document

**One-time setup (the team does this, not Claude Code):**

1. Create a GitHub repo (for example `safesnout`) and clone it to the laptop that will run Claude Code.
2. Create a free Supabase project. Create a Vercel project, import the GitHub repo, and add the Supabase integration from the Vercel Marketplace so the database keys are added to Vercel automatically.
3. Get the keys listed below. Put them in `.env.local` in the repo (Claude Code will add `.env.local` to `.gitignore`) and in Vercel under Project Settings > Environment Variables. Never paste keys into the chat.
4. Copy `seed_demo.json` and `safety_reference.json` into a `data/` folder in the repo.

| Variable | Used for |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Database and sign-in (added by the Supabase integration) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only: demo loader and reference-data loader |
| `ANTHROPIC_API_KEY` | Photo identification and label transcription (Claude, through the Vercel AI SDK) |
| `PLANTNET_API_KEY` | Plant identification (Pl@ntNet) |
| `EMAIL_API_KEY`, `EMAIL_FROM` | Email reminders (for example Resend) |
| `CRON_SECRET` | Protects the scheduled-job endpoint |
| `OPFF_CONTACT_EMAIL` | Contact address sent in the Open Pet Food Facts User-Agent header |

**Running the phases:**

1. Save the **Shared Preamble** below as `CLAUDE.md` in the repo root. Claude Code reads it automatically at the start of every session, so it does not need to be pasted again.
2. Run **Phase 1 through Phase 5 in order**, one phase per session. The code lives in the repo, so a new session picks up where the last one ended.
3. For each phase: start in plan mode, paste the phase prompt, review the plan, then let it build. Do not move on until the phase's acceptance checks pass.
4. At the end of each phase, Claude Code commits the work. Push to GitHub, which deploys a preview on Vercel, and run the manual checks there (two accounts, phones, email).

**What Claude Code can and cannot do here:** it can write code, run the app locally, apply database migrations, run tests, and commit. It cannot create accounts, sign up for API keys, approve paid plans, or check what shows up on a second person's phone. Those steps stay with the team.

**Out of scope for this build:** Smart Vet Feature, Sitter Mode, text/SMS reminders, species other than dogs and cats, payments, native mobile apps.

---

## SHARED PREAMBLE (save as CLAUDE.md in the repo root)

```text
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
```

---

## PHASE 1: Foundation (auth, households, pets, schema, demo data)

**Uses:** `data/seed_demo.json`

```text
[CLAUDE.md is loaded automatically. Start in plan mode.]

PHASE 1 OF 5: FOUNDATION. Build the app shell, authentication, households, pet profiles, the COMPLETE database schema (so later phases do not need migrations), real-time sync, and a demo-data loader. Do not build logging, scanning, alerts, or the vet summary yet.

1. AUTHENTICATION
- Email + password sign up, sign in, sign out, and password reset.
- Protected routes: signed-out users see only the sign-in/sign-up pages.

2. HOUSEHOLDS AND ROLES
- A new user creates a household (name, time zone) or joins one through an email invite link.
- Roles: "owner" (can invite/remove members, edit household, reset demo data) and "member" (everything else). Multiple members share one household and see the same data.
- Row Level Security: a user can read or write ONLY rows belonging to households they are a member of. Enforce in the database, not just the UI.
- Realtime: when one member changes data, other members' open sessions update without a page refresh. Apply this to every table below that users edit.

3. PETS
- Pet profile: name, species (dog or cat only), breed, birth date (or approximate age), sex, target weight with unit (lb or kg), optional photo, notes.
- Allergies: a list of ingredient terms per pet (for example "chicken"), each with a source (owner-entered, or from a flare-up investigation).
- Dashboard shell: a color-coded tab per pet (dog = blue, cat = orange) and a bottom navigation on mobile with these sections: Today, Log, Check, Alerts, Vet Summary. Sections beyond Pets can be placeholder screens for now.

4. DATABASE SCHEMA (create all tables now; every table with household data has a household_id and RLS)
- households(id, name, timezone)
- household_members(household_id, user_id, role, display_name, email, notify_email boolean default true)
- invites(id, household_id, email, token, status, created_by, created_at)
- pets(id, household_id, name, species, breed, birth_date, sex, target_weight, weight_unit, photo_url, notes, created_at)
- pet_allergies(id, pet_id, ingredient_term, source, created_at)
- feeding_plans(id, pet_id, label, food_name, food_barcode nullable, amount_text, meals_per_day, meal_times text[] (local times like "08:00"), ingredients_text nullable, active)
- meal_logs(id, pet_id, plan_id nullable, logged_by, scheduled_for nullable, logged_at, food_name, amount_served_text, amount_eaten enum('all','most','half','little','none'), is_treat boolean, ingredients_text nullable, notes)
- health_events(id, pet_id, logged_by, occurred_at, type enum('vomiting','diarrhea','stool_issue','hairball','allergic_flare_up','scratching','lethargy','other'), notes)
- weight_logs(id, pet_id, logged_by, measured_at, weight, unit)
- medications(id, pet_id, name, strength_text, form, directions_text (copied from the label or typed by the owner, never generated), doses_per_day, dose_times text[], quantity_per_dose, quantity_on_hand, start_date, end_date nullable, label_photo_url nullable, active)
- medication_doses(id, medication_id, pet_id, scheduled_for (date + slot index), given_at, given_by, was_duplicate_confirmed boolean default false)
- care_tasks(id, household_id, pet_id nullable (null means household-wide), title, kind enum('grooming','dental','nails','other'), recurrence_days, last_done_at nullable, next_due_at, active)
- alerts(id, household_id, pet_id nullable, rule_key, severity enum('urgent','warning','info'), message, explanation_json, dedupe_key unique, created_at, dismissed_at nullable, dismissed_by nullable, snoozed_until nullable)
- safety_reference(id, category enum('plant','food','otc_medication','ingredient'), common_names text[], scientific_name nullable, genus nullable, dog_status enum('toxic','mild','non_toxic','unknown'), cat_status enum('toxic','mild','non_toxic','unknown'), toxic_principle nullable, symptoms nullable, source_name, source_url, notes nullable)  -- global reference data, readable by all signed-in users, writable only by service role
- safety_checks(id, household_id, pet_id nullable, user_id, check_type, input_kind enum('text','photo','barcode'), input_text nullable, identified_name nullable, identification_source nullable, identification_confidence nullable, matched_reference_id nullable, verdict enum('toxic','mild','safe','not_sure'), verdict_text, source_attribution, created_at)
- product_cache(barcode primary key, source, payload jsonb, fetched_at)
- email_notifications(id, member_id, kind, ref_id, sent_at, unique(member_id, kind, ref_id))

5. DEMO DATA LOADER (important)
- data/seed_demo.json contains a fake household, pets, feeding plans, logs, medications, and care tasks. Build a "Load demo data" and "Reset demo data" button in Settings, visible only to the owner of a household flagged as demo.
- Timestamps in the seed file are RELATIVE so test scenarios stay fresh. Two formats: "-2d@08:00" means 2 days before today at 08:00 in the household time zone ("+5d@09:00" is 5 days ahead); "-30h" means 30 hours before right now. Resolve these when the loader runs.
- The loader must be idempotent: Reset deletes the demo household's data and re-inserts it.
- Also expose the loader as a script (npm run seed:demo) so it can be run from the terminal during development.
- The seed file does not create sign-in accounts. Map the seed members (alex, jordan) to existing accounts by email; the team will replace the example.com emails with real addresses.
- Use the seed file as the source of truth. Do not invent your own sample data.

6. ACCEPTANCE CHECKS (report pass/fail for each at the end)
A. Two different accounts: A creates a household and a pet, invites B by email, B joins and sees the pet.
B. While B has the app open, A edits the pet's name; B sees the change without refreshing.
C. A third account that is not in the household cannot read the household's pets, even by calling the API directly. Write an automated test for this RLS rule.
D. "Load demo data" creates the demo household with all pets and logs; "Reset" returns it to the original state.
E. Timestamps from the seed appear correct in the household time zone.
```

---

## PHASE 2: Daily logging, medications, and care tasks

```text
[CLAUDE.md is loaded automatically. Start in plan mode.]

PHASE 2 OF 5: LOGGING. Build on the existing Phase 1 code. Do not change the schema except to fix bugs, and tell me if you must. Do not build scanning or alerts yet.

1. TODAY SCREEN (per selected pet)
- Meals: from the pet's active feeding plan, show today's expected meals as check-off cards (time, food, amount). Tapping a card logs it with amount_eaten defaulting to "all"; a second control lets the user pick all / most / half / a little / none instead. "None" means the meal was skipped or refused. Usual meal logged in 2 taps or fewer.
- Medications: show today's doses as check-off cards with the medication name, strength, and the owner-entered directions text.
- Show who logged each item and when, and update in real time when another household member logs something.

2. FEEDING PLANS
- Create and edit a plan once: food name, amount (free text such as "1 cup"), meals per day, meal times, optional ingredients text. A pet can have several plans (for example wet and dry), only active plans appear on Today.

3. AD HOC LOGGING (Log tab)
- Extra food or treat: name, amount, amount eaten, optional ingredients text, "treat/human snack" toggle.
- Health event buttons: vomiting, diarrhea, stool issue, hairball, allergic flare-up, scratching more than usual, lethargy, other. Time defaults to now and can be edited. Optional notes.
- Weight entry: weight, unit, date.

4. MEDICATIONS AND DOUBLE-DOSE PREVENTION
- Add/edit a medication manually: name, strength text, form, directions text (typed by the owner), doses per day, dose times, quantity per dose, quantity on hand, start and optional end date. Never suggest or calculate a dose.
- Each scheduled dose slot can be checked off once. If anyone tries to check off a slot that is already done (or would exceed doses per day), show a confirmation dialog BEFORE saving that says who gave it and when, for example "Alex gave Pepper's [medication] at 8:02 AM. Give another dose?" The default button is Cancel. Only if the user confirms, save the dose with was_duplicate_confirmed = true.
- This must work across household members in real time: if member A checks a dose, member B's screen reflects it immediately and B sees the warning if B tries again.
- Checking off a dose reduces quantity_on_hand by quantity_per_dose.
- Calculate days_remaining = quantity_on_hand / (doses_per_day x quantity_per_dose) and show it on each medication card. Banners for this come in Phase 4.

5. CARE TASKS
- Create tasks for grooming, dental care, nails, or other, tied to ONE specific pet or to the whole household, with a recurrence in days. Marking done sets last_done_at and next_due_at.
- A pet-specific task appears only on that pet's screens (example: cat tooth brushing must never appear on the dog).

6. HISTORY
- A timeline per pet of meals, health events, medications given, and weights, newest first, filterable by type, showing who logged each entry.

7. ACCEPTANCE CHECKS
A. Log a usual meal in 2 taps or fewer.
B. Log a meal as "half" and one as "none"; both appear in history with the correct amount.
C. As user A, check off a morning dose. As user B in the same household, see it appear without refreshing. B tries to check it again and gets the confirmation dialog naming A and the time; cancelling saves nothing; confirming saves with was_duplicate_confirmed = true.
D. quantity_on_hand decreases after a dose; days_remaining updates.
E. A task created for the cat does not appear on the dog's screens.
F. Weight entries are saved and listed.
```

---

## PHASE 3: Safety checker (plants, foods, medications, pet food barcodes)

**Uses:** `data/safety_reference.json` (import it into the `safety_reference` table with a loader script)

```text
[CLAUDE.md is loaded automatically. Start in plan mode.]

PHASE 3 OF 5: SAFETY CHECKER. Build the Check tab. Remember the core rule: AI identifies, code decides. Do not build alerts or the vet summary yet.

1. REFERENCE DATA LOADER
- Import data/safety_reference.json into the safety_reference table (script or owner-only admin action; idempotent). Do not invent rows.

2. CHECK TAB INPUTS
The user first picks which pet the check is for (verdicts are species-specific: use dog_status for dogs and cat_status for cats). Then chooses one of:
- Type a name (food, plant, or medication ingredient)
- Take/upload a photo (plant, human food, or medication/food label)
- Scan a pet food barcode

3. VERDICT PIPELINE (implement exactly; it must be deterministic code, not a model decision)
Step 1, identify:
- Plant photo: call the Pl@ntNet identification API server-side using PLANTNET_API_KEY, following Pl@ntNet's official API documentation. Take the ranked candidate list with scores. Handle quota and network errors by returning not_sure.
- Food or other photo: call a vision-capable Claude model through the AI SDK with a Zod-validated JSON output containing ONLY: item_name, category (plant|food|medication|other), confidence (high|medium|low), visible_text. The prompt must not ask whether the item is safe.
- Typed text: use the text as the identified name with confidence "high".
Step 2, normalize and match: lowercase, trim, singularize; match against safety_reference.common_names or scientific_name (exact). A genus-level match is allowed ONLY to produce a toxic or mild result, NEVER a non_toxic/safe result.
Step 3, decide the verdict (all thresholds in lib/rules-config.ts; start with PLANT_CONFIDENCE_MIN = 0.6 and CANDIDATE_WARN_MIN = 0.15):
- not_sure if: no match, confidence below threshold, model confidence is not "high", any service error.
- For plant photos, consider every candidate with score >= CANDIDATE_WARN_MIN. If ANY of them is toxic or mild for the selected species, show the most severe result with wording like "might be", even if the top candidate looks safe.
- "safe" is returned only when the top candidate meets the confidence minimum, has an exact match with the selected species status non_toxic, and no more-severe candidate exists.
- A status of "unknown" in the reference row means not_sure.
Step 4, show the result card: verdict badge (icon + color + text), the identified item, the species checked, toxic principle and symptoms when present, the source line (rule 3), the identification confidence, the disclaimer and ASPCA Poison Control line (rule 7), and a "Log this" button. For not_sure show exactly the sentence from rule 2. On toxic, mild, and not_sure results, make the ASPCA Poison Control line prominent ("If your pet may have eaten this: call ASPCA Poison Control at (888) 426-4435. A consultation fee may apply."). Also show a persistent "Pet poison emergency?" button at the top of the Check tab that opens this number as a tappable call link.
Step 5, always write a safety_checks row (input, identified name, source, confidence, matched row, verdict).

4. PET FOOD BARCODE
- Decode barcodes in the browser from the camera. Use the native BarcodeDetector API when available and the "barcode-detector" npm package (ZXing WebAssembly) as the fallback, because iOS Safari lacks the native API. Support UPC-A (12 digits) and EAN-13 (13 digits), and EAN-8.
- Also provide a manual entry box that accepts 8 to 14 digits and validates length and the check digit before lookup.
- Look up the product with the Open Pet Food Facts v3 API: https://world.openpetfoodfacts.org/api/v3/product/{barcode}.json . Send a descriptive User-Agent header including OPFF_CONTACT_EMAIL. Make exactly one API call per real user scan, cache the result in product_cache, and never bulk-scrape. Show attribution ("Data from Open Pet Food Facts, ODbL") with a link on every product result.
- If the barcode is not found or has no ingredients, prompt the user to photograph the ingredient list; use the vision model ONLY to transcribe the text; show the transcription in an editable box for the owner to confirm; then continue with the confirmed text.
- Show the product name and ingredient list. Then run the ALLERGEN CROSS-CHECK (next section).
- Offer "Add to feeding plan" and "Log as meal" with the ingredients text attached.

5. ALLERGEN CROSS-CHECK
- Compare the ingredient text against the selected pet's pet_allergies using a synonym table in code (lib/ingredient-synonyms.ts). Starter groups: chicken (chicken meal, chicken fat, chicken by-product, deboned chicken), beef, pork, lamb, turkey, fish, egg, dairy (milk, whey, casein), wheat/gluten, soy, corn. Terms that are ambiguous (for example "poultry" or "animal fat") produce a "may contain" warning, not a confirmed match.
- Show a prominent warning such as "Contains chicken meal. Pepper has a logged chicken allergy." This check runs independently of any toxicity verdict.

6. MEDICATION AND FOOD LABEL SCAN
- Vision model transcribes only what is printed: product name, strength, count, and the printed directions as verbatim text. Fields the model is not sure about are left BLANK. Show everything in an editable form for the owner to confirm.
- Never compute or recommend a dose. If the user types a question like "how much should I give", the app does not answer; show "Dosing must come from your vet or the label."
- Optionally verify name and strength against the openFDA drug label API (https://api.fda.gov/drug/label.json, searching by brand or generic name), displaying "Matched FDA label: ..." as information only, with a DailyMed link. Handle rate limits and no-match gracefully. A failed lookup must not block saving.
- "Create medication" pre-fills the medication form from the confirmed fields. The owner enters the schedule.
- Separate from label scanning, "Is this OTC medication safe for my pet?" is answered only by the safety_reference lookup (category otc_medication).

7. SAFETY HISTORY
- A household-wide list of past checks (who, pet, item, verdict, source, time).

8. ACCEPTANCE CHECKS
A. Typing a common food listed in the reference data returns the correct verdict for the selected species, with the source line.
B. Typing a made-up item ("zorblax root") returns exactly the not_sure sentence.
C. A clear plant photo returns an identification and the matching verdict; a blurry or irrelevant photo returns not_sure.
D. If any plant candidate above CANDIDATE_WARN_MIN is toxic, the result is not "safe".
E. Scanning (or typing) a barcode that exists returns its ingredient list. A barcode that does not exist leads to the ingredient-photo fallback.
F. A product containing chicken ingredients, checked for a pet with a chicken allergy, shows the allergen warning.
G. A prescription label photo extracts printed name/strength/count/directions into editable fields, leaves unsure fields blank, and the app never suggests a dose.
H. Every check appears in Safety History with its source.
I. With PLANTNET_API_KEY removed, plant checks show a clear configuration error or not_sure, never a fake result.
```

---

## PHASE 4: Pattern engine, alerts, and email reminders

```text
[CLAUDE.md is loaded automatically. Start in plan mode.]

PHASE 4 OF 5: PATTERNS, ALERTS, REMINDERS. All rules must be deterministic code (no machine learning, no model calls) so every alert can be explained. All thresholds live in lib/rules-config.ts.

1. DESIGN PRINCIPLE: COMPUTE ON READ, NOT ONLY ON SCHEDULE
Alerts are evaluated (a) when any household member loads the dashboard or Alerts tab, and (b) after any log is saved, and (c) by a scheduled job. Correctness must NEVER depend on how often the scheduled job runs. Persist each alert with a dedupe_key (for example pet + rule + local date) so it is not duplicated and can be dismissed or snoozed for the whole household.

2. APPETITE BASELINE AND ALERT
- Score each meal: all = 1.0, most = 0.75, half = 0.5, little = 0.25, none = 0.
- day_score = average score of that pet's NON-TREAT meal logs (is_treat = false) on that local day. Treats are excluded so a pet that skips meals but eats treats still shows a drop.
- baseline = average day_score over the up-to-7 local days BEFORE the 2-day evaluation window. Require at least 3 days of data in the baseline; otherwise the pet is in a "still learning" state and no appetite alert is raised (show "Learning Pepper's normal: 2 more days of logs needed").
- Raise a WARNING when BOTH of the last 2 local days have day_score <= 0.5 AND each is at least 0.25 below baseline.
- A single skipped or partial meal must NOT alert.
- The alert's explanation shows the numbers: baseline, the two day scores, and the logs used.

3. SPECIES-SPECIFIC RULES
- CAT: if the cat has an active feeding plan, was created more than 24 hours ago, and has no meal log with amount_eaten other than "none" in the last 24 hours, raise an URGENT alert.
- DOG: if 2 or more of the dog's expected meals on the same local day count as skipped, raise a WARNING. A meal counts as skipped if it was logged "none", or if no log exists 3 hours after its scheduled time (SKIPPED_GRACE_HOURS in config). Word the alert as "not eaten or not logged" so it prompts a check-in.

4. ALLERGY ROOT-CAUSE INVESTIGATION
- When a health event of type allergic_flare_up or diarrhea is logged, open an Investigation view showing ALL meal_logs (including treats) from the previous 48 hours, with each entry's ingredient list side by side.
- Highlight ingredients that did NOT appear in this pet's logs in the prior 14 days (the "new variable"), and highlight any ingredient matching the pet's logged allergies using the same synonym table as Phase 3.
- If a logged meal has no ingredients text, show "No ingredients recorded" with a quick-add field.
- Offer "Add to this pet's allergies" for any ingredient (owner confirmation required).

5. TREND VIEW
- A 30-day chart (Recharts) per pet showing daily appetite score as a line, with health events as markers, and a filter to highlight days containing a chosen ingredient.

6. CROSS-REFERENCING NEW FOODS
- Whenever a food, treat, or feeding plan with ingredients is saved for a pet, run the allergen cross-check and raise a WARNING alert if it matches that pet's allergies (example: a chicken-containing food for a pet with a chicken allergy).

7. REMINDERS
- Medication refill: when days_remaining <= 7, show a refill banner (once per medication until refilled) and email it.
- Care tasks (grooming, dental, nails): when next_due_at is today or past, show a banner on the relevant pet only (or household-wide for household tasks) and email it.
- Dose-due reminders are in-app only.

8. ALERT CENTER UI
- Banners at the top of the dashboard for urgent and warning alerts, plus a full Alerts tab. Severity styling: urgent red, warning amber, info blue, each with icon and text.
- Every alert has "Why am I seeing this?" (expands to the explanation numbers), Dismiss (household-wide), and Snooze 24h.

9. EMAIL
- Send via the configured email provider (EMAIL_API_KEY, EMAIL_FROM). Settings let each member turn email on or off and choose categories (alerts, refills, grooming).
- A secured endpoint /api/cron/notify (require the Authorization: Bearer CRON_SECRET header) finds new alerts and due reminders and emails household members, using the email_notifications table to guarantee each notification is sent once per member (idempotent; safe if the job runs twice or not at all).
- Configure Vercel Cron in vercel.json. Vercel sends the CRON_SECRET as the Bearer token automatically when the variable is set. Prefer hourly if the plan allows; on a Hobby plan, cron may be limited to once per day, so the app must still behave correctly (alerts appear in-app instantly) and the README must note that email delivery may lag. Tell me in your final report which schedule you configured.
- If the email provider restricts recipients (for example requiring a verified domain), report that clearly instead of failing silently.

10. ACCEPTANCE CHECKS (use the demo household)
A. Pepper (all meals eaten for a week, then half for the last 2 days): appetite WARNING appears with the explanation numbers.
B. Miso (steady appetite): no alert. A pet that skipped one meal does not alert.
C. A new pet with fewer than 3 baseline days shows "still learning" and no appetite alert.
D. Cat with no non-"none" meal log in 24h: URGENT alert. Dog with 2 skipped meals in one day: WARNING.
E. Log "allergic flare-up": Investigation view lists the previous 48 hours of food with ingredients side by side and highlights the new variable.
F. Save a chicken-containing food for a pet with a chicken allergy: warning alert.
G. A medication with 7 or fewer days remaining shows a refill banner.
H. A cat-only task (tooth brushing) shows only on the cat.
I. Dismiss an alert as user A: it disappears for user B too.
J. Running /api/cron/notify twice sends each email only once.
```

---

## PHASE 5: Vet summary, polish, and QA

```text
[CLAUDE.md is loaded automatically. Start in plan mode.]

PHASE 5 OF 5: VET SUMMARY AND QA. Build on all earlier code.

1. VET SUMMARY (per pet; one printable page)
- Header: pet name, species, breed, age, sex, target weight, date generated.
- Allergies and logged intolerances.
- Active medications: name, strength, schedule and directions exactly as the owner entered them, last dose given, days remaining.
- Weight trajectory chart (full history, most recent first in a small table).
- Appetite consistency for the last 30 days (daily score chart plus a plain-language line such as "Ate most or all meals on 24 of 30 days").
- Health events from the last 30 days (type, date, notes) and any alerts raised in the last 30 days with their explanations.
- Footer: "Prepared from household logs. Not medical advice." plus "Pet poison emergency? ASPCA Poison Control: (888) 426-4435, 24/7. A consultation fee may apply."
- Data must always be live from the database (no caching) so that anything logged a minute ago appears after a refresh. A "Print / Save as PDF" button uses a clean print stylesheet that fits one page where possible.

2. SETTINGS
- Household members list and owner invite/remove, notification preferences, time zone, demo data load/reset (owner of a demo household only).

3. QA PAGE (owner of the demo household only)
- A page listing each test scenario from the checks in Phases 1 to 4 and the demo pet used for it. Where rules are deterministic (appetite, species rules, allergen match, double-dose, refill, reminders), show the live rule output and an expected-versus-actual pass/fail. Add Vitest unit tests for the rules engine using the demo scenarios, and run them.

4. POLISH
- Loading, empty, and error states on every screen. Keyboard and screen reader labels. Verify that every safety result shows its source and that the not_sure sentence is exact everywhere it can appear.

5. FINAL REPORT
- List every feature built, anything not built or mocked, every assumption you made, environment variables required, and known limitations (for example, cron frequency and email recipient limits).

6. ACCEPTANCE CHECKS
A. Log a new meal and a vomiting event for a demo pet, refresh the vet summary: both appear.
B. Change a medication's days remaining below 7: the vet summary reflects it.
C. Print preview shows a clean one-page layout.
D. The QA page runs all deterministic scenarios and shows pass for each.
E. Every toxic, mild, and not_sure result and the vet summary footer show the ASPCA Poison Control number (888) 426-4435 with "A consultation fee may apply"; tapping the number on a phone starts a call.
```

---

## Appendix A: Assumptions and open items

**Confirmed by the team (built into the prompts as written):**

| # | Assumption |
|---|---|
| 1 | **Cat rule:** "24 hours without a meal log" means no meal logged with an amount other than "none" in 24h. |
| 2 | **Dog rule:** a meal counts as skipped if logged "none" or unlogged 3 hours after its scheduled time. |
| 3 | **Appetite thresholds:** day average of 0.5 or lower on 2 consecutive days AND at least 0.25 below baseline; baseline is up to 7 days with at least 3 days of data. |
| 4 | **Plant confidence minimum 0.6; candidate warning at 0.15** (starting values, tunable in `lib/rules-config.ts`). |
| 5 | **Sign-in:** email + password with no email verification step (fine for a class demo; revisit before real users). |
| 6 | **Emergency contact:** ASPCA Poison Control, (888) 426-4435, 24/7, "A consultation fee may apply." No dollar amount is hard-coded because the fee can change. |
| 7 | **Treats are excluded from day_score** (added in v3). Without this, Pepper's chicken jerky day scores 0.67 and the S2 appetite alert never fires. |

**Changed from the v0 version:** CLAUDE.md replaces pasting the preamble; migrations replace v0's database setup; the Anthropic provider is named for model calls; tests are required, not optional; a seed script and an RLS test were added.

**Still worth checking outside the prompt (these depend on outside services, not on our decisions):**

| # | Open item | Why it matters |
|---|---|---|
| A | **Email provider** (e.g., Resend) may limit sending to unverified recipients or domains. | Test early with every team member's address. Not yet verified. |
| B | **Cron frequency** on a free Vercel plan may be once per day, which delays emails for urgent alerts. | In-app alerts are unaffected. Decide whether to upgrade or accept the lag. |
| C | **Reference data licensing:** the ASPCA-derived lists come from third-party compilations. | Confirm acceptable use with the instructor and attribute sources. |

---

## Appendix B: Where each test in `Key_app_features.docx` is covered

| Feature test | Phase |
|---|---|
| Database matching and API lookups | 3 |
| Barcode returns raw ingredient list | 3 |
| Data sufficiency / "unsure" guardrail | 3 (needs file 3) |
| Image recognition across photo quality | 3 |
| AI dosage restriction | 3 |
| Source attribution | 3 |
| Appetite baseline | 4 |
| Species-specific logic | 4 |
| Allergy root-cause analysis | 4 |
| Personalized ingredient cross-referencing | 3 and 4 |
| Household synchronization | 1 and 2 |
| Vet summary | 5 |
| Double-dose prevention | 2 |
| Reminders (grooming, refill 7 days, pet-specific) | 2 and 4 |
