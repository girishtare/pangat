-- Contacts and groups (owner, 31 Dec): one list per host, kept across events and
-- private to them. A contact can be in several groups, or in none. Adding a
-- contact to an event copies it into households, so nothing here points at an
-- event and nothing in an event points here.
--
-- Additive only. As elsewhere, hosts only READ through row-level security; every
-- write goes through server code with the service-role key.

-- "restrict": removing a co-owner also deletes their unused account
-- (deleteAccountIfUnused), which must not take their contacts with it.
create table public.contacts (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references auth.users(id) on delete restrict,
  name_en     text not null check (char_length(name_en) between 1 and 120),
  -- In the host's second language (Marathi or Hindi).
  name_mr     text check (name_mr is null or char_length(name_mr) between 1 and 120),
  mobile      text check (mobile is null or mobile ~ '^\+[1-9][0-9]{7,14}$'),
  location    text check (location is null or char_length(location) between 1 and 80),
  -- Fills in Guest Count when they are invited.
  guest_count int check (guest_count is null or guest_count between 1 and 30),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (owner_id, id)
);
create unique index contacts_owner_mobile_key on public.contacts (owner_id, mobile) where mobile is not null;

create table public.contact_groups (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references auth.users(id) on delete restrict,
  name       text not null check (char_length(name) between 1 and 60),
  created_at timestamptz not null default now(),
  unique (owner_id, id)
);
create unique index contact_groups_owner_name_key on public.contact_groups (owner_id, lower(name));

-- owner_id is in both keys, so a contact can't be put in another host's group.
create table public.contact_group_members (
  owner_id   uuid not null,
  contact_id uuid not null,
  group_id   uuid not null,
  primary key (contact_id, group_id),
  foreign key (owner_id, contact_id) references public.contacts (owner_id, id) on delete cascade,
  foreign key (owner_id, group_id) references public.contact_groups (owner_id, id) on delete cascade
);
create index contact_group_members_group_idx on public.contact_group_members (owner_id, group_id);

alter table public.contacts enable row level security;
alter table public.contact_groups enable row level security;
alter table public.contact_group_members enable row level security;
create policy contacts_read_own on public.contacts
  for select to authenticated using (owner_id = (select auth.uid()));
create policy contact_groups_read_own on public.contact_groups
  for select to authenticated using (owner_id = (select auth.uid()));
create policy contact_group_members_read_own on public.contact_group_members
  for select to authenticated using (owner_id = (select auth.uid()));
revoke all on public.contacts, public.contact_groups, public.contact_group_members from anon, authenticated;
grant select on public.contacts, public.contact_groups, public.contact_group_members to authenticated;
grant all on public.contacts, public.contact_groups, public.contact_group_members to service_role;

-- Saves a contact (p_id null: a new one) and the groups it is in, together.
-- Groups that have since been deleted are left out. Null: no such contact.
create function public.save_contact(
  p_owner uuid, p_id uuid, p_name_en text, p_name_mr text, p_mobile text, p_location text, p_guest_count int, p_groups uuid[]
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  c uuid;
begin
  if p_id is null then
    insert into public.contacts (owner_id, name_en, name_mr, mobile, location, guest_count)
    values (p_owner, p_name_en, p_name_mr, p_mobile, p_location, p_guest_count)
    returning id into c;
  else
    update public.contacts
    set name_en = p_name_en, name_mr = p_name_mr, mobile = p_mobile, location = p_location,
        guest_count = p_guest_count, updated_at = now()
    where id = p_id and owner_id = p_owner
    returning id into c;
    if c is null then return null; end if;
    delete from public.contact_group_members where contact_id = c;
  end if;
  insert into public.contact_group_members (owner_id, contact_id, group_id)
  select p_owner, c, g.id from public.contact_groups g where g.owner_id = p_owner and g.id = any (p_groups);
  return c;
end $$;

-- Saves a group (p_id null: a new one) and who is in it, together. Null: no such group.
create function public.save_contact_group(p_owner uuid, p_id uuid, p_name text, p_contacts uuid[])
returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  g uuid;
begin
  if p_id is null then
    insert into public.contact_groups (owner_id, name) values (p_owner, p_name) returning id into g;
  else
    update public.contact_groups set name = p_name where id = p_id and owner_id = p_owner returning id into g;
    if g is null then return null; end if;
    delete from public.contact_group_members where group_id = g;
  end if;
  insert into public.contact_group_members (owner_id, contact_id, group_id)
  select p_owner, c.id, g from public.contacts c where c.owner_id = p_owner and c.id = any (p_contacts);
  return g;
end $$;

-- Adds many contacts at once (Copy from an event). "group" is a group's name:
-- the host's own group of that name is used, else made. A mobile saved in the
-- meantime is skipped. Returns how many were added.
create function public.copy_contacts(p_owner uuid, p_contacts jsonb) returns integer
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
      id uuid, name_en text, name_mr text, mobile text, location text, guest_count int, "group" text
    )
  ),
  ins as (
    insert into public.contacts (id, owner_id, name_en, name_mr, mobile, location, guest_count)
    select id, p_owner, name_en, name_mr, mobile, location, guest_count from rows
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

revoke all on function
  public.save_contact(uuid, uuid, text, text, text, text, int, uuid[]),
  public.save_contact_group(uuid, uuid, text, uuid[]),
  public.copy_contacts(uuid, jsonb)
  from public, anon, authenticated;
grant execute on function
  public.save_contact(uuid, uuid, text, text, text, text, int, uuid[]),
  public.save_contact_group(uuid, uuid, text, uuid[]),
  public.copy_contacts(uuid, jsonb)
  to service_role;
