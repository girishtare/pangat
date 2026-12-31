-- Trip: an event over several days (owner, 31 Dec; design approved the same day).
-- Additive. Each day of a trip is one row of functions, so invites, replies and
-- headcounts per day work as they do for any other function.

alter table public.events drop constraint events_kind_check;
alter table public.events add constraint events_kind_check check (kind in
  ('wedding', 'birthday', 'housewarming', 'naming', 'puja', 'get_together', 'office', 'other', 'trip'));

-- What happens that day, in one line, shown to guests as they choose their days.
alter table public.functions add column plan text check (char_length(plan) <= 80);

-- As 0037, plus a function's plan.
create or replace function public.create_event(
  p_user uuid, p_slug text, p_name_en text, p_name_mr text, p_cutoff timestamptz, p_functions jsonb,
  p_kind text default 'wedding', p_groups jsonb default '[]'::jsonb, p_switches jsonb default '{}'::jsonb,
  p_second_lang text default 'mr'
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  ev uuid;
begin
  insert into public.events
    (slug, name_en, name_mr, cutoff_at, created_by, kind, ask_children, ask_arrival, use_slips, use_numbers, use_expenses, second_lang)
  values (
    p_slug, p_name_en, p_name_mr, p_cutoff, p_user, p_kind,
    coalesce((p_switches->>'ask_children')::boolean, false),
    coalesce((p_switches->>'ask_arrival')::boolean, true),
    coalesce((p_switches->>'use_slips')::boolean, true),
    coalesce((p_switches->>'use_numbers')::boolean, true),
    coalesce((p_switches->>'use_expenses')::boolean, true),
    p_second_lang
  )
  returning id into ev;

  insert into public.functions (event_id, name_en, name_mr, starts_at, venue, map_url, catered, veg_only, sort_order, plan)
  select ev, f.name_en, f.name_mr, f.starts_at, f.venue, f.map_url, coalesce(f.catered, true),
         coalesce(f.catered, true) and coalesce(f.veg_only, false), coalesce(f.sort_order, 0), f.plan
  from jsonb_to_recordset(p_functions) as f(
    name_en text, name_mr text, starts_at timestamptz, venue text, map_url text, catered boolean, veg_only boolean, sort_order int, plan text
  );

  insert into public.event_groups (event_id, name_en, name_mr, sort_order)
  select ev, g.name_en, g.name_mr, coalesce(g.sort_order, 0)
  from jsonb_to_recordset(p_groups) as g(name_en text, name_mr text, sort_order int);

  insert into public.hosts (event_id, user_id, side, role) values (ev, p_user, null, 'owner');
  return ev;
end $$;

-- Changes the dates of a trip. p_days lists every day it will have: [{name_en,
-- name_mr, starts_at}], one per date in India. A date that stays keeps its plan and
-- its replies. A date that goes takes its replies along; a family with no other yes is
-- back to waiting. A new date is unanswered, except that "can't come" still means that.
create function public.change_trip_dates(p_event uuid, p_days jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  days date[];
  kept int;
  lost_yes uuid[];
  model public.functions;
begin
  perform 1 from public.events where id = p_event and kind = 'trip' for update;
  if not found then raise exception 'not_a_trip'; end if;

  select array_agg(distinct (d.starts_at at time zone 'Asia/Kolkata')::date) into days
    from jsonb_to_recordset(p_days) as d(starts_at timestamptz);
  if coalesce(cardinality(days), 0) not between 2 and 14 or cardinality(days) <> jsonb_array_length(p_days)
     or (select max(d) - min(d) from unnest(days) d) <> cardinality(days) - 1 then
    raise exception 'bad_trip_days';
  end if;

  select * into model from public.functions where event_id = p_event order by starts_at limit 1;
  select count(*) into kept from public.functions f
    where f.event_id = p_event and (f.starts_at at time zone 'Asia/Kolkata')::date = any (days);

  -- Families whose only "yes" is for a day that goes.
  select coalesce(array_agg(h.id), '{}') into lost_yes from public.households h
  where h.event_id = p_event
    and exists (select 1 from public.responses r where r.household_id = h.id and r.status = 'yes')
    and not exists (
      select 1 from public.responses r join public.functions f on f.id = r.function_id
      where r.household_id = h.id and r.status = 'yes'
        and (f.starts_at at time zone 'Asia/Kolkata')::date = any (days));

  delete from public.functions f
    where f.event_id = p_event and (f.starts_at at time zone 'Asia/Kolkata')::date <> all (days);
  delete from public.responses where household_id = any (lost_yes);

  with added as (
    insert into public.functions (event_id, name_en, name_mr, starts_at, venue, map_url, catered, veg_only)
    select p_event, d.name_en, d.name_mr, d.starts_at, model.venue, model.map_url, coalesce(model.catered, true), coalesce(model.veg_only, false)
    from jsonb_to_recordset(p_days) as d(name_en text, name_mr text, starts_at timestamptz)
    where not exists (
      select 1 from public.functions f
      where f.event_id = p_event and (f.starts_at at time zone 'Asia/Kolkata')::date = (d.starts_at at time zone 'Asia/Kolkata')::date)
    order by d.starts_at
    returning id
  ), invited as (
    insert into public.invites (household_id, function_id)
    select h.id, a.id from public.households h cross join added a where h.event_id = p_event
  )
  insert into public.responses (household_id, function_id, status, source)
  select h.id, a.id, 'no', (select r.source from public.responses r where r.household_id = h.id order by r.updated_at desc limit 1)
  from public.households h cross join added a
  where kept > 0 and h.event_id = p_event
    and exists (select 1 from public.responses r where r.household_id = h.id)
    and not exists (select 1 from public.responses r where r.household_id = h.id and r.status = 'yes')
    -- Saved as "no" for every day that stays, not only for some.
    and (select count(*) from public.responses r where r.household_id = h.id) = kept;

  update public.functions f set sort_order = n.n
  from (select id, row_number() over (order by starts_at) n from public.functions where event_id = p_event) n
  where f.id = n.id;
end $$;

revoke all on function public.change_trip_dates(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.change_trip_dates(uuid, jsonb) to service_role;
