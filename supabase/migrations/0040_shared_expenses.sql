-- Expenses on every event that isn't a wedding (owner, 31 Dec): costs, sharing
-- them between families, advances and settling up. The event's owner only.
--
-- Additive only: seven new tables, their read policies and six functions. A
-- wedding's expenses (0029, 0034) and save_expense are not touched.
--
-- Money is whole paise in bigint and always whole rupees. Hosts only READ
-- through row-level security (the owner only); every write goes through server
-- code with the service-role key after a permission check.
--
-- People are referred to by (event_id, id), so nothing can point at a person of
-- another event. Those keys have no "on delete" action: someone with money
-- against them can't be deleted, but deleting the event still removes it all.

create table public.shared_settings (
  event_id    uuid primary key references public.events(id) on delete cascade,
  -- "Split the cost". Off hides the shares and keeps them.
  splitting   boolean not null default false,
  last_split  text not null default 'size' check (last_split in ('size', 'equal', 'veg')),
  -- Settle up now (true) or back to advances (false); null: opens the day after the event.
  settling    boolean,
  -- The advance asked for; ask_mode null = none.
  ask_mode    text check (ask_mode in ('person', 'family', 'own')),
  ask_paise   bigint check (ask_paise > 0 and ask_paise % 100 = 0 and ask_paise <= 100000000000),
  ask_by      date,
  ask_why     text check (char_length(ask_why) <= 80),
  ask_upi     text check (char_length(ask_upi) <= 100),
  constraint shared_settings_ask_shape check ((ask_mode in ('person', 'family')) is not true or ask_paise is not null)
);

create table public.shared_people (
  id            uuid primary key default gen_random_uuid(),
  event_id      uuid not null references public.events(id) on delete cascade,
  is_host       boolean not null default false,
  -- Deleting a family or a contact keeps the person and their money.
  household_id  uuid references public.households(id) on delete set null,
  contact_id    uuid references public.contacts(id) on delete set null,
  name          text not null check (char_length(name) between 1 and 120),
  mobile        text check (mobile ~ '^\+[1-9][0-9]{7,14}$'),
  family_size   int not null default 1 check (family_size between 1 and 30),
  nonveg        int not null default 0 check (nonveg between 0 and 30),
  sharing       boolean not null default true,
  -- Dropped out after money was involved, and what the host kept of theirs.
  dropped_out   boolean not null default false,
  kept_paise    bigint not null default 0 check (kept_paise >= 0 and kept_paise % 100 = 0),
  asked         boolean not null default false,
  ask_paise     bigint check (ask_paise > 0 and ask_paise % 100 = 0 and ask_paise <= 100000000000),
  ask_sent_at   timestamptz,
  created_at    timestamptz not null default now(),
  unique (event_id, id),
  constraint shared_people_out check (not (dropped_out and sharing) and (dropped_out or kept_paise = 0))
);
create unique index shared_people_host_key on public.shared_people (event_id) where is_host;
create unique index shared_people_household_key on public.shared_people (household_id) where household_id is not null;
create index shared_people_contact_idx on public.shared_people (contact_id) where contact_id is not null;

create table public.shared_expenses (
  id              uuid primary key default gen_random_uuid(),
  event_id        uuid not null references public.events(id) on delete cascade,
  -- Goes up with every save, so a save from an old copy of the page is refused.
  version         int not null default 1,
  title           text not null check (char_length(title) between 1 and 120),
  vendor          text check (char_length(vendor) <= 120),
  function_id     uuid references public.functions(id) on delete set null,
  category        text not null default 'other' check (category in ('food', 'venue', 'travel', 'decor', 'other')),
  -- What is to be paid: after the discount, with GST.
  amount_paise    bigint not null check (amount_paise > 0 and amount_paise % 100 = 0 and amount_paise <= 100000000000),
  split           text not null check (split in ('none', 'size', 'equal', 'veg', 'exact')),
  due_date        date,
  notes           text check (char_length(notes) <= 500),
  bill_path       text,
  -- As on public.expenses (0034).
  price_paise     bigint check (price_paise > 0 and price_paise % 100 = 0 and price_paise <= 100000000000),
  discount_kind   text check (discount_kind in ('amount', 'pct')),
  discount_value  bigint check (discount_value > 0),
  gst_bp          int check (gst_bp between 1 and 10000),
  gst_included    boolean not null default false,
  created_by      uuid references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (event_id, id),
  constraint shared_expenses_pricing_shape check (
    (discount_kind is null) = (discount_value is null)
    and (discount_kind is distinct from 'pct' or discount_value <= 10000)
    and (price_paise is null) = (discount_kind is null and gst_bp is null)
    and (gst_bp is not null or not gst_included))
);
create index shared_expenses_function_idx on public.shared_expenses (function_id) where function_id is not null;

-- Who is in an expense, how they were counted then, and their share.
create table public.shared_shares (
  -- The key to events as well: deleting an event must remove these before their people are checked.
  event_id     uuid not null references public.events(id) on delete cascade,
  expense_id   uuid not null,
  person_id    uuid not null,
  sort_order   int not null default 0,
  weight       int not null check (weight between 0 and 30),
  share_paise  bigint not null check (share_paise >= 0 and share_paise % 100 = 0),
  primary key (expense_id, person_id),
  foreign key (event_id, expense_id) references public.shared_expenses (event_id, id) on delete cascade,
  foreign key (event_id, person_id) references public.shared_people (event_id, id)
);
create index shared_shares_event_idx on public.shared_shares (event_id, expense_id);
create index shared_shares_person_idx on public.shared_shares (event_id, person_id);

create table public.shared_payments (
  id            uuid primary key default gen_random_uuid(),
  event_id      uuid not null references public.events(id) on delete cascade,
  expense_id    uuid not null,
  person_id     uuid not null,
  sort_order    int not null default 0,
  amount_paise  bigint not null check (amount_paise > 0 and amount_paise % 100 = 0),
  paid_on       date not null,
  method        text not null check (method in ('upi', 'cash', 'bank', 'cheque', 'card')),
  foreign key (event_id, expense_id) references public.shared_expenses (event_id, id) on delete cascade,
  foreign key (event_id, person_id) references public.shared_people (event_id, id)
);
create index shared_payments_expense_idx on public.shared_payments (event_id, expense_id);
create index shared_payments_person_idx on public.shared_payments (event_id, person_id);

-- Money given to the host before the bills are paid.
create table public.shared_advances (
  id            uuid primary key default gen_random_uuid(),
  event_id      uuid not null references public.events(id) on delete cascade,
  person_id     uuid not null,
  amount_paise  bigint not null check (amount_paise > 0 and amount_paise % 100 = 0 and amount_paise <= 100000000000),
  paid_on       date not null,
  method        text not null check (method in ('upi', 'cash', 'bank', 'cheque')),
  created_at    timestamptz not null default now(),
  foreign key (event_id, person_id) references public.shared_people (event_id, id)
);
create index shared_advances_person_idx on public.shared_advances (event_id, person_id);

-- Money one person gives another to square up.
create table public.shared_settlements (
  id            uuid primary key default gen_random_uuid(),
  event_id      uuid not null references public.events(id) on delete cascade,
  from_person   uuid not null,
  to_person     uuid not null check (to_person <> from_person),
  amount_paise  bigint not null check (amount_paise > 0 and amount_paise % 100 = 0),
  created_at    timestamptz not null default now(),
  foreign key (event_id, from_person) references public.shared_people (event_id, id),
  foreign key (event_id, to_person) references public.shared_people (event_id, id)
);
create index shared_settlements_from_idx on public.shared_settlements (event_id, from_person);
create index shared_settlements_to_idx on public.shared_settlements (event_id, to_person);

do $$
declare
  t text;
begin
  foreach t in array array['shared_settings', 'shared_people', 'shared_expenses', 'shared_shares', 'shared_payments', 'shared_advances', 'shared_settlements'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (private.is_owner(event_id))', t || '_read_owner', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- The host as a person, made the first time they save anything here.
create function public.shared_host(p_event uuid, p_name text) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  h uuid;
begin
  insert into public.shared_settings (event_id) values (p_event) on conflict do nothing;
  -- One change at a time for each event.
  perform 1 from public.shared_settings where event_id = p_event for update;
  select id into h from public.shared_people where event_id = p_event and is_host;
  if h is null then
    insert into public.shared_people (event_id, is_host, name) values (p_event, true, p_name) returning id into h;
  end if;
  return h;
end $$;

-- Puts an expense's shares in place and checks that they add up.
create function public.set_shared_shares(p_event uuid, p_expense uuid, p_shares jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  x public.shared_expenses;
  total bigint;
begin
  select * into strict x from public.shared_expenses where id = p_expense and event_id = p_event;
  delete from public.shared_shares where expense_id = p_expense;
  insert into public.shared_shares (event_id, expense_id, person_id, sort_order, weight, share_paise)
  select p_event, p_expense, (s.v->>'person')::uuid, s.n, (s.v->>'weight')::int, (s.v->>'share')::bigint
  from jsonb_array_elements(p_shares) with ordinality as s(v, n);
  select coalesce(sum(share_paise), 0) into total from public.shared_shares where expense_id = p_expense;
  if total <> (case when x.split = 'none' then 0 else x.amount_paise end) then
    raise exception 'shares_do_not_add_up' using detail = format('shares %s, amount %s', total, x.amount_paise);
  end if;
end $$;

-- Saves an expense with its shares and payments, together. Null: it was
-- changed or deleted since p_version was read.
create function public.save_shared_expense(p_event uuid, p_id uuid, p_version int, p_user uuid, p jsonb, p_shares jsonb, p_payments jsonb)
returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  saved uuid;
  fn uuid := (p->>'function_id')::uuid;
begin
  if fn is not null and not exists (select 1 from public.functions f where f.id = fn and f.event_id = p_event) then
    raise exception 'function % is not part of event %', fn, p_event;
  end if;
  if p_id is null then
    insert into public.shared_expenses (event_id, title, amount_paise, split, created_by)
    values (p_event, p->>'title', (p->>'amount_paise')::bigint, p->>'split', p_user)
    returning id into saved;
  else
    update public.shared_expenses set version = version + 1, updated_at = now()
    where id = p_id and event_id = p_event and version = p_version
    returning id into saved;
    if saved is null then return null; end if;
  end if;
  update public.shared_expenses set
    title = p->>'title',
    vendor = p->>'vendor',
    function_id = fn,
    category = p->>'category',
    amount_paise = (p->>'amount_paise')::bigint,
    split = p->>'split',
    due_date = (p->>'due_date')::date,
    notes = p->>'notes',
    price_paise = (p->>'price_paise')::bigint,
    discount_kind = p->>'discount_kind',
    discount_value = (p->>'discount_value')::bigint,
    gst_bp = (p->>'gst_bp')::int,
    gst_included = (p->>'gst_included')::boolean
  where id = saved;
  perform public.set_shared_shares(p_event, saved, p_shares);

  delete from public.shared_payments where expense_id = saved;
  insert into public.shared_payments (event_id, expense_id, person_id, sort_order, amount_paise, paid_on, method)
  select p_event, saved, (x.v->>'by')::uuid, x.n, (x.v->>'amount')::bigint, (x.v->>'paidOn')::date, x.v->>'method'
  from jsonb_array_elements(p_payments) with ordinality as x(v, n);
  if (select coalesce(sum(amount_paise), 0) from public.shared_payments where expense_id = saved) > (p->>'amount_paise')::bigint then
    raise exception 'payments_exceed_amount';
  end if;

  -- The next new expense starts with this split.
  if p->>'split' in ('size', 'equal', 'veg') then
    update public.shared_settings set last_split = p->>'split' where event_id = p_event;
  end if;
  return saved;
end $$;

-- Saves who is sharing, and with p_start turns splitting on. p_people is the
-- whole list: someone left out is removed, unless they have money here (the
-- foreign keys refuse that). p_share: expenses not split until now, with shares.
create function public.save_shared_people(p_event uuid, p_people jsonb, p_start boolean, p_share jsonb)
returns void
language plpgsql security invoker set search_path = '' as $$
declare
  s record;
begin
  delete from public.shared_people
  where event_id = p_event and not is_host and id not in (select (x->>'id')::uuid from jsonb_array_elements(p_people) x);
  insert into public.shared_people as old (id, event_id, household_id, contact_id, name, mobile, family_size, nonveg, sharing)
  select (x->>'id')::uuid, p_event, (x->>'householdId')::uuid, (x->>'contactId')::uuid, x->>'name', x->>'mobile',
         (x->>'size')::int, (x->>'nonveg')::int, (x->>'sharing')::boolean
  from jsonb_array_elements(p_people) x
  on conflict (id) do update set
    family_size = excluded.family_size,
    nonveg = excluded.nonveg,
    sharing = excluded.sharing,
    -- Ticked again after dropping out: they are back in.
    dropped_out = old.dropped_out and not excluded.sharing,
    kept_paise = case when excluded.sharing then 0 else old.kept_paise end
  where old.event_id = p_event;

  if p_start then
    update public.shared_settings set splitting = true where event_id = p_event;
  end if;
  for s in select (x->>'id')::uuid as id, (x->>'version')::int as version, x->'shares' as shares from jsonb_array_elements(p_share) x loop
    update public.shared_expenses set split = 'size', version = version + 1, updated_at = now()
    where id = s.id and event_id = p_event and version = s.version and split = 'none';
    if not found then raise exception 'changed_meanwhile'; end if;
    perform public.set_shared_shares(p_event, s.id, s.shares);
  end loop;
end $$;

-- Someone can't come any more: out of the expenses in p_changes, with what is
-- kept of their money.
create function public.drop_shared_person(p_event uuid, p_person uuid, p_kept bigint, p_changes jsonb)
returns void
language plpgsql security invoker set search_path = '' as $$
declare
  s record;
begin
  update public.shared_people set sharing = false, dropped_out = true, kept_paise = p_kept
  where id = p_person and event_id = p_event and not is_host and not dropped_out;
  if not found then raise exception 'changed_meanwhile'; end if;
  for s in select (x->>'id')::uuid as id, (x->>'version')::int as version, x->'shares' as shares from jsonb_array_elements(p_changes) x loop
    update public.shared_expenses set version = version + 1, updated_at = now()
    where id = s.id and event_id = p_event and version = s.version;
    if not found then raise exception 'changed_meanwhile'; end if;
    perform public.set_shared_shares(p_event, s.id, s.shares);
  end loop;
end $$;

-- Saves the advance asked for and from whom, together. Nothing is sent.
create function public.save_shared_ask(p_event uuid, p jsonb, p_people jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  update public.shared_settings set
    ask_mode = p->>'mode', ask_paise = (p->>'rate')::bigint, ask_by = (p->>'by')::date, ask_why = p->>'why', ask_upi = p->>'upi',
    settling = (p->>'settling')::boolean
  where event_id = p_event;
  update public.shared_people t set asked = x.v is not null, ask_paise = (x.v->>'amount')::bigint
  from public.shared_people s
  left join jsonb_array_elements(p_people) x(v) on (x.v->>'id')::uuid = s.id
  where t.id = s.id and s.event_id = p_event;
end $$;

do $$
declare
  f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace
    and p.proname in ('shared_host', 'set_shared_shares', 'save_shared_expense', 'save_shared_people', 'drop_shared_person', 'save_shared_ask') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
