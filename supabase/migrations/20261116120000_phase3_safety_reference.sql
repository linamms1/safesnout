-- Phase 3: make safety_reference fit data/safety_reference.json.
-- The table is empty when this runs (nothing has been loaded yet).
--
-- 1. genus becomes text[]: some rows cover two genera (lily = Lilium + Hemerocallis).
-- 2. safety_category gains 'household' and 'human_medication', used by the file.
-- 3. ref_key: the file's stable row key, so the loader can upsert idempotently and
--    safety_checks.matched_reference_id keeps pointing at the same row on reload.

alter type public.safety_category add value if not exists 'household';
alter type public.safety_category add value if not exists 'human_medication';

drop index if exists public.safety_reference_genus_idx;
alter table public.safety_reference
  alter column genus type text[] using case when genus is null then null else array[genus] end;
create index safety_reference_genus_idx on public.safety_reference using gin (genus);

alter table public.safety_reference add column ref_key text;
alter table public.safety_reference add constraint safety_reference_ref_key_key unique (ref_key);
