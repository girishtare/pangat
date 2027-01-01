-- Proof for migration 0045. It always ends in an error, so nothing is kept:
-- "0045 CHECKS PASSED" means every check held; any other message is a failure.
-- Before the migration is applied, run the two files as one query (migration first).
do $proof$
declare
  amit uuid := gen_random_uuid(); priya uuid := gen_random_uuid(); farah uuid := gen_random_uuid(); other uuid := gen_random_uuid();
  ev uuid; ev2 uuid; hh uuid; host uuid; fam uuid; x uuid; e2 uuid;
  n bigint;
begin
  insert into auth.users (id, email) select a, a || '@proof.invalid' from unnest(array[amit, priya, farah, other]) a;
  insert into public.events (slug, name_en, cutoff_at, kind, contact_phone_bride) values ('proof-0045-a', 'Reunion', now(), 'get_together', '+919800000001') returning id into ev;
  insert into public.events (slug, name_en, cutoff_at, kind) values ('proof-0045-b', 'Wedding', now(), 'wedding') returning id into ev2;
  insert into public.hosts (event_id, user_id, role, side, full_name) values (ev, amit, 'owner', null, 'Amit'), (ev, priya, 'co_owner', null, 'Priya'),
    (ev2, other, 'owner', null, 'Other'), (ev2, amit, 'co_owner', 'groom', 'Amit');
  update public.helpers set phone = '+919800000001' where event_id = ev and host_user_id = amit;
  update public.helpers set phone = '+919800000002' where event_id = ev and host_user_id = priya;
  insert into public.households (event_id, name_en, token, short_code, emails) values (ev, 'Shaikh family', 'proof0045tokenaaaaaaaa', 'PRF45A', array[farah || '@proof.invalid']) returning id into hh;
  insert into public.guest_members (event_id, household_id, user_id, name, email, status) values (ev, hh, farah, 'Farah', farah || '@proof.invalid', 'in');
  insert into public.contacts (owner_id, name_en, emails) values (amit, 'Farah', array[farah || '@proof.invalid']), (other, 'Farah', array[farah || '@proof.invalid']), (other, 'Amit', array[amit || '@proof.invalid']);
  insert into public.contact_groups (owner_id, name) values (amit, 'Friends');
  insert into public.tasks (event_id, helper_id, side, title, due_on) select ev, id, 'bride', 'Cake', now()::date from public.helpers where event_id = ev and host_user_id = amit;
  insert into public.tasks (event_id, helper_id, side, title, due_on) select ev2, id, 'groom', 'Bus', now()::date from public.helpers where event_id = ev2 and host_user_id = amit;
  insert into public.shared_people (event_id, is_host, name, upi) values (ev, true, 'Amit', 'amit@upi') returning id into host;
  insert into public.shared_people (event_id, household_id, name, upi) values (ev, hh, 'Shaikh family', 'farah@upi') returning id into fam;
  insert into public.shared_settings (event_id, splitting, ask_upi) values (ev, true, 'amit@upi');
  insert into public.shared_expenses (event_id, title, amount_paise, split) values (ev, 'Hall', 100000, 'equal') returning id into x;
  insert into public.shared_shares (event_id, expense_id, person_id, weight, share_paise) values (ev, x, host, 1, 50000), (ev, x, fam, 1, 50000);
  insert into public.shared_payments (event_id, expense_id, person_id, amount_paise, paid_on, method) values (ev, x, host, 100000, now()::date, 'upi');
  insert into public.shared_advances (event_id, person_id, amount_paise, paid_on, method) values (ev, fam, 20000, now()::date, 'upi');
  insert into public.shared_claims (event_id, kind, from_person, to_person, amount_paise, method) values (ev, 'advance', fam, host, 1000, 'upi');
  insert into public.shared_changes (event_id, by_name, what) values (ev, null, 'added Hall'), (ev, 'Farah', 'paid');
  set local role service_role;

  -- An owned event nobody was named for, or given to a stranger or themselves: nothing happens.
  foreach e2 in array array[null, other, amit] loop
    begin
      perform public.delete_account_data(amit, amit || '@proof.invalid', case when e2 is null then '{}'::jsonb else jsonb_build_object(ev, e2) end);
      raise exception 'FAIL: event given away wrongly';
    exception when raise_exception then if sqlerrm <> 'changed_meanwhile' then raise; end if; end;
  end loop;
  if (select count(*) from public.contacts where owner_id = amit) <> 1 then raise exception 'FAIL: something went'; end if;

  -- A friend goes: the family, its reply and money stay; the email, name and UPI ID go everywhere.
  perform public.delete_account_data(farah, upper(farah || '@proof.invalid'), '{}');
  select count(*) into n from public.guest_members where user_id = farah; if n <> 0 then raise exception 'FAIL: member'; end if;
  select count(*) into n from public.households where id = hh and emails = '{}'; if n <> 1 then raise exception 'FAIL: family email'; end if;
  select count(*) into n from public.contacts where emails = array[amit || '@proof.invalid'] or emails = '{}'; if n < 3 then raise exception 'FAIL: contact emails'; end if;
  if exists (select 1 from public.contacts where farah || '@proof.invalid' = any (emails)) then raise exception 'FAIL: contact email kept'; end if;
  if (select upi from public.shared_people where id = fam) is not null then raise exception 'FAIL: UPI kept'; end if;
  if not exists (select 1 from public.shared_changes where event_id = ev and by_name = 'Shaikh family') then raise exception 'FAIL: name in changes'; end if;
  if (select count(*) from public.shared_shares where event_id = ev) <> 2 then raise exception 'FAIL: money changed'; end if;

  -- The owner goes: Priya has the event, Amit's money stays Amit's.
  perform public.delete_account_data(amit, amit || '@proof.invalid', jsonb_build_object(ev, priya));
  if (select string_agg(user_id || role || coalesce(side::text, '-'), ',') from public.hosts where event_id = ev) <> priya || 'owner-' then raise exception 'FAIL: owner'; end if;
  if exists (select 1 from public.hosts where user_id = amit) or exists (select 1 from public.helpers where host_user_id = amit) then raise exception 'FAIL: still a host'; end if;
  if (select count(*) from public.tasks t join public.helpers h on h.id = t.helper_id where (t.event_id, h.host_user_id) in ((ev, priya), (ev2, other))) <> 2 then raise exception 'FAIL: tasks'; end if;
  if (select contact_phone_bride from public.events where id = ev) <> '+919800000002' then raise exception 'FAIL: phone'; end if;
  if not exists (select 1 from public.shared_people where id = host and not is_host and name = 'Amit' and upi is null) then raise exception 'FAIL: old host'; end if;
  select id into x from public.shared_people where event_id = ev and is_host and name = 'Priya' and not sharing;
  if x is null then raise exception 'FAIL: new host'; end if;
  if not exists (select 1 from public.shared_settlements where event_id = ev and from_person = x and to_person = host and amount_paise = 20000) then raise exception 'FAIL: advances held'; end if;
  if not exists (select 1 from public.shared_claims where event_id = ev and to_person = host and kind = 'settle') then raise exception 'FAIL: claim'; end if;
  if exists (select 1 from public.shared_settings where event_id = ev and ask_upi is not null) then raise exception 'FAIL: asked UPI'; end if;
  if not exists (select 1 from public.shared_changes where event_id = ev and by_name = 'Amit' and what = 'added Hall') then raise exception 'FAIL: old changes'; end if;
  if exists (select 1 from public.contacts where owner_id = amit) or exists (select 1 from public.contact_groups where owner_id = amit) then raise exception 'FAIL: contacts'; end if;
  if exists (select 1 from public.contacts where amit || '@proof.invalid' = any (emails)) then raise exception 'FAIL: own email kept'; end if;
  reset role;

  -- Nothing holds on to the login any more.
  delete from auth.users where id in (amit, farah);
  if has_function_privilege('authenticated', 'public.delete_account_data(uuid, text, jsonb)', 'execute') or has_function_privilege('anon', 'public.delete_account_data(uuid, text, jsonb)', 'execute') then
    raise exception 'FAIL: open to everyone';
  end if;
  raise exception '0045 CHECKS PASSED';
end $proof$;
