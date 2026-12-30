-- Pangat: groundwork for event kinds (stage 1 of
-- docs/features/event-kinds/event-kinds-brief.md). Additive: no wedding row is
-- rewritten, and the calls the live site makes today work before and after.
--
--   events        seven more kinds, and five switches (defaults = a wedding today)
--   event_groups  labels for filtering families on events without sides (max 6)
--   households    optional group; side only on weddings
--   create_event  takes kind, groups and switches
--   import_households  takes a group

alter table public.events drop constraint events_kind_check;
alter table public.events add constraint events_kind_check check (kind in
  ('wedding', 'birthday', 'housewarming', 'naming', 'puja', 'get_together', 'office', 'other'));

alter table public.events
  add column ask_children boolean not null default false,
  add column ask_arrival  boolean not null default true,
  add column use_slips    boolean not null default true,
  add column use_numbers  boolean not null default true,
  add column use_expenses boolean not null default true;

-- The kind decides whether families have sides, so it is fixed once made.
create function public.events_keep_kind() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.kind is distinct from old.kind then
    raise exception 'the kind of an event cannot change' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger events_keep_kind
  before update of kind on public.events
  for each row execute function public.events_keep_kind();

create table public.event_groups (
  id         uuid primary key default gen_random_uuid(),
  event_id   uuid not null references public.events(id) on delete cascade,
  name_en    text not null check (char_length(name_en) between 1 and 60),
  name_mr    text check (name_mr is null or char_length(name_mr) <= 60),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  unique (event_id, id)
);

create function public.event_groups_limit() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- One writer at a time per event, so two adds can't both be the sixth.
  perform 1 from public.events where id = new.event_id for update;
  if (select count(*) from public.event_groups g where g.event_id = new.event_id and g.id <> new.id) >= 6 then
    raise exception 'at most 6 groups per event' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger event_groups_limit
  before insert or update of event_id on public.event_groups
  for each row execute function public.event_groups_limit();

alter table public.event_groups enable row level security;
create policy event_groups_read_host on public.event_groups
  for select to authenticated using (private.is_host(event_id));
revoke all on public.event_groups from anon;
revoke insert, update, delete, truncate on public.event_groups from authenticated;
grant select on public.event_groups to authenticated;
grant all on public.event_groups to service_role;

-- The pair (event, group) must exist, so a group of another event is refused.
-- No "on delete": a group with families can't be removed (deleting the whole
-- event removes both in one go).
alter table public.households
  add column group_id uuid,
  add constraint households_group_fkey foreign key (event_id, group_id)
    references public.event_groups(event_id, id);
create index households_group_idx on public.households(event_id, group_id);

alter table public.households alter column side drop not null;

create function public.households_side_by_kind() returns trigger
language plpgsql set search_path = '' as $$
declare
  k text;
begin
  select kind into k from public.events where id = new.event_id;
  if k = 'wedding' and new.side is null then
    raise exception 'a wedding family needs a side' using errcode = 'check_violation';
  end if;
  if k <> 'wedding' and new.side is not null then
    raise exception 'only weddings have sides' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger households_side_by_kind
  before insert or update of side, event_id on public.households
  for each row execute function public.households_side_by_kind();

revoke all on function public.events_keep_kind(), public.event_groups_limit(), public.households_side_by_kind()
  from public, anon, authenticated;

-- The new arguments have defaults, so today's six-argument call still works.
drop function public.create_event(uuid, text, text, text, timestamptz, jsonb);
create function public.create_event(
  p_user uuid, p_slug text, p_name_en text, p_name_mr text, p_cutoff timestamptz, p_functions jsonb,
  p_kind text default 'wedding', p_groups jsonb default '[]'::jsonb, p_switches jsonb default '{}'::jsonb
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  ev uuid;
begin
  insert into public.events
    (slug, name_en, name_mr, cutoff_at, created_by, kind, ask_children, ask_arrival, use_slips, use_numbers, use_expenses)
  values (
    p_slug, p_name_en, p_name_mr, p_cutoff, p_user, p_kind,
    coalesce((p_switches->>'ask_children')::boolean, false),
    coalesce((p_switches->>'ask_arrival')::boolean, true),
    coalesce((p_switches->>'use_slips')::boolean, true),
    coalesce((p_switches->>'use_numbers')::boolean, true),
    coalesce((p_switches->>'use_expenses')::boolean, true)
  )
  returning id into ev;

  insert into public.functions (event_id, name_en, name_mr, starts_at, venue, catered, sort_order)
  select ev, f.name_en, f.name_mr, f.starts_at, f.venue, coalesce(f.catered, true), coalesce(f.sort_order, 0)
  from jsonb_to_recordset(p_functions) as f(
    name_en text, name_mr text, starts_at timestamptz, venue text, catered boolean, sort_order int
  );

  insert into public.event_groups (event_id, name_en, name_mr, sort_order)
  select ev, g.name_en, g.name_mr, coalesce(g.sort_order, 0)
  from jsonb_to_recordset(p_groups) as g(name_en text, name_mr text, sort_order int);

  insert into public.hosts (event_id, user_id, side, role) values (ev, p_user, null, 'owner');
  return ev;
end $$;

revoke all on function public.create_event(uuid, text, text, text, timestamptz, jsonb, text, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.create_event(uuid, text, text, text, timestamptz, jsonb, text, jsonb, jsonb)
  to service_role;

-- As 0025, plus group_id (left out by today's import).
create or replace function public.import_households(p_event uuid, p_households jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  added integer;
begin
  if exists (
    select 1
    from jsonb_array_elements(p_households) h,
         jsonb_array_elements_text(h->'function_ids') f(id)
    where not exists (
      select 1 from public.functions fn where fn.id = f.id::uuid and fn.event_id = p_event
    )
  ) then
    raise exception 'function does not belong to event %', p_event;
  end if;

  with rows as (
    select *
    from jsonb_to_recordset(p_households) as r(
      side public.side, group_id uuid, name_en text, name_mr text, mobile text,
      token text, short_code text, soft_cap int, location text, notes text, slip_lang text,
      invite_by_card boolean, invite_by_wa boolean, function_ids uuid[]
    )
  ),
  ins as (
    insert into public.households (event_id, side, group_id, name_en, name_mr, mobile, token, short_code, soft_cap, location, notes, slip_lang, invite_by_card, invite_by_wa)
    select p_event, side, group_id, name_en, name_mr, mobile, token, short_code, soft_cap, location, notes,
           coalesce(slip_lang, 'both'), coalesce(invite_by_card, true), coalesce(invite_by_wa, false)
    from rows
    returning id, token
  )
  insert into public.invites (household_id, function_id)
  select ins.id, unnest(rows.function_ids)
  from ins join rows on rows.token = ins.token;

  select jsonb_array_length(p_households) into added;
  return added;
end $$;

revoke all on function public.import_households(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.import_households(uuid, jsonb) to service_role;
