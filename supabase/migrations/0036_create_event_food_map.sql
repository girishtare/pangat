-- create_event also takes veg only and a map link for each function (event kinds
-- stage 2). Same arguments, so older calls still work; the grants carry over.

create or replace function public.create_event(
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

