-- Deleting your own account (owner, 1 Jan 2027). Additive: one function.
--
-- p_to says who takes over each event the person owns: {"<event id>": "<user id>"}.
-- Events they chose to delete are deleted before this runs, so an owned event
-- missing from p_to means something changed since they were asked: nothing is done.
--
-- What others depend on stays: a family's reply and everything in the shared
-- costs. The login itself is removed afterwards, through Supabase Auth.
create function public.delete_account_data(p_user uuid, p_email text, p_to jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  addr text := lower(p_email);
  h record;
  next_user uuid;
  old_helper public.helpers;
  next_helper public.helpers;
  old_name text;
  old_person uuid;
  next_person uuid;
  held bigint;
begin
  for h in select event_id, role from public.hosts where user_id = p_user for update loop
    if h.role = 'owner' then
      select user_id into next_user from public.hosts
      where event_id = h.event_id and user_id = (p_to->>(h.event_id::text))::uuid and role = 'co_owner' for update;
      if next_user is null then raise exception 'changed_meanwhile'; end if;
    else
      select user_id into next_user from public.hosts where event_id = h.event_id and role = 'owner';
    end if;
    select * into old_helper from public.helpers where event_id = h.event_id and host_user_id = p_user;
    select * into next_helper from public.helpers where event_id = h.event_id and host_user_id = next_user;

    -- Their tasks, and the number guests were told to call, go to whoever is in charge.
    update public.tasks set helper_id = next_helper.id where helper_id = old_helper.id;
    update public.events set
      contact_phone_bride = case when contact_phone_bride = old_helper.phone then next_helper.phone else contact_phone_bride end,
      contact_phone_groom = case when contact_phone_groom = old_helper.phone then next_helper.phone else contact_phone_groom end
    where id = h.event_id and old_helper.phone in (contact_phone_bride, contact_phone_groom);

    if h.role = 'owner' then
      old_name := case when coalesce(old_helper.full_name, '@') like '%@%' then 'The previous host' else old_helper.full_name end;
      -- In the shared costs the old host becomes an ordinary person, so what
      -- they paid, hold and owe stays theirs. Everyone's balance is unchanged.
      update public.shared_people set is_host = false, name = old_name, upi = null where event_id = h.event_id and is_host returning id into old_person;
      if old_person is not null then
        insert into public.shared_people (event_id, is_host, name, sharing) values (h.event_id, true, case when coalesce(next_helper.full_name, '@') like '%@%' then 'Host' else next_helper.full_name end, false) returning id into next_person;
        -- Advances count as held by the host: the old one still has that money.
        select coalesce(sum(amount_paise), 0) into held from public.shared_advances where event_id = h.event_id;
        if held > 0 then
          insert into public.shared_settlements (event_id, from_person, to_person, amount_paise) values (h.event_id, next_person, old_person, held);
        end if;
        -- "I've sent the advance", not yet confirmed: it went to the old host too.
        update public.shared_claims c set kind = 'settle' where c.event_id = h.event_id and c.to_person = old_person and c.kind = 'advance'
          and not exists (select 1 from public.shared_claims o where o.event_id = c.event_id and o.from_person = c.from_person and o.to_person = c.to_person and o.kind = 'settle');
        update public.shared_expenses set added_by = old_person where event_id = h.event_id and added_by is null;
      end if;
      update public.shared_changes set by_name = left(old_name, 60) where event_id = h.event_id and by_name is null;
      update public.shared_settings set ask_upi = null where event_id = h.event_id;
      if old_person is not null then
        insert into public.shared_changes (event_id, what) values (h.event_id, 'took over as host from ' || left(old_name, 120)
          || case when held > 0 then '. ' || left(old_name, 120) || ' still holds ₹' || (held / 100) || ' of advances' else '' end);
      end if;
      old_person := null;
    end if;

    delete from public.hosts where event_id = h.event_id and user_id = p_user;
    if h.role = 'owner' then
      update public.hosts set role = 'owner', side = null where event_id = h.event_id and user_id = next_user;
    end if;
  end loop;

  -- Where they were invited: the changes they made are kept under the family's name.
  update public.shared_changes c set by_name = left(f.name_en, 60)
  from public.guest_members m join public.households f on f.id = m.household_id
  where m.user_id = p_user and c.event_id = m.event_id and c.by_name = m.name;
  -- The family's UPI ID goes, unless someone else from the family is in.
  update public.shared_people p set upi = null
  from public.guest_members m
  where m.user_id = p_user and m.status = 'in' and p.household_id = m.household_id
    and not exists (select 1 from public.guest_members o where o.household_id = m.household_id and o.user_id <> p_user and o.status = 'in');
  delete from public.guest_members where user_id = p_user;
  delete from public.group_requests where user_id = p_user;
  update public.households set emails = array_remove(emails, addr) where addr = any (emails);
  update public.contacts set emails = array_remove(emails, addr) where addr = any (emails);

  delete from public.contact_groups where owner_id = p_user;
  delete from public.contacts where owner_id = p_user;
end $$;
revoke all on function public.delete_account_data(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.delete_account_data(uuid, text, jsonb) to service_role;
