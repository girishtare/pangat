-- The second language of an event, besides English (owner, 31 Dec): 'mr', or
-- null for English only. Events so far were all English and Marathi.

alter table public.events add column second_lang text default 'mr';
alter table public.events add constraint events_second_lang check (second_lang is null or second_lang = 'mr');

-- In an English-only event every household reads English, however it was added.
create or replace function public.households_english_only() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if exists (select 1 from public.events e where e.id = new.event_id and e.second_lang is null) then
    new.slip_lang := 'en';
  end if;
  return new;
end $$;

create trigger households_english_only before insert or update of slip_lang, event_id on public.households
  for each row execute function public.households_english_only();

revoke all on function public.households_english_only() from public, anon, authenticated;

-- As 0036, plus p_second_lang. The default keeps today's nine-argument call working.
drop function public.create_event(uuid, text, text, text, timestamptz, jsonb, text, jsonb, jsonb);
create function public.create_event(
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

  insert into public.functions (event_id, name_en, name_mr, starts_at, venue, map_url, catered, veg_only, sort_order)
  select ev, f.name_en, f.name_mr, f.starts_at, f.venue, f.map_url, coalesce(f.catered, true),
         coalesce(f.catered, true) and coalesce(f.veg_only, false), coalesce(f.sort_order, 0)
  from jsonb_to_recordset(p_functions) as f(
    name_en text, name_mr text, starts_at timestamptz, venue text, map_url text, catered boolean, veg_only boolean, sort_order int
  );

  insert into public.event_groups (event_id, name_en, name_mr, sort_order)
  select ev, g.name_en, g.name_mr, coalesce(g.sort_order, 0)
  from jsonb_to_recordset(p_groups) as g(name_en text, name_mr text, sort_order int);

  insert into public.hosts (event_id, user_id, side, role) values (ev, p_user, null, 'owner');
  return ev;
end $$;


revoke all on function public.create_event(uuid, text, text, text, timestamptz, jsonb, text, jsonb, jsonb, text)
  from public, anon, authenticated;
grant execute on function public.create_event(uuid, text, text, text, timestamptz, jsonb, text, jsonb, jsonb, text)
  to service_role;
