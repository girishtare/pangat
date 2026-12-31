-- Split equally by default, with any share or headcount changed on one expense
-- (owner, 31 Dec; docs/features/shared-expenses). Additive: nothing already
-- saved changes, and the code before this one keeps working.

-- The host typed this share; the others shared the rest.
alter table public.shared_shares add column is_set boolean not null default false;

-- The host chose this family's size. Otherwise it follows the family's reply.
alter table public.shared_people add column size_own boolean not null default false;
update public.shared_people p set size_own = true
from (
  select household_id, least(30, greatest(1, max(heads))) as heads
  from public.responses where status = 'yes' group by household_id
) r
where r.household_id = p.household_id and r.heads <> p.family_size;

-- As in 0040, with is_set.
create or replace function public.set_shared_shares(p_event uuid, p_expense uuid, p_shares jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  x public.shared_expenses;
  total bigint;
begin
  select * into strict x from public.shared_expenses where id = p_expense and event_id = p_event;
  delete from public.shared_shares where expense_id = p_expense;
  insert into public.shared_shares (event_id, expense_id, person_id, sort_order, weight, share_paise, is_set)
  select p_event, p_expense, (s.v->>'person')::uuid, s.n, (s.v->>'weight')::int, (s.v->>'share')::bigint, coalesce((s.v->>'set')::boolean, false)
  from jsonb_array_elements(p_shares) with ordinality as s(v, n);
  select coalesce(sum(share_paise), 0) into total from public.shared_shares where expense_id = p_expense;
  if total <> (case when x.split = 'none' then 0 else x.amount_paise end) then
    raise exception 'shares_do_not_add_up' using detail = format('shares %s, amount %s', total, x.amount_paise);
  end if;
end $$;

-- As in 0040, with size_own.
create or replace function public.save_shared_people(p_event uuid, p_people jsonb, p_start boolean, p_share jsonb)
returns void
language plpgsql security invoker set search_path = '' as $$
declare
  s record;
begin
  delete from public.shared_people
  where event_id = p_event and not is_host and id not in (select (x->>'id')::uuid from jsonb_array_elements(p_people) x);
  insert into public.shared_people as old (id, event_id, household_id, contact_id, name, mobile, family_size, size_own, nonveg, sharing)
  select (x->>'id')::uuid, p_event, (x->>'householdId')::uuid, (x->>'contactId')::uuid, x->>'name', x->>'mobile',
         (x->>'size')::int, coalesce((x->>'sizeOwn')::boolean, false), (x->>'nonveg')::int, (x->>'sharing')::boolean
  from jsonb_array_elements(p_people) x
  on conflict (id) do update set
    family_size = excluded.family_size,
    size_own = excluded.size_own,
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
