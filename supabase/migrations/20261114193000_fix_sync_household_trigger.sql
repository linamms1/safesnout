-- Fix: private.sync_household_from_pet() referenced new.medication_id / new.plan_id
-- directly. PL/pgSQL resolves those fields against the row type of whichever table
-- fired the trigger, so tables without those columns (pet_allergies, etc.) failed with
-- 'record "new" has no field "plan_id"'. Read table-specific columns via jsonb instead.

create or replace function private.sync_household_from_pet()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  pet_household uuid;
  med_pet uuid;
  row_json jsonb := to_jsonb(new);
  plan uuid;
begin
  if new.pet_id is not null then
    select p.household_id into pet_household from public.pets p where p.id = new.pet_id;
    if pet_household is null then
      raise exception 'Pet not found' using errcode = '23503';
    end if;
    new.household_id := pet_household;
  end if;

  if tg_table_name = 'medication_doses' then
    select m.pet_id into med_pet from public.medications m
     where m.id = (row_json ->> 'medication_id')::uuid;
    if med_pet is null or med_pet <> new.pet_id then
      raise exception 'Medication does not belong to this pet' using errcode = '23503';
    end if;
  end if;

  if tg_table_name = 'meal_logs' then
    plan := (row_json ->> 'plan_id')::uuid;
    if plan is not null and not exists (
      select 1 from public.feeding_plans f where f.id = plan and f.pet_id = new.pet_id
    ) then
      raise exception 'Feeding plan does not belong to this pet' using errcode = '23503';
    end if;
  end if;

  if new.household_id is null then
    raise exception 'household_id is required' using errcode = '23502';
  end if;
  return new;
end;
$$;
