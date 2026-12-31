-- Friends' sign-in for get-togethers and trips (owner, 31 Dec): someone signs
-- in from their family's own link, sees who is coming and the costs, and adds
-- what they paid. Replying still needs no sign-in.
--
-- Additive only. Guests have no read or write access of their own: every page
-- they see is read by server code with the service-role key, which leaves out
-- phone numbers and emails.

-- What guests can see. Only read for the kinds that have a sign-in.
alter table public.events
  add column guest_sign_in boolean not null default true,
  add column guest_list boolean not null default true,
  add column guest_costs boolean not null default true,
  add column guest_add boolean not null default true;

-- Set when someone first joins from the family's link. After that, newcomers
-- wait for a yes, also when the first person has since been removed.
alter table public.households add column joined_at timestamptz;

create table public.guest_members (
  id            uuid primary key default gen_random_uuid(),
  event_id      uuid not null references public.events(id) on delete cascade,
  household_id  uuid not null references public.households(id) on delete cascade,
  -- Restrict: removing a co-owner deletes accounts nobody needs; one with an invitation is needed.
  user_id       uuid not null references auth.users(id) on delete restrict,
  name          text not null check (char_length(name) between 1 and 60),
  email         text not null check (char_length(email) <= 254),
  status        text not null check (status in ('in', 'asking', 'out')),
  created_at    timestamptz not null default now(),
  unique (event_id, user_id)
);
create index guest_members_household_idx on public.guest_members (household_id);
create index guest_members_user_idx on public.guest_members (user_id);
alter table public.guest_members enable row level security;
revoke all on public.guest_members from anon, authenticated;
grant all on public.guest_members to service_role;

-- Codes emailed from a family's link, so one link can't be used to send hundreds.
create table public.guest_code_sends (
  id            bigint generated always as identity primary key,
  household_id  uuid not null references public.households(id) on delete cascade,
  sent_at       timestamptz not null default now()
);
create index guest_code_sends_idx on public.guest_code_sends (household_id, sent_at);
alter table public.guest_code_sends enable row level security;
revoke all on public.guest_code_sends from anon, authenticated;
grant all on public.guest_code_sends to service_role;

-- The family that added an expense; null: the host.
alter table public.shared_expenses add column added_by uuid references public.shared_people(id) on delete set null;
create index shared_expenses_added_by_idx on public.shared_expenses (added_by) where added_by is not null;
alter table public.shared_people add column upi text check (char_length(upi) <= 100);
-- When the host last looked, so what friends have added since says New.
alter table public.shared_settings add column seen_at timestamptz;

-- Every change to the costs, for everyone sharing them to see.
create table public.shared_changes (
  id        uuid primary key default gen_random_uuid(),
  event_id  uuid not null references public.events(id) on delete cascade,
  -- Null: the host.
  by_name   text check (char_length(by_name) <= 60),
  what      text not null check (char_length(what) between 1 and 500),
  at        timestamptz not null default now()
);
create index shared_changes_event_idx on public.shared_changes (event_id, at desc);

-- "I've paid", until the person owed says it arrived. Not in shared_settlements:
-- everything there counts.
create table public.shared_claims (
  id            uuid primary key default gen_random_uuid(),
  event_id      uuid not null references public.events(id) on delete cascade,
  kind          text not null check (kind in ('settle', 'advance')),
  from_person   uuid not null,
  to_person     uuid not null check (to_person <> from_person),
  amount_paise  bigint not null check (amount_paise > 0 and amount_paise % 100 = 0 and amount_paise <= 100000000000),
  method        text not null check (method in ('upi', 'cash')),
  created_at    timestamptz not null default now(),
  unique (event_id, from_person, to_person, kind),
  foreign key (event_id, from_person) references public.shared_people (event_id, id) on delete cascade,
  foreign key (event_id, to_person) references public.shared_people (event_id, id) on delete cascade
);
create index shared_claims_to_idx on public.shared_claims (event_id, to_person);

do $$
declare
  t text;
begin
  foreach t in array array['shared_changes', 'shared_claims'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (private.is_owner(event_id))', t || '_read_owner', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- What is already entered starts the list.
insert into public.shared_changes (event_id, what, at)
select event_id, 'added ' || title || ', ₹' || (amount_paise / 100), created_at from public.shared_expenses;

-- Someone signed in from a family's link. Returns 'in', 'asking', 'other' (they
-- are already in for another family of this event) or 'full' (too many waiting).
create function public.join_guest(p_event uuid, p_household uuid, p_user uuid, p_name text, p_email text) returns text
language plpgsql security invoker set search_path = '' as $$
declare
  h public.households;
  m public.guest_members;
  s text;
begin
  -- One at a time for each family, so two people can't both be the first.
  select * into h from public.households where id = p_household and event_id = p_event for update;
  if not found then raise exception 'household % is not part of event %', p_household, p_event; end if;
  select * into m from public.guest_members where event_id = p_event and user_id = p_user for update;
  if m.status = 'in' then
    return case when m.household_id = p_household then 'in' else 'other' end;
  end if;
  if m.id is null and (select count(*) from public.guest_members where household_id = p_household and status = 'asking') >= 10 then
    return 'full';
  end if;
  -- Anyone who was turned down or removed once needs a yes, whichever link they use.
  s := case when h.joined_at is null and m.id is null then 'in' else 'asking' end;
  insert into public.guest_members (event_id, household_id, user_id, name, email, status)
  values (p_event, p_household, p_user, p_name, p_email, s)
  on conflict (event_id, user_id) do update set household_id = excluded.household_id, name = excluded.name, email = excluded.email, status = excluded.status, created_at = now();
  if s = 'in' then update public.households set joined_at = now() where id = p_household; end if;
  return s;
end $$;

-- Lets someone in. At most two people for each family. Returns 'in', 'full' or null (no longer asking).
create function public.let_guest_in(p_event uuid, p_member uuid) returns text
language plpgsql security invoker set search_path = '' as $$
declare
  hid uuid;
begin
  select household_id into hid from public.guest_members where id = p_member and event_id = p_event and status = 'asking';
  if hid is null then return null; end if;
  perform 1 from public.households where id = hid for update;
  if (select count(*) from public.guest_members where household_id = hid and status = 'in') >= 2 then return 'full'; end if;
  update public.guest_members set status = 'in' where id = p_member and status = 'asking' and household_id = hid;
  if not found then return null; end if;
  update public.households set joined_at = coalesce(joined_at, now()) where id = hid;
  return 'in';
end $$;

-- save_shared_expense, with who added it and a line in Changes, together.
-- p_what null: nothing to say. p_by null: the host.
create function public.save_logged_expense(p_event uuid, p_id uuid, p_version int, p_user uuid, p jsonb, p_shares jsonb, p_payments jsonb, p_added_by uuid, p_by text, p_what text)
returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  saved uuid := public.save_shared_expense(p_event, p_id, p_version, p_user, p, p_shares, p_payments);
begin
  if saved is null then return null; end if;
  if p_id is null and p_added_by is not null then
    if not exists (select 1 from public.shared_people where id = p_added_by and event_id = p_event) then
      raise exception 'person % is not part of event %', p_added_by, p_event;
    end if;
    update public.shared_expenses set added_by = p_added_by where id = saved;
  end if;
  if p_what is not null then insert into public.shared_changes (event_id, by_name, what) values (p_event, p_by, p_what); end if;
  return saved;
end $$;

-- Deletes an expense with a line in Changes. No row: it was changed or deleted
-- since p_version was read (null: whatever its version).
create function public.delete_logged_expense(p_event uuid, p_id uuid, p_version int, p_by text, p_what text) returns table (bill_path text)
language plpgsql security invoker set search_path = '' as $$
declare
  path text;
begin
  delete from public.shared_expenses e where e.id = p_id and e.event_id = p_event and (p_version is null or e.version = p_version) returning e.bill_path into path;
  if not found then return; end if;
  insert into public.shared_changes (event_id, by_name, what) values (p_event, p_by, p_what);
  return query select path;
end $$;

-- "Yes, it arrived": the claim becomes a real payment. p_to: only a claim to this person.
create function public.confirm_shared_claim(p_event uuid, p_claim uuid, p_to uuid, p_on date, p_by text, p_what text) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare
  c public.shared_claims;
begin
  delete from public.shared_claims where id = p_claim and event_id = p_event and (p_to is null or to_person = p_to) returning * into c;
  if not found then return false; end if;
  if c.kind = 'advance' then
    insert into public.shared_advances (event_id, person_id, amount_paise, paid_on, method) values (p_event, c.from_person, c.amount_paise, p_on, c.method);
  else
    insert into public.shared_settlements (event_id, from_person, to_person, amount_paise) values (p_event, c.from_person, c.to_person, c.amount_paise);
  end if;
  insert into public.shared_changes (event_id, by_name, what) values (p_event, p_by, p_what);
  return true;
end $$;

do $$
declare
  f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace
    and p.proname in ('join_guest', 'let_guest_in', 'save_logged_expense', 'delete_logged_expense', 'confirm_shared_claim') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
