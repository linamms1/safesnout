-- SafeSnout Phase 1: complete schema, Row Level Security, Realtime, storage.
-- Every table holding household data carries household_id and is protected by RLS.

create schema if not exists private;
grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.member_role as enum ('owner', 'member');
create type public.invite_status as enum ('pending', 'accepted', 'revoked');
create type public.species as enum ('dog', 'cat');
create type public.weight_unit as enum ('lb', 'kg');
create type public.allergy_source as enum ('owner_entered', 'flare_up_investigation');
create type public.amount_eaten as enum ('all', 'most', 'half', 'little', 'none');
create type public.health_event_type as enum (
  'vomiting', 'diarrhea', 'stool_issue', 'hairball', 'allergic_flare_up', 'scratching', 'lethargy', 'other'
);
create type public.care_task_kind as enum ('grooming', 'dental', 'nails', 'other');
create type public.alert_severity as enum ('urgent', 'warning', 'info');
create type public.safety_category as enum ('plant', 'food', 'otc_medication', 'ingredient');
create type public.safety_status as enum ('toxic', 'mild', 'non_toxic', 'unknown');
create type public.safety_verdict as enum ('toxic', 'mild', 'safe', 'not_sure');
create type public.input_kind as enum ('text', 'photo', 'barcode');

-- ---------------------------------------------------------------------------
-- Small helpers
-- ---------------------------------------------------------------------------
create or replace function private.is_valid_timezone(tz text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from pg_catalog.pg_timezone_names where name = tz);
$$;

create or replace function private.try_uuid(value text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return value::uuid;
exception when others then
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Households and membership
-- ---------------------------------------------------------------------------
create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 120),
  timezone text not null default 'America/Chicago',
  is_demo boolean not null default false,
  demo_key text unique,
  created_at timestamptz not null default now()
);

create table public.household_members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  role public.member_role not null default 'member',
  display_name text not null check (length(btrim(display_name)) between 1 and 80),
  email text not null check (position('@' in email) > 1),
  notify_email boolean not null default true,
  created_at timestamptz not null default now(),
  unique (household_id, user_id)
);
create unique index household_members_household_email_key
  on public.household_members (household_id, lower(email));
create index household_members_user_id_idx on public.household_members (user_id);

create table public.invites (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  email text not null check (position('@' in email) > 1),
  token text not null unique default encode(extensions.gen_random_bytes(32), 'hex'),
  status public.invite_status not null default 'pending',
  created_by uuid references public.household_members (id) on delete set null,
  created_at timestamptz not null default now()
);
create index invites_household_id_idx on public.invites (household_id);

-- ---------------------------------------------------------------------------
-- Pets
-- ---------------------------------------------------------------------------
create table public.pets (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 60),
  species public.species not null,
  breed text,
  birth_date date,
  birth_date_is_estimate boolean not null default false,
  sex text,
  target_weight numeric(6, 2) check (target_weight is null or target_weight > 0),
  weight_unit public.weight_unit not null default 'lb',
  photo_url text,
  notes text,
  created_at timestamptz not null default now()
);
create index pets_household_id_idx on public.pets (household_id);

create table public.pet_allergies (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  pet_id uuid not null references public.pets (id) on delete cascade,
  ingredient_term text not null check (length(btrim(ingredient_term)) between 1 and 80),
  source public.allergy_source not null default 'owner_entered',
  created_at timestamptz not null default now()
);
create unique index pet_allergies_pet_term_key on public.pet_allergies (pet_id, lower(ingredient_term));
create index pet_allergies_household_id_idx on public.pet_allergies (household_id);

-- ---------------------------------------------------------------------------
-- Feeding, logs, weight
-- ---------------------------------------------------------------------------
create table public.feeding_plans (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  pet_id uuid not null references public.pets (id) on delete cascade,
  label text,
  food_name text not null,
  food_barcode text,
  amount_text text,
  meals_per_day integer not null default 2 check (meals_per_day between 1 and 12),
  meal_times text[] not null default '{}',
  ingredients_text text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index feeding_plans_pet_id_idx on public.feeding_plans (pet_id);
create index feeding_plans_household_id_idx on public.feeding_plans (household_id);

create table public.meal_logs (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  pet_id uuid not null references public.pets (id) on delete cascade,
  plan_id uuid references public.feeding_plans (id) on delete set null,
  logged_by uuid references public.household_members (id) on delete set null,
  scheduled_for timestamptz,
  logged_at timestamptz not null default now(),
  food_name text not null,
  amount_served_text text,
  amount_eaten public.amount_eaten not null default 'all',
  is_treat boolean not null default false,
  ingredients_text text,
  notes text,
  created_at timestamptz not null default now()
);
create index meal_logs_pet_logged_at_idx on public.meal_logs (pet_id, logged_at desc);
create index meal_logs_household_id_idx on public.meal_logs (household_id);

create table public.health_events (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  pet_id uuid not null references public.pets (id) on delete cascade,
  logged_by uuid references public.household_members (id) on delete set null,
  occurred_at timestamptz not null default now(),
  type public.health_event_type not null,
  notes text,
  created_at timestamptz not null default now()
);
create index health_events_pet_occurred_idx on public.health_events (pet_id, occurred_at desc);
create index health_events_household_id_idx on public.health_events (household_id);

create table public.weight_logs (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  pet_id uuid not null references public.pets (id) on delete cascade,
  logged_by uuid references public.household_members (id) on delete set null,
  measured_at timestamptz not null default now(),
  weight numeric(6, 2) not null check (weight > 0),
  unit public.weight_unit not null,
  created_at timestamptz not null default now()
);
create index weight_logs_pet_measured_idx on public.weight_logs (pet_id, measured_at desc);
create index weight_logs_household_id_idx on public.weight_logs (household_id);

-- ---------------------------------------------------------------------------
-- Medications (text is owner-entered or label-confirmed; never generated)
-- ---------------------------------------------------------------------------
create table public.medications (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  pet_id uuid not null references public.pets (id) on delete cascade,
  name text not null,
  strength_text text,
  form text,
  directions_text text,
  doses_per_day integer not null default 1 check (doses_per_day between 1 and 24),
  dose_times text[] not null default '{}',
  quantity_per_dose numeric(8, 2) check (quantity_per_dose is null or quantity_per_dose > 0),
  quantity_on_hand numeric(10, 2) check (quantity_on_hand is null or quantity_on_hand >= 0),
  start_date date,
  end_date date,
  label_photo_url text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index medications_pet_id_idx on public.medications (pet_id);
create index medications_household_id_idx on public.medications (household_id);

-- scheduled_for in the spec is "date + slot index": stored as scheduled_date + slot_index,
-- plus the scheduled UTC instant for convenience. No unique constraint: a confirmed
-- duplicate dose (was_duplicate_confirmed = true) is a legitimate second row.
create table public.medication_doses (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  medication_id uuid not null references public.medications (id) on delete cascade,
  pet_id uuid not null references public.pets (id) on delete cascade,
  scheduled_date date not null,
  slot_index integer not null default 0 check (slot_index >= 0),
  scheduled_for timestamptz,
  given_at timestamptz not null default now(),
  given_by uuid references public.household_members (id) on delete set null,
  was_duplicate_confirmed boolean not null default false,
  created_at timestamptz not null default now()
);
create index medication_doses_med_slot_idx on public.medication_doses (medication_id, scheduled_date, slot_index);
create index medication_doses_household_id_idx on public.medication_doses (household_id);

-- ---------------------------------------------------------------------------
-- Care tasks, alerts
-- ---------------------------------------------------------------------------
create table public.care_tasks (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  pet_id uuid references public.pets (id) on delete cascade, -- null = household-wide
  title text not null,
  kind public.care_task_kind not null default 'other',
  recurrence_days integer not null check (recurrence_days > 0),
  last_done_at timestamptz,
  next_due_at timestamptz not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index care_tasks_household_id_idx on public.care_tasks (household_id);
create index care_tasks_pet_id_idx on public.care_tasks (pet_id);

create table public.alerts (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  pet_id uuid references public.pets (id) on delete cascade,
  rule_key text not null,
  severity public.alert_severity not null,
  message text not null,
  explanation_json jsonb not null default '{}'::jsonb,
  dedupe_key text not null unique,
  created_at timestamptz not null default now(),
  dismissed_at timestamptz,
  dismissed_by uuid references public.household_members (id) on delete set null,
  snoozed_until timestamptz
);
create index alerts_household_id_idx on public.alerts (household_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Safety reference (global, vetted data) and checks
-- ---------------------------------------------------------------------------
create table public.safety_reference (
  id uuid primary key default gen_random_uuid(),
  category public.safety_category not null,
  common_names text[] not null,
  scientific_name text,
  genus text,
  dog_status public.safety_status not null default 'unknown',
  cat_status public.safety_status not null default 'unknown',
  toxic_principle text,
  symptoms text,
  source_name text not null,
  source_url text not null,
  notes text,
  created_at timestamptz not null default now()
);
create index safety_reference_common_names_idx on public.safety_reference using gin (common_names);
create index safety_reference_scientific_name_idx on public.safety_reference (lower(scientific_name));
create index safety_reference_genus_idx on public.safety_reference (lower(genus));

create table public.safety_checks (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  pet_id uuid references public.pets (id) on delete set null,
  user_id uuid default auth.uid() references auth.users (id) on delete set null,
  check_type text not null,
  input_kind public.input_kind not null,
  input_text text,
  identified_name text,
  identification_source text,
  identification_confidence text,
  matched_reference_id uuid references public.safety_reference (id) on delete set null,
  verdict public.safety_verdict not null,
  verdict_text text not null,
  source_attribution text not null,
  created_at timestamptz not null default now()
);
create index safety_checks_household_id_idx on public.safety_checks (household_id, created_at desc);

create table public.product_cache (
  barcode text primary key,
  source text not null,
  payload jsonb not null,
  fetched_at timestamptz not null default now()
);

create table public.email_notifications (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.household_members (id) on delete cascade,
  kind text not null,
  ref_id text not null,
  sent_at timestamptz not null default now(),
  unique (member_id, kind, ref_id)
);

-- ---------------------------------------------------------------------------
-- Membership helpers used by RLS (SECURITY DEFINER avoids recursive RLS)
-- ---------------------------------------------------------------------------
create or replace function private.is_household_member(hid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.household_members m
    where m.household_id = hid and m.user_id = (select auth.uid())
  );
$$;

create or replace function private.is_household_owner(hid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.household_members m
    where m.household_id = hid and m.user_id = (select auth.uid()) and m.role = 'owner'
  );
$$;

revoke all on function private.is_household_member(uuid) from public;
revoke all on function private.is_household_owner(uuid) from public;
grant execute on function private.is_household_member(uuid) to authenticated, service_role;
grant execute on function private.is_household_owner(uuid) to authenticated, service_role;
grant execute on function private.try_uuid(text) to authenticated, service_role;
grant execute on function private.is_valid_timezone(text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Integrity triggers
-- ---------------------------------------------------------------------------

-- Validate household time zone.
create or replace function private.households_validate()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not private.is_valid_timezone(new.timezone) then
    raise exception 'Unknown time zone: %', new.timezone using errcode = '22023';
  end if;
  -- Only the service role (demo loader) may flag a household as demo.
  if (select auth.uid()) is not null then
    if tg_op = 'INSERT' and (new.is_demo or new.demo_key is not null) then
      raise exception 'Demo flags are managed by the demo loader' using errcode = '42501';
    end if;
    if tg_op = 'UPDATE' and (new.is_demo is distinct from old.is_demo
                             or new.demo_key is distinct from old.demo_key) then
      raise exception 'Demo flags are managed by the demo loader' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
create trigger households_validate before insert or update on public.households
  for each row execute function private.households_validate();

-- Pets cannot move between households.
create or replace function private.pets_lock_household()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.household_id is distinct from old.household_id then
    raise exception 'A pet cannot be moved to another household' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger pets_lock_household before update on public.pets
  for each row execute function private.pets_lock_household();

-- For every table with a pet_id: household_id is always derived from the pet,
-- so a client can never attach a row to a household it chose.
create or replace function private.sync_household_from_pet()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  pet_household uuid;
  med_pet uuid;
begin
  if new.pet_id is not null then
    select p.household_id into pet_household from public.pets p where p.id = new.pet_id;
    if pet_household is null then
      raise exception 'Pet not found' using errcode = '23503';
    end if;
    new.household_id := pet_household;
  end if;

  if tg_table_name = 'medication_doses' then
    select m.pet_id into med_pet from public.medications m where m.id = new.medication_id;
    if med_pet is null or med_pet <> new.pet_id then
      raise exception 'Medication does not belong to this pet' using errcode = '23503';
    end if;
  end if;

  if tg_table_name = 'meal_logs' and new.plan_id is not null then
    if not exists (select 1 from public.feeding_plans f where f.id = new.plan_id and f.pet_id = new.pet_id) then
      raise exception 'Feeding plan does not belong to this pet' using errcode = '23503';
    end if;
  end if;

  if new.household_id is null then
    raise exception 'household_id is required' using errcode = '23502';
  end if;
  return new;
end;
$$;

-- Actor columns (logged_by, given_by, created_by, dismissed_by) must name a member
-- of the same household. Column names are passed as trigger arguments.
create or replace function private.check_actor_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  col text;
  member uuid;
  row_json jsonb := to_jsonb(new);
begin
  foreach col in array tg_argv loop
    member := (row_json ->> col)::uuid;
    if member is not null and not exists (
      select 1 from public.household_members m
      where m.id = member and m.household_id = new.household_id
    ) then
      raise exception '% must be a member of this household', col using errcode = '23503';
    end if;
  end loop;
  return new;
end;
$$;

-- Trigger names start with a_/b_ so they fire in that order.
create trigger a_sync_household before insert or update on public.pet_allergies
  for each row execute function private.sync_household_from_pet();
create trigger a_sync_household before insert or update on public.feeding_plans
  for each row execute function private.sync_household_from_pet();
create trigger a_sync_household before insert or update on public.meal_logs
  for each row execute function private.sync_household_from_pet();
create trigger a_sync_household before insert or update on public.health_events
  for each row execute function private.sync_household_from_pet();
create trigger a_sync_household before insert or update on public.weight_logs
  for each row execute function private.sync_household_from_pet();
create trigger a_sync_household before insert or update on public.medications
  for each row execute function private.sync_household_from_pet();
create trigger a_sync_household before insert or update on public.medication_doses
  for each row execute function private.sync_household_from_pet();
create trigger a_sync_household before insert or update on public.care_tasks
  for each row execute function private.sync_household_from_pet();
create trigger a_sync_household before insert or update on public.alerts
  for each row execute function private.sync_household_from_pet();
create trigger a_sync_household before insert or update on public.safety_checks
  for each row execute function private.sync_household_from_pet();

create trigger b_check_actor before insert or update on public.meal_logs
  for each row execute function private.check_actor_columns('logged_by');
create trigger b_check_actor before insert or update on public.health_events
  for each row execute function private.check_actor_columns('logged_by');
create trigger b_check_actor before insert or update on public.weight_logs
  for each row execute function private.check_actor_columns('logged_by');
create trigger b_check_actor before insert or update on public.medication_doses
  for each row execute function private.check_actor_columns('given_by');
create trigger b_check_actor before insert or update on public.invites
  for each row execute function private.check_actor_columns('created_by');
create trigger b_check_actor before insert or update on public.alerts
  for each row execute function private.check_actor_columns('dismissed_by');

-- Membership guard: only owners change roles; identity columns are fixed for
-- normal users; a household always keeps at least one owner.
create or replace function private.household_members_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  is_service boolean := (select auth.uid()) is null;
begin
  if tg_op = 'UPDATE' then
    if not is_service then
      if new.household_id is distinct from old.household_id
         or new.user_id is distinct from old.user_id
         or lower(new.email) is distinct from lower(old.email) then
        raise exception 'Membership identity cannot be changed' using errcode = '42501';
      end if;
      if new.role is distinct from old.role and not private.is_household_owner(old.household_id) then
        raise exception 'Only an owner can change roles' using errcode = '42501';
      end if;
    end if;
    if old.role = 'owner' and new.role <> 'owner' and not exists (
      select 1 from public.household_members m
      where m.household_id = old.household_id and m.role = 'owner' and m.id <> old.id
    ) then
      raise exception 'A household must keep at least one owner' using errcode = '23514';
    end if;
    return new;
  end if;

  -- DELETE
  if not is_service and old.role = 'owner' and exists (
    select 1 from public.households h where h.id = old.household_id
  ) and not exists (
    select 1 from public.household_members m
    where m.household_id = old.household_id and m.role = 'owner' and m.id <> old.id
  ) then
    raise exception 'A household must keep at least one owner' using errcode = '23514';
  end if;
  return old;
end;
$$;
create trigger household_members_guard before update or delete on public.household_members
  for each row execute function private.household_members_guard();

-- When someone signs up, link any membership rows already created for their email
-- (for example demo members seeded before the person had an account).
create or replace function private.link_members_on_signup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.household_members m
     set user_id = new.id
   where m.user_id is null
     and new.email is not null
     and lower(m.email) = lower(new.email)
     and not exists (
       select 1 from public.household_members x
       where x.household_id = m.household_id and x.user_id = new.id
     );
  return new;
end;
$$;
create trigger link_members_on_signup after insert on auth.users
  for each row execute function private.link_members_on_signup();

-- ---------------------------------------------------------------------------
-- RPCs for signed-in users
-- ---------------------------------------------------------------------------
create or replace function public.create_household(p_name text, p_timezone text, p_display_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  user_email text;
  new_id uuid;
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  select u.email into user_email from auth.users u where u.id = uid;

  insert into public.households (name, timezone)
  values (btrim(p_name), p_timezone)
  returning id into new_id;

  insert into public.household_members (household_id, user_id, role, display_name, email)
  values (new_id, uid, 'owner', coalesce(nullif(btrim(p_display_name), ''), split_part(user_email, '@', 1)), user_email);

  return new_id;
end;
$$;

-- Returns only what the invite page needs to show.
create or replace function public.get_invite(p_token text)
returns table (household_name text, invited_email text, status public.invite_status)
language sql
stable
security definer
set search_path = ''
as $$
  select h.name, i.email, i.status
  from public.invites i
  join public.households h on h.id = i.household_id
  where i.token = p_token;
$$;

create or replace function public.accept_invite(p_token text, p_display_name text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  user_email text;
  inv public.invites%rowtype;
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  select u.email into user_email from auth.users u where u.id = uid;

  select * into inv from public.invites where token = p_token for update;
  if not found then
    raise exception 'Invite not found' using errcode = 'P0002';
  end if;
  if inv.status <> 'pending' then
    raise exception 'This invite has already been used or was revoked' using errcode = '22023';
  end if;
  if lower(inv.email) <> lower(user_email) then
    raise exception 'This invite was sent to a different email address' using errcode = '42501';
  end if;

  if exists (select 1 from public.household_members m
             where m.household_id = inv.household_id and m.user_id = uid) then
    null; -- already a member
  elsif exists (select 1 from public.household_members m
                where m.household_id = inv.household_id and lower(m.email) = lower(user_email)) then
    update public.household_members m
       set user_id = uid
     where m.household_id = inv.household_id and lower(m.email) = lower(user_email);
  else
    insert into public.household_members (household_id, user_id, role, display_name, email)
    values (inv.household_id, uid, 'member',
            coalesce(nullif(btrim(p_display_name), ''), split_part(user_email, '@', 1)), user_email);
  end if;

  update public.invites set status = 'accepted' where id = inv.id;
  return inv.household_id;
end;
$$;

revoke all on function public.create_household(text, text, text) from public, anon;
revoke all on function public.get_invite(text) from public, anon;
revoke all on function public.accept_invite(text, text) from public, anon;
grant execute on function public.create_household(text, text, text) to authenticated;
grant execute on function public.get_invite(text) to authenticated;
grant execute on function public.accept_invite(text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Service-role-only RPCs (demo loader)
-- ---------------------------------------------------------------------------
create or replace function public.admin_find_user_ids(p_emails text[])
returns table (email text, user_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select lower(u.email)::text, u.id
  from auth.users u
  where lower(u.email) = any (select lower(e) from unnest(p_emails) e);
$$;

-- Replaces the demo household's data in one transaction. The household row (and
-- its id) is kept so open sessions keep working. Only touches the household whose
-- demo_key matches the payload; never any other household.
create or replace function public.load_demo_household(payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  hid uuid;
  h jsonb := payload -> 'household';
  seed_emails text[];
begin
  if coalesce(h ->> 'demo_key', '') = '' then
    raise exception 'payload.household.demo_key is required';
  end if;

  select id into hid from public.households where demo_key = h ->> 'demo_key' for update;

  if hid is null then
    insert into public.households (id, name, timezone, is_demo, demo_key)
    values ((h ->> 'id')::uuid, h ->> 'name', h ->> 'timezone', true, h ->> 'demo_key')
    returning id into hid;
  else
    update public.households
       set name = h ->> 'name', timezone = h ->> 'timezone', is_demo = true
     where id = hid;
    -- Child data. Deleting pets cascades to every pet-scoped table.
    delete from public.alerts where household_id = hid;
    delete from public.safety_checks where household_id = hid;
    delete from public.care_tasks where household_id = hid;
    delete from public.invites where household_id = hid;
    delete from public.pets where household_id = hid;
  end if;

  -- Seed members are replaced; other people who joined the demo household stay.
  select array_agg(lower(m ->> 'email')) into seed_emails
  from jsonb_array_elements(payload -> 'household_members') m;
  delete from public.household_members
   where household_id = hid and lower(email) = any (seed_emails);

  insert into public.household_members (id, household_id, user_id, role, display_name, email, notify_email)
  select r.id, hid, r.user_id, r.role, r.display_name, r.email, coalesce(r.notify_email, true)
  from jsonb_populate_recordset(null::public.household_members, payload -> 'household_members') r;

  insert into public.invites (id, household_id, email, token, status, created_by, created_at)
  select r.id, hid, r.email, r.token, coalesce(r.status, 'pending'), r.created_by, coalesce(r.created_at, now())
  from jsonb_populate_recordset(null::public.invites, payload -> 'invites') r;

  insert into public.pets (id, household_id, name, species, breed, birth_date, birth_date_is_estimate,
                           sex, target_weight, weight_unit, photo_url, notes, created_at)
  select r.id, hid, r.name, r.species, r.breed, r.birth_date, coalesce(r.birth_date_is_estimate, false),
         r.sex, r.target_weight, coalesce(r.weight_unit, 'lb'), r.photo_url, r.notes, coalesce(r.created_at, now())
  from jsonb_populate_recordset(null::public.pets, payload -> 'pets') r;

  insert into public.pet_allergies (id, household_id, pet_id, ingredient_term, source, created_at)
  select r.id, hid, r.pet_id, r.ingredient_term, coalesce(r.source, 'owner_entered'), coalesce(r.created_at, now())
  from jsonb_populate_recordset(null::public.pet_allergies, payload -> 'pet_allergies') r;

  insert into public.feeding_plans (id, household_id, pet_id, label, food_name, food_barcode, amount_text,
                                    meals_per_day, meal_times, ingredients_text, active)
  select r.id, hid, r.pet_id, r.label, r.food_name, r.food_barcode, r.amount_text,
         r.meals_per_day, coalesce(r.meal_times, '{}'), r.ingredients_text, coalesce(r.active, true)
  from jsonb_populate_recordset(null::public.feeding_plans, payload -> 'feeding_plans') r;

  insert into public.meal_logs (id, household_id, pet_id, plan_id, logged_by, scheduled_for, logged_at, food_name,
                                amount_served_text, amount_eaten, is_treat, ingredients_text, notes)
  select r.id, hid, r.pet_id, r.plan_id, r.logged_by, r.scheduled_for, r.logged_at, r.food_name,
         r.amount_served_text, r.amount_eaten, coalesce(r.is_treat, false), r.ingredients_text, r.notes
  from jsonb_populate_recordset(null::public.meal_logs, payload -> 'meal_logs') r;

  insert into public.health_events (id, household_id, pet_id, logged_by, occurred_at, type, notes)
  select r.id, hid, r.pet_id, r.logged_by, r.occurred_at, r.type, r.notes
  from jsonb_populate_recordset(null::public.health_events, payload -> 'health_events') r;

  insert into public.weight_logs (id, household_id, pet_id, logged_by, measured_at, weight, unit)
  select r.id, hid, r.pet_id, r.logged_by, r.measured_at, r.weight, r.unit
  from jsonb_populate_recordset(null::public.weight_logs, payload -> 'weight_logs') r;

  insert into public.medications (id, household_id, pet_id, name, strength_text, form, directions_text, doses_per_day,
                                  dose_times, quantity_per_dose, quantity_on_hand, start_date, end_date,
                                  label_photo_url, active)
  select r.id, hid, r.pet_id, r.name, r.strength_text, r.form, r.directions_text, r.doses_per_day,
         coalesce(r.dose_times, '{}'), r.quantity_per_dose, r.quantity_on_hand, r.start_date, r.end_date,
         r.label_photo_url, coalesce(r.active, true)
  from jsonb_populate_recordset(null::public.medications, payload -> 'medications') r;

  insert into public.medication_doses (id, household_id, medication_id, pet_id, scheduled_date, slot_index,
                                       scheduled_for, given_at, given_by, was_duplicate_confirmed)
  select r.id, hid, r.medication_id, r.pet_id, r.scheduled_date, r.slot_index,
         r.scheduled_for, r.given_at, r.given_by, coalesce(r.was_duplicate_confirmed, false)
  from jsonb_populate_recordset(null::public.medication_doses, payload -> 'medication_doses') r;

  insert into public.care_tasks (id, household_id, pet_id, title, kind, recurrence_days, last_done_at,
                                 next_due_at, active)
  select r.id, hid, r.pet_id, r.title, r.kind, r.recurrence_days, r.last_done_at,
         r.next_due_at, coalesce(r.active, true)
  from jsonb_populate_recordset(null::public.care_tasks, payload -> 'care_tasks') r;

  return hid;
end;
$$;

revoke all on function public.admin_find_user_ids(text[]) from public, anon, authenticated;
revoke all on function public.load_demo_household(jsonb) from public, anon, authenticated;
grant execute on function public.admin_find_user_ids(text[]) to service_role;
grant execute on function public.load_demo_household(jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.invites enable row level security;
alter table public.pets enable row level security;
alter table public.pet_allergies enable row level security;
alter table public.feeding_plans enable row level security;
alter table public.meal_logs enable row level security;
alter table public.health_events enable row level security;
alter table public.weight_logs enable row level security;
alter table public.medications enable row level security;
alter table public.medication_doses enable row level security;
alter table public.care_tasks enable row level security;
alter table public.alerts enable row level security;
alter table public.safety_reference enable row level security;
alter table public.safety_checks enable row level security;
alter table public.product_cache enable row level security;
alter table public.email_notifications enable row level security;

-- households: members read; owners update. Creation goes through create_household().
create policy households_select on public.households for select to authenticated
  using (private.is_household_member(id));
create policy households_update on public.households for update to authenticated
  using (private.is_household_owner(id)) with check (private.is_household_owner(id));

-- household_members: members read the roster; owners manage; a member may edit
-- their own row (display name, notifications) or leave. Joining is via accept_invite().
create policy members_select on public.household_members for select to authenticated
  using (private.is_household_member(household_id));
create policy members_update on public.household_members for update to authenticated
  using (private.is_household_owner(household_id) or user_id = (select auth.uid()))
  with check (private.is_household_owner(household_id) or user_id = (select auth.uid()));
create policy members_delete on public.household_members for delete to authenticated
  using (private.is_household_owner(household_id) or user_id = (select auth.uid()));

-- invites: owners only.
create policy invites_owner_all on public.invites for all to authenticated
  using (private.is_household_owner(household_id))
  with check (private.is_household_owner(household_id));

-- Household data tables: full access for members of that household only.
do $$
declare
  t text;
begin
  foreach t in array array[
    'pets', 'pet_allergies', 'feeding_plans', 'meal_logs', 'health_events', 'weight_logs',
    'medications', 'medication_doses', 'care_tasks', 'alerts', 'safety_checks'
  ] loop
    execute format(
      'create policy %1$s_member_all on public.%1$I for all to authenticated
         using (private.is_household_member(household_id))
         with check (private.is_household_member(household_id))', t);
  end loop;
end;
$$;

-- Global reference data: readable by signed-in users; only the service role writes.
create policy safety_reference_read on public.safety_reference for select to authenticated using (true);
create policy product_cache_read on public.product_cache for select to authenticated using (true);

-- Email log: a member can see their own rows; only the service role writes.
create policy email_notifications_own on public.email_notifications for select to authenticated
  using (exists (
    select 1 from public.household_members m
    where m.id = member_id and m.user_id = (select auth.uid())
  ));

-- Anonymous visitors get nothing.
revoke all on all tables in schema public from anon;

-- ---------------------------------------------------------------------------
-- Realtime: every table users edit
-- ---------------------------------------------------------------------------
alter publication supabase_realtime add table
  public.households, public.household_members, public.invites, public.pets, public.pet_allergies,
  public.feeding_plans, public.meal_logs, public.health_events, public.weight_logs, public.medications,
  public.medication_doses, public.care_tasks, public.alerts, public.safety_checks;

-- ---------------------------------------------------------------------------
-- Storage: pet photos, private, path = {household_id}/{file}
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pet-photos', 'pet-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do nothing;

create policy pet_photos_member_read on storage.objects for select to authenticated
  using (bucket_id = 'pet-photos'
         and private.is_household_member(private.try_uuid((storage.foldername(name))[1])));
create policy pet_photos_member_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'pet-photos'
              and private.is_household_member(private.try_uuid((storage.foldername(name))[1])));
create policy pet_photos_member_update on storage.objects for update to authenticated
  using (bucket_id = 'pet-photos'
         and private.is_household_member(private.try_uuid((storage.foldername(name))[1])));
create policy pet_photos_member_delete on storage.objects for delete to authenticated
  using (bucket_id = 'pet-photos'
         and private.is_household_member(private.try_uuid((storage.foldername(name))[1])));
