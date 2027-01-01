-- Who each invitation is for (owner, 1 Jan 2027; design approved the same day):
-- the whole family, or only the person invited. Get-togethers and trips only;
-- one choice for the whole event, made when it is created.
--
-- Additive. create_event and guest_member_changed are replaced with the same
-- arguments; without the new switch create_event works as before.

-- Null: made before this, or by an app that didn't ask. Counts as the family,
-- and guests are told nothing until the organiser chooses.
alter table public.events
  add column invite_for text check (invite_for in ('family', 'person')),
  add constraint events_invite_for_kind check (invite_for is null or kind in ('get_together', 'trip'));

-- How many they had said yes for when the organiser changed it; emptied once
-- they answer again. Their page tells them about the change while it is set.
alter table public.households add column said_before smallint check (said_before between 1 and 30);

-- The last word on "only the person invited": whatever sends it, never more than one.
create function public.one_person_only() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  who text;
begin
  -- Shares a lock with change_invite_for, so a reply can't slip in beside it.
  select e.invite_for into who from public.events e
    join public.households h on h.event_id = e.id where h.id = new.household_id for share of e;
  if who = 'person' then raise exception 'one_person_only'; end if;
  return new;
end $$;
create trigger responses_one_person before insert or update on public.responses
  for each row when (new.heads > 1) execute function public.one_person_only();

-- As 0041, plus who the invitation is for (in p_switches).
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
    (slug, name_en, name_mr, cutoff_at, created_by, kind, ask_children, ask_arrival, use_slips, use_numbers, use_expenses, second_lang, invite_for)
  values (
    p_slug, p_name_en, p_name_mr, p_cutoff, p_user, p_kind,
    coalesce((p_switches->>'ask_children')::boolean, false),
    coalesce((p_switches->>'ask_arrival')::boolean, true),
    coalesce((p_switches->>'use_slips')::boolean, true),
    coalesce((p_switches->>'use_numbers')::boolean, true),
    coalesce((p_switches->>'use_expenses')::boolean, true),
    p_second_lang,
    p_switches->>'invite_for'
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

-- Changes who the invitations are for. To only the person: a yes for more
-- becomes a yes for one, non-veg if anyone in it was (until they say). The other
-- way: replies stay as they are, and each yes is asked how many. The history
-- keeps what they had said.
create function public.change_invite_for(p_event uuid, p_for text, p_by uuid) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  was text;
begin
  select invite_for into was from public.events where id = p_event and kind in ('get_together', 'trip') for update;
  if not found then raise exception 'not_for_this_kind'; end if;
  if p_for is null then raise exception 'choose_one'; end if;
  if was is not distinct from p_for then return; end if;
  update public.events set invite_for = p_for where id = p_event;
  -- Never chosen: every reply was for the family already.
  if was is null and p_for = 'family' then return; end if;

  update public.households h set said_before = n.said
  from (
    select x.id, (
      select max(r.heads) from public.responses r
      where r.household_id = x.id and r.status = 'yes' and (p_for = 'family' or r.heads > 1)
    ) said
    from public.households x where x.event_id = p_event
  ) n
  where h.id = n.id and h.said_before is distinct from n.said;

  if p_for = 'person' then
    update public.responses r
    set heads = 1,
        nonveg = case when f.catered and not f.veg_only and eats.nonveg then 1 else 0 end,
        veg = case when f.catered and (f.veg_only or not eats.nonveg) then 1 else 0 end,
        updated_by = p_by, updated_at = now()
    from public.functions f, (
      select x.household_id, bool_or(x.nonveg > 0) nonveg from public.responses x
      join public.households h on h.id = x.household_id where h.event_id = p_event group by x.household_id
    ) eats
    where f.id = r.function_id and f.event_id = p_event and eats.household_id = r.household_id and r.status = 'yes' and r.heads > 1;
    update public.group_requests set heads = 1 where event_id = p_event and heads > 1;
  end if;
end $$;

-- As 0043, but a reply given while waiting never counts for more than the invitation.
create or replace function public.guest_member_changed() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  r public.group_requests;
  most int;
begin
  if new.status = 'in' and (tg_op = 'INSERT' or old.status <> 'in' or old.household_id <> new.household_id) then
    perform public.keep_guest_email(new.event_id, new.household_id, new.email);
    delete from public.group_requests where event_id = new.event_id and user_id = new.user_id returning * into r;
    if r.heads is not null and not exists (select 1 from public.responses where household_id = new.household_id) then
      select case when invite_for = 'person' then 1 else 30 end into most from public.events where id = new.event_id for share;
      r.heads := least(r.heads, most);
      insert into public.responses (household_id, function_id, status, heads, veg, nonveg, arrival_slot, source)
      select i.household_id, f.id, case when r.heads > 0 then 'yes' else 'no' end::public.response_status, r.heads,
             case when f.catered then r.heads else 0 end, 0, case when r.heads > 0 then 'on_time' end, 'link'
      from public.invites i join public.functions f on f.id = i.function_id
      where i.household_id = new.household_id;
    end if;
  elsif tg_op = 'UPDATE' and old.status = 'in' and new.status = 'out' then
    update public.households set emails = array_remove(emails, lower(old.email)) where id = old.household_id;
  end if;
  return null;
end $$;

revoke all on function public.one_person_only(), public.change_invite_for(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.one_person_only(), public.change_invite_for(uuid, text, uuid) to service_role;
