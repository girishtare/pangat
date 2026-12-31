-- One link for a group, and guests' emails (owner, 31 Dec), for get-togethers
-- and trips. Everyone signs in from the link: an email the host has saved goes
-- straight in; anyone else waits until the host says who they are.
--
-- Additive, except that save_contact, copy_contacts and import_households are
-- replaced to take emails; calls without them work as before.

-- At most two for each family: two people can sign in. Lower case.
alter table public.households add column emails text[] not null default '{}' check (cardinality(emails) <= 2);
alter table public.contacts add column emails text[] not null default '{}' check (cardinality(emails) <= 2);

-- The code in the link, as for a family's short link (0032).
alter table public.events
  add column group_code text not null default substr(translate(encode(extensions.gen_random_bytes(15), 'base64'), '+/=', ''), 1, 10)
    check (group_code ~ '^[A-Za-z0-9]{10}$'),
  add column group_open boolean not null default true,
  -- When the owner was last emailed about people waiting.
  add column group_notice_at timestamptz;
create unique index events_group_code_key on public.events (group_code);

-- Signed in from the group link with an email no family has.
create table public.group_requests (
  id          uuid primary key default gen_random_uuid(),
  event_id    uuid not null references public.events(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 60),
  email       text not null check (char_length(email) <= 254),
  status      text not null default 'waiting' check (status in ('waiting', 'no')),
  -- Their reply until the host lets them in: null none yet, 0 can't come.
  heads       smallint check (heads between 0 and 30),
  created_at  timestamptz not null default now(),
  unique (event_id, user_id)
);
create index group_requests_user_idx on public.group_requests (user_id);
alter table public.group_requests enable row level security;
revoke all on public.group_requests from anon, authenticated;
grant all on public.group_requests to service_role;

-- Codes emailed from a group link are counted for the event.
alter table public.guest_code_sends
  alter column household_id drop not null,
  add column event_id uuid references public.events(id) on delete cascade,
  add constraint guest_code_sends_from check (num_nonnulls(household_id, event_id) = 1);
create index guest_code_sends_event_idx on public.guest_code_sends (event_id, sent_at) where event_id is not null;

-- Saves someone's email with their family and with the owner's contact for it
-- (same mobile, else the only contact of that name with no other mobile).
create function public.keep_guest_email(p_event uuid, p_household uuid, p_email text) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  addr text := lower(p_email);
  h public.households;
  owner uuid;
  c uuid;
begin
  -- One family per event, as for signing in.
  update public.households set emails = array_remove(emails, addr) where event_id = p_event and id <> p_household and addr = any (emails);
  update public.households set emails = emails || addr where id = p_household and event_id = p_event and cardinality(emails) < 2 and not addr = any (emails);
  select * into h from public.households where id = p_household;
  select user_id into owner from public.hosts where event_id = p_event and role = 'owner' limit 1;
  select id into c from public.contacts where owner_id = owner and mobile = h.mobile;
  if c is null then
    select min(id::text)::uuid into c from public.contacts
    where owner_id = owner and lower(name_en) = lower(h.name_en) and (mobile is null or h.mobile is null)
    having count(*) = 1;
  end if;
  update public.contacts set emails = emails || addr, updated_at = now() where id = c and cardinality(emails) < 2 and not addr = any (emails);
end $$;

-- Whichever way someone gets in or is taken out: their email is kept or
-- removed, a reply they gave while waiting counts (unless the family has one),
-- and they stop waiting.
create function public.guest_member_changed() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  r public.group_requests;
begin
  if new.status = 'in' and (tg_op = 'INSERT' or old.status <> 'in' or old.household_id <> new.household_id) then
    perform public.keep_guest_email(new.event_id, new.household_id, new.email);
    delete from public.group_requests where event_id = new.event_id and user_id = new.user_id returning * into r;
    if r.heads is not null and not exists (select 1 from public.responses where household_id = new.household_id) then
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
create trigger guest_members_changed after insert or update on public.guest_members
  for each row execute function public.guest_member_changed();

-- Puts someone in for a family: at most two people. False: two are in already.
create function public.put_guest_in(p_event uuid, p_household uuid, p_user uuid, p_name text, p_email text) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.households where id = p_household and event_id = p_event for update;
  if not found then raise exception 'household % is not part of event %', p_household, p_event; end if;
  if (select count(*) from public.guest_members where household_id = p_household and status = 'in' and user_id <> p_user) >= 2 then return false; end if;
  insert into public.guest_members (event_id, household_id, user_id, name, email, status)
  values (p_event, p_household, p_user, p_name, p_email, 'in')
  on conflict (event_id, user_id) do update set household_id = excluded.household_id, name = excluded.name, email = excluded.email, status = 'in', created_at = now();
  update public.households set joined_at = coalesce(joined_at, now()) where id = p_household;
  return true;
end $$;

-- Someone signed in from the group link. In when they are already, or when just
-- one family has their email and room for them. Without a name: the family's.
create function public.join_by_email(p_event uuid, p_user uuid, p_name text, p_email text) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare
  hid uuid;
  hname text;
begin
  if exists (select 1 from public.guest_members where event_id = p_event and user_id = p_user and status = 'in') then return true; end if;
  select min(id::text)::uuid, min(name_en) into hid, hname from public.households
  where event_id = p_event and lower(p_email) = any (emails) having count(*) = 1;
  if hid is null then return false; end if;
  return public.put_guest_in(p_event, hid, p_user, coalesce(p_name, left(hname, 60)), p_email);
end $$;

-- The host says who someone is: a family on the list, or (p_new, one row for
-- import_households) a new one. Returns 'in', 'full' or null (no longer waiting).
create function public.confirm_group_request(p_event uuid, p_request uuid, p_household uuid, p_new jsonb) returns text
language plpgsql security invoker set search_path = '' as $$
declare
  r public.group_requests;
  hid uuid := p_household;
begin
  select * into r from public.group_requests where id = p_request and event_id = p_event and status = 'waiting' for update;
  if not found then return null; end if;
  if hid is null then
    perform public.import_households(p_event, p_new);
    select id into strict hid from public.households where event_id = p_event and token = p_new->0->>'token';
  end if;
  return case when public.put_guest_in(p_event, hid, r.user_id, r.name, r.email) then 'in' else 'full' end;
end $$;

-- The events whose owner is to be emailed now: someone new is waiting, and the
-- last email went over an hour ago. Marked as sent, so nobody else sends it too.
create function public.claim_group_notices() returns table (event_id uuid)
language sql security invoker set search_path = '' as $$
  update public.events e set group_notice_at = now()
  where (e.group_notice_at is null or e.group_notice_at < now() - interval '1 hour')
    and exists (
      select 1 from public.group_requests r
      where r.event_id = e.id and r.status = 'waiting' and (e.group_notice_at is null or r.created_at > e.group_notice_at)
    )
  returning e.id;
$$;

-- As in 0039, with emails. Null: leave them as they are.
drop function public.save_contact(uuid, uuid, text, text, text, text, int, uuid[]);
create function public.save_contact(
  p_owner uuid, p_id uuid, p_name_en text, p_name_mr text, p_mobile text, p_location text, p_guest_count int, p_groups uuid[], p_emails text[] default null
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  c uuid;
begin
  if p_id is null then
    insert into public.contacts (owner_id, name_en, name_mr, mobile, location, guest_count, emails)
    values (p_owner, p_name_en, p_name_mr, p_mobile, p_location, p_guest_count, coalesce(p_emails, '{}'))
    returning id into c;
  else
    update public.contacts
    set name_en = p_name_en, name_mr = p_name_mr, mobile = p_mobile, location = p_location,
        guest_count = p_guest_count, emails = coalesce(p_emails, emails), updated_at = now()
    where id = p_id and owner_id = p_owner
    returning id into c;
    if c is null then return null; end if;
    delete from public.contact_group_members where contact_id = c;
  end if;
  insert into public.contact_group_members (owner_id, contact_id, group_id)
  select p_owner, c, g.id from public.contact_groups g where g.owner_id = p_owner and g.id = any (p_groups);
  return c;
end $$;

-- As in 0039, with emails.
create or replace function public.copy_contacts(p_owner uuid, p_contacts jsonb) returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  added integer;
begin
  insert into public.contact_groups (owner_id, name)
  select distinct on (lower(r."group")) p_owner, r."group"
  from jsonb_to_recordset(p_contacts) as r("group" text)
  where r."group" is not null
  order by lower(r."group")
  on conflict (owner_id, lower(name)) do nothing;

  with rows as (
    select * from jsonb_to_recordset(p_contacts) as r(
      id uuid, name_en text, name_mr text, mobile text, location text, guest_count int, emails text[], "group" text
    )
  ),
  ins as (
    insert into public.contacts (id, owner_id, name_en, name_mr, mobile, location, guest_count, emails)
    select id, p_owner, name_en, name_mr, mobile, location, guest_count, coalesce(emails, '{}') from rows
    on conflict (owner_id, mobile) where mobile is not null do nothing
    returning id
  ),
  members as (
    insert into public.contact_group_members (owner_id, contact_id, group_id)
    select p_owner, ins.id, g.id
    from ins join rows on rows.id = ins.id
    join public.contact_groups g on g.owner_id = p_owner and lower(g.name) = lower(rows."group")
  )
  select count(*) into added from ins;
  return added;
end $$;

-- As in 0035, with emails.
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
      invite_by_card boolean, invite_by_wa boolean, function_ids uuid[], emails text[]
    )
  ),
  ins as (
    insert into public.households (event_id, side, group_id, name_en, name_mr, mobile, token, short_code, soft_cap, location, notes, slip_lang, invite_by_card, invite_by_wa, emails)
    select p_event, side, group_id, name_en, name_mr, mobile, token, short_code, soft_cap, location, notes,
           coalesce(slip_lang, 'both'), coalesce(invite_by_card, true), coalesce(invite_by_wa, false), coalesce(emails, '{}')
    from rows
    returning id, token
  )
  insert into public.invites (household_id, function_id)
  select ins.id, unnest(rows.function_ids)
  from ins join rows on rows.token = ins.token;

  select jsonb_array_length(p_households) into added;
  return added;
end $$;

do $$
declare
  f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace
    and p.proname in ('keep_guest_email', 'guest_member_changed', 'put_guest_in', 'join_by_email', 'confirm_group_request', 'claim_group_notices',
                      'save_contact', 'copy_contacts', 'import_households') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

-- Whoever signed in from a family's link before this.
select public.keep_guest_email(event_id, household_id, email) from public.guest_members where status = 'in' order by created_at;

-- Every ten minutes the site is asked to send the emails held back by the
-- one-an-hour rule. Asking changes nothing when none is due.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') and exists (select 1 from pg_extension where extname = 'pg_net') then
    perform cron.schedule('pangat-group-notices', '*/10 * * * *',
      $job$ select net.http_get('https://pangat-tau.vercel.app/api/notices', timeout_milliseconds := 30000); $job$);
  end if;
end $$;
