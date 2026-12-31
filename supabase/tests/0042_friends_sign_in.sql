-- Proof for migration 0042. It always ends in an error, so nothing is kept:
-- "0042 CHECKS PASSED" means every check held; any other message is a failure.
-- Before the migration is applied, run the two files as one query (migration
-- first), so the migration rolls back with it.
do $proof$
declare
  owner_a uuid := gen_random_uuid();
  owner_b uuid := gen_random_uuid();
  u uuid[] := array[gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid()];
  ev uuid; ev_b uuid; hh uuid; hh2 uuid; host uuid;
  farah uuid := gen_random_uuid();
  neha uuid := gen_random_uuid();
  x uuid; c uuid; m uuid;
  row jsonb := '{"title":"Taxi","amount_paise":300000,"split":"none","category":"travel","gst_included":false}';
  n bigint;
begin
  insert into auth.users (id, email) select a, a || '@proof.invalid' from unnest(u || owner_a || owner_b) a;
  insert into public.events (slug, name_en, cutoff_at, kind) values ('proof-0042-a', 'Reunion', now(), 'get_together') returning id into ev;
  insert into public.events (slug, name_en, cutoff_at, kind) values ('proof-0042-b', 'Other', now(), 'get_together') returning id into ev_b;
  insert into public.hosts (event_id, user_id, role) values (ev, owner_a, 'owner'), (ev_b, owner_b, 'owner');
  insert into public.households (event_id, name_en, token, short_code) values (ev, 'Farah', 'proof0042tokenaaaaaaaa', 'PRF42A') returning id into hh;
  insert into public.households (event_id, name_en, token, short_code) values (ev, 'Neha', 'proof0042tokenbbbbbbbb', 'PRF42B') returning id into hh2;
  set local role service_role;

  -- The first person is in; the next waits; nobody moves family; two at most.
  if public.join_guest(ev, hh, u[1], 'Farah', 'f@proof.invalid') <> 'in' then raise exception 'FAIL: first'; end if;
  if public.join_guest(ev, hh, u[1], 'Farah', 'f@proof.invalid') <> 'in' then raise exception 'FAIL: again'; end if;
  if public.join_guest(ev, hh2, u[1], 'Farah', 'f@proof.invalid') <> 'other' then raise exception 'FAIL: moved family'; end if;
  if public.join_guest(ev, hh, u[2], 'Sameer', 's@proof.invalid') <> 'asking' then raise exception 'FAIL: second not waiting'; end if;
  if public.join_guest(ev, hh, u[3], 'Third', 't@proof.invalid') <> 'asking' then raise exception 'FAIL: third not waiting'; end if;
  begin
    perform public.join_guest(ev_b, hh, u[4], 'X', 'x@proof.invalid');
    raise exception 'FAIL: family of another event';
  exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; end;
  select id into m from public.guest_members where user_id = u[2];
  if public.let_guest_in(ev_b, m) is not null then raise exception 'FAIL: let in from another event'; end if;
  if public.let_guest_in(ev, m) <> 'in' or public.let_guest_in(ev, m) is not null then raise exception 'FAIL: let in'; end if;
  if public.let_guest_in(ev, (select id from public.guest_members where user_id = u[3])) <> 'full' then raise exception 'FAIL: three in'; end if;
  -- Everyone removed: still nobody walks in, by either link.
  update public.guest_members set status = 'out' where event_id = ev;
  if public.join_guest(ev, hh2, u[1], 'Farah', 'f@proof.invalid') <> 'asking' then raise exception 'FAIL: removed walked in'; end if;
  if public.join_guest(ev, hh, u[4], 'New', 'n@proof.invalid') <> 'asking' then raise exception 'FAIL: new one walked in'; end if;

  -- A friend's expense, its line in Changes, and versions.
  host := public.shared_host(ev, 'Amit');
  perform public.save_shared_people(ev, jsonb_build_array(
    jsonb_build_object('id', farah, 'name', 'Farah', 'size', 2, 'nonveg', 1, 'sharing', true),
    jsonb_build_object('id', neha, 'name', 'Neha', 'size', 1, 'nonveg', 0, 'sharing', true),
    jsonb_build_object('id', host, 'name', 'x', 'size', 3, 'nonveg', 2, 'sharing', true)), true, '[]');
  x := public.save_logged_expense(ev, null, null, u[1], row, '[]', '[]', farah, 'Farah', 'added Taxi');
  if (select added_by from public.shared_expenses where id = x) is distinct from farah then raise exception 'FAIL: added by'; end if;
  if public.save_logged_expense(ev, x, 9, u[1], row, '[]', '[]', farah, 'Farah', 'changed Taxi') is not null then raise exception 'FAIL: old version'; end if;
  if public.save_logged_expense(ev, x, 1, owner_a, row, '[]', '[]', null, null, 'changed Taxi') is null then raise exception 'FAIL: not saved'; end if;
  if (select added_by from public.shared_expenses where id = x) is distinct from farah then raise exception 'FAIL: added by lost'; end if;
  select count(*) into n from public.shared_changes where event_id = ev;
  if n <> 2 then raise exception 'FAIL: changes %', n; end if;
  if exists (select 1 from public.delete_logged_expense(ev, x, 1, 'Farah', 'removed Taxi')) then raise exception 'FAIL: old version deleted'; end if;
  if (select count(*) from public.delete_logged_expense(ev, x, 2, 'Farah', 'removed Taxi')) <> 1 then raise exception 'FAIL: not deleted'; end if;

  -- I've paid: counts only once the person owed says yes.
  insert into public.shared_claims (event_id, kind, from_person, to_person, amount_paise, method) values (ev, 'settle', neha, farah, 50000, 'upi') returning id into c;
  if public.confirm_shared_claim(ev, c, neha, current_date, 'Neha', 'x') then raise exception 'FAIL: payer confirmed'; end if;
  if exists (select 1 from public.shared_settlements where event_id = ev) then raise exception 'FAIL: counted early'; end if;
  if not public.confirm_shared_claim(ev, c, farah, current_date, 'Farah', 'got it') or public.confirm_shared_claim(ev, c, farah, current_date, 'Farah', 'got it') then raise exception 'FAIL: confirm'; end if;
  if (select count(*) from public.shared_settlements where event_id = ev and amount_paise = 50000) <> 1 then raise exception 'FAIL: settlement'; end if;
  insert into public.shared_claims (event_id, kind, from_person, to_person, amount_paise, method) values (ev, 'advance', neha, host, 70000, 'cash') returning id into c;
  if not public.confirm_shared_claim(ev, c, null, current_date, null, 'got it') then raise exception 'FAIL: host confirm'; end if;
  if (select count(*) from public.shared_advances where event_id = ev and person_id = neha) <> 1 then raise exception 'FAIL: advance'; end if;
  insert into public.shared_claims (event_id, kind, from_person, to_person, amount_paise, method) values (ev, 'settle', neha, farah, 50000, 'upi');

  -- The owner reads the changes; another owner and a friend read nothing; nobody signed in reads who has joined.
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', owner_a, 'role', 'authenticated')::text, true);
  if (select count(*) from public.shared_changes) < 4 or (select count(*) from public.shared_claims) <> 1 then raise exception 'FAIL: owner reads'; end if;
  begin perform 1 from public.guest_members; raise exception 'FAIL: members readable'; exception when insufficient_privilege then null; end;
  begin insert into public.shared_claims (event_id, kind, from_person, to_person, amount_paise, method) values (ev, 'settle', farah, neha, 100, 'upi'); raise exception 'FAIL: claim written'; exception when insufficient_privilege then null; end;
  begin perform public.join_guest(ev, hh, owner_b, 'x', 'x'); raise exception 'FAIL: join callable'; exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims', json_build_object('sub', u[1], 'role', 'authenticated')::text, true);
  if exists (select 1 from public.shared_changes) or exists (select 1 from public.shared_expenses) or exists (select 1 from public.events) or exists (select 1 from public.households) then raise exception 'FAIL: friend reads tables'; end if;
  set local role anon;
  begin perform 1 from public.shared_changes; raise exception 'FAIL: anon'; exception when insufficient_privilege then null; end;

  set local role service_role;
  delete from public.events where id = ev;
  if exists (select 1 from public.guest_members where event_id = ev) or exists (select 1 from public.shared_claims where event_id = ev) then raise exception 'FAIL: left behind'; end if;
  raise exception '0042 CHECKS PASSED (rolled back)';
end $proof$;
