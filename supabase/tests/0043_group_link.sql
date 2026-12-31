-- Proof for migration 0043. It always ends in an error, so nothing is kept:
-- "0043 CHECKS PASSED" means every check held; any other message is a failure.
-- Before the migration is applied, run the two files as one query (migration
-- first), so the migration rolls back with it.
do $proof$
declare
  owner_a uuid := gen_random_uuid();
  u uuid[] := array[gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid()];
  ev uuid; ev_b uuid; f1 uuid; f2 uuid; amit uuid; rohit uuid; q uuid; c uuid; x text;
begin
  insert into auth.users (id, email) select a, a || '@proof.invalid' from unnest(u || owner_a) a;
  insert into public.events (slug, name_en, cutoff_at, kind) values ('proof-0043-a', 'Reunion', now(), 'get_together') returning id into ev;
  insert into public.events (slug, name_en, cutoff_at, kind) values ('proof-0043-b', 'Other', now(), 'get_together') returning id into ev_b;
  insert into public.hosts (event_id, user_id, role) values (ev, owner_a, 'owner');
  insert into public.functions (event_id, name_en, starts_at, catered) values (ev, 'Lunch', now(), true) returning id into f1;
  insert into public.functions (event_id, name_en, starts_at, catered) values (ev, 'Walk', now(), false) returning id into f2;
  set local role service_role;

  -- Emails come in with the guest list, and with contacts; old calls still work.
  perform public.import_households(ev, jsonb_build_array(
    jsonb_build_object('name_en', 'Amit', 'token', 'proof0043tokenaaaaaaaa', 'short_code', 'PRF43A', 'emails', '["amit@proof.invalid"]'::jsonb, 'function_ids', jsonb_build_array(f1, f2)),
    jsonb_build_object('name_en', 'Rohit', 'mobile', '+919800000043', 'token', 'proof0043tokenbbbbbbbb', 'short_code', 'PRF43B', 'function_ids', jsonb_build_array(f1, f2))));
  select id into amit from public.households where event_id = ev and name_en = 'Amit';
  select id into rohit from public.households where event_id = ev and name_en = 'Rohit';
  c := public.save_contact(p_owner => owner_a, p_id => null, p_name_en => 'Rohit D', p_name_mr => null, p_mobile => '+919800000043', p_location => null, p_guest_count => null, p_groups => '{}');
  perform public.save_contact(owner_a, null, 'Zoya', null, null, null, null, '{}', '{z@proof.invalid}');
  perform public.copy_contacts(owner_a, jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'name_en', 'Omkar', 'emails', '["o@proof.invalid"]'::jsonb)));
  if (select count(*) from public.contacts where owner_id = owner_a and cardinality(emails) = 1) <> 2 then raise exception 'FAIL: contacts'' emails'; end if;

  -- A saved email goes in, whatever its capitals; another doesn't.
  if not public.join_by_email(ev, u[1], null, 'Amit@Proof.invalid') then raise exception 'FAIL: saved email not in'; end if;
  if (select name from public.guest_members where user_id = u[1]) <> 'Amit' then raise exception 'FAIL: name'; end if;
  if public.join_by_email(ev, u[2], 'Rohit', 'r@proof.invalid') then raise exception 'FAIL: unknown email in'; end if;
  if public.join_by_email(ev_b, u[1], 'Amit', 'amit@proof.invalid') then raise exception 'FAIL: in for another event'; end if;

  -- The host says who it is: in, email saved with the family and the contact, the held reply counts.
  insert into public.group_requests (event_id, user_id, name, email, heads) values (ev, u[2], 'Rohit', 'r@proof.invalid', 4) returning id into q;
  if (select count(*) from public.claim_group_notices() where event_id = ev) <> 1 then raise exception 'FAIL: no notice'; end if;
  if exists (select 1 from public.claim_group_notices() where event_id = ev) then raise exception 'FAIL: two notices in an hour'; end if;
  if public.confirm_group_request(ev_b, q, rohit, null) is not null then raise exception 'FAIL: from another event'; end if;
  if public.confirm_group_request(ev, q, rohit, null) <> 'in' then raise exception 'FAIL: confirm'; end if;
  if public.confirm_group_request(ev, q, rohit, null) is not null then raise exception 'FAIL: confirmed twice'; end if;
  if (select emails from public.households where id = rohit) <> '{r@proof.invalid}' then raise exception 'FAIL: email not saved'; end if;
  if (select emails from public.contacts where id = c) <> '{r@proof.invalid}' then raise exception 'FAIL: contact''s email'; end if;
  select string_agg(status::text || heads || '/' || veg || '/' || nonveg, ' ' order by veg desc) into x from public.responses where household_id = rohit;
  if x is distinct from 'yes4/4/0 yes4/0/0' then raise exception 'FAIL: held reply %', x; end if;

  -- A reply already there stays; two people at most; a new guest.
  insert into public.group_requests (event_id, user_id, name, email, heads) values (ev, u[3], 'Rohit''s wife', 'w@proof.invalid', 0) returning id into q;
  if public.confirm_group_request(ev, q, rohit, null) <> 'in' then raise exception 'FAIL: second person'; end if;
  if (select min(heads) from public.responses where household_id = rohit) <> 4 then raise exception 'FAIL: reply changed'; end if;
  insert into public.group_requests (event_id, user_id, name, email, heads) values (ev, u[4], 'Imran', 'i@proof.invalid', 0) returning id into q;
  if public.confirm_group_request(ev, q, rohit, null) <> 'full' then raise exception 'FAIL: three in'; end if;
  if public.confirm_group_request(ev, q, null, jsonb_build_array(jsonb_build_object('name_en', 'Imran', 'token', 'proof0043tokencccccccc', 'short_code', 'PRF43C', 'function_ids', jsonb_build_array(f1)))) <> 'in' then raise exception 'FAIL: new guest'; end if;
  if (select status::text from public.responses r join public.households h on h.id = r.household_id where h.short_code = 'PRF43C') <> 'no' then raise exception 'FAIL: can''t come'; end if;

  -- Removed: the email goes too, so the link doesn't let them back in.
  update public.guest_members set status = 'out' where user_id = u[2];
  if (select emails from public.households where id = rohit) <> '{w@proof.invalid}' then raise exception 'FAIL: email stayed'; end if;
  if public.join_by_email(ev, u[2], 'Rohit', 'r@proof.invalid') then raise exception 'FAIL: walked back in'; end if;

  -- The same email on two families: the host decides.
  update public.households set emails = '{both@proof.invalid}' where id in (amit, rohit);
  if public.join_by_email(ev, u[5], 'Both', 'both@proof.invalid') then raise exception 'FAIL: guessed between two'; end if;

  -- Joining from a family's own link keeps the email too.
  update public.households set emails = '{}' where id = amit;
  update public.guest_members set status = 'out' where user_id = u[1];
  if public.join_guest(ev, amit, u[5], 'Neha', 'neha@proof.invalid') <> 'asking' then raise exception 'FAIL: personal link'; end if;
  if public.let_guest_in(ev, (select id from public.guest_members where user_id = u[5])) <> 'in' then raise exception 'FAIL: not let in'; end if;
  if (select emails from public.households where id = amit) <> '{neha@proof.invalid}' then raise exception 'FAIL: email from the personal link'; end if;

  reset role;
  if has_table_privilege('authenticated', 'public.group_requests', 'select') or has_function_privilege('authenticated', 'public.join_by_email(uuid,uuid,text,text)', 'execute')
     or has_function_privilege('anon', 'public.confirm_group_request(uuid,uuid,uuid,jsonb)', 'execute') then raise exception 'FAIL: open to browsers'; end if;
  raise exception '0043 CHECKS PASSED (rolled back)';
end $proof$;
