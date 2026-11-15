-- SafeSnout Phase 2: as-needed medications and atomic dose check-off.
--
-- 1. medications.doses_per_day becomes nullable. NULL means "as needed" (PRN):
--    no scheduled dose slots and no daily-limit warning. The existing check
--    (doses_per_day between 1 and 24) still applies whenever a value is set.
-- 2. public.give_medication_dose(): double-dose prevention that is safe when two
--    household members tap at the same moment. It runs as the caller (RLS applies),
--    locks the medication row, and either reports a conflict WITHOUT saving or saves
--    the dose and reduces quantity_on_hand in the same transaction.

alter table public.medications
  alter column doses_per_day drop not null,
  alter column doses_per_day drop default;

create or replace function public.give_medication_dose(
  p_medication_id uuid,
  p_scheduled_date date,
  p_slot_index integer,
  p_confirm_duplicate boolean default false
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  med public.medications%rowtype;
  tz text;
  member_id uuid;
  as_needed boolean;
  slot integer := p_slot_index;
  scheduled timestamptz;
  prior record;
  conflict_reason text;
  day_count integer;
  new_dose public.medication_doses%rowtype;
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  -- Row lock: concurrent dose writes for this medication wait here, so the
  -- checks below always see the other member's committed dose.
  select * into med from public.medications where id = p_medication_id for update;
  if not found then
    raise exception 'Medication not found' using errcode = 'P0002';
  end if;
  if not med.active then
    raise exception 'This medication is not active' using errcode = '22023';
  end if;

  select m.id into member_id
    from public.household_members m
   where m.household_id = med.household_id and m.user_id = uid;
  if member_id is null then
    raise exception 'You are not a member of this household' using errcode = '42501';
  end if;

  select h.timezone into tz from public.households h where h.id = med.household_id;
  as_needed := med.doses_per_day is null;

  select count(*) into day_count
    from public.medication_doses d
   where d.medication_id = med.id and d.scheduled_date = p_scheduled_date;

  if as_needed then
    -- No schedule, no daily limit: each dose gets the next index for that day.
    slot := day_count;
    scheduled := null;
  else
    if slot is null or slot < 0 or slot >= med.doses_per_day then
      raise exception 'Dose slot % is outside this medication''s schedule', slot using errcode = '22023';
    end if;
    if med.dose_times[slot + 1] is not null then
      scheduled := (p_scheduled_date + (med.dose_times[slot + 1])::time) at time zone tz;
    end if;

    -- Same slot already given?
    select d.given_at, coalesce(m.display_name, 'Someone') as given_by_name
      into prior
      from public.medication_doses d
      left join public.household_members m on m.id = d.given_by
     where d.medication_id = med.id and d.scheduled_date = p_scheduled_date and d.slot_index = slot
     order by d.given_at desc
     limit 1;
    if found then
      conflict_reason := 'slot_taken';
    elsif day_count >= med.doses_per_day then
      -- Every dose for the day is already given (in other slots).
      select d.given_at, coalesce(m.display_name, 'Someone') as given_by_name
        into prior
        from public.medication_doses d
        left join public.household_members m on m.id = d.given_by
       where d.medication_id = med.id and d.scheduled_date = p_scheduled_date
       order by d.given_at desc
       limit 1;
      conflict_reason := 'over_daily_limit';
    end if;

    if conflict_reason is not null and not coalesce(p_confirm_duplicate, false) then
      return jsonb_build_object(
        'status', 'conflict',
        'reason', conflict_reason,
        'given_at', prior.given_at,
        'given_by_name', prior.given_by_name
      );
    end if;
  end if;

  insert into public.medication_doses (
    household_id, medication_id, pet_id, scheduled_date, slot_index, scheduled_for,
    given_at, given_by, was_duplicate_confirmed
  ) values (
    med.household_id, med.id, med.pet_id, p_scheduled_date, slot, scheduled,
    now(), member_id, conflict_reason is not null
  )
  returning * into new_dose;

  if med.quantity_on_hand is not null and med.quantity_per_dose is not null then
    update public.medications
       set quantity_on_hand = greatest(0, quantity_on_hand - quantity_per_dose)
     where id = med.id
    returning * into med;
  end if;

  return jsonb_build_object(
    'status', 'saved',
    'dose_id', new_dose.id,
    'slot_index', new_dose.slot_index,
    'given_at', new_dose.given_at,
    'was_duplicate_confirmed', new_dose.was_duplicate_confirmed,
    'quantity_on_hand', med.quantity_on_hand
  );
end;
$$;

revoke all on function public.give_medication_dose(uuid, date, integer, boolean) from public, anon;
grant execute on function public.give_medication_dose(uuid, date, integer, boolean) to authenticated;
