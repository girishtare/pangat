-- Proof for migration 0035. It always ends in an error, so nothing is kept:
-- "0035 CHECKS PASSED" means every check held; any other message is a failure.
-- Before the migration is applied, run the two files as one query (migration
-- first), so the migration rolls back with it.
do $proof$
declare
  u_owner uuid := gen_random_uuid();
  u_both  uuid := gen_random_uuid();
  u_one   uuid := gen_random_uuid();
  u_none  uuid := gen_random_uuid();
  wed uuid; party uuid; other uuid;
  g1 uuid; g_other uuid;
  n int;

begin
  insert into auth.users (id, email)
  select u, u || '@proof.invalid' from unnest(array[u_owner, u_both, u_one, u_none]) u;

  set local role service_role;

  -- Today's six-argument call still makes a wedding with today's switches.
  wed := public.create_event(u_owner, 'proof-0035-wed', 'Proof wedding', null, now() + interval '30 days',
    '[{"name_en":"Wedding","starts_at":"2027-06-01T10:00:00Z"}]');
  if not exists (select 1 from public.events where id = wed and kind = 'wedding' and not ask_children
                 and ask_arrival and use_slips and use_numbers and use_expenses) then
    raise exception 'FAIL: wedding defaults';
  end if;

  party := public.create_event(u_owner, 'proof-0035-party', 'Proof party', null, now() + interval '30 days',
    '[{"name_en":"Party","starts_at":"2027-06-01T10:00:00Z"}]', 'birthday',
    '[{"name_en":"Family","sort_order":0},{"name_en":"Friends","sort_order":1}]',
    '{"ask_children":true,"ask_arrival":false,"use_slips":false}');
  other := public.create_event(u_owner, 'proof-0035-other', 'Proof other', null, now() + interval '30 days',
    '[{"name_en":"Event","starts_at":"2027-06-01T10:00:00Z"}]', 'other', '[{"name_en":"Elsewhere"}]');
  if not exists (select 1 from public.events where id = party and ask_children and not ask_arrival
                 and not use_slips and use_numbers) then
    raise exception 'FAIL: switches';
  end if;
  select id into g1 from public.event_groups where event_id = party and name_en = 'Family';
  select id into g_other from public.event_groups where event_id = other;

  -- Imports: a wedding row without group_id (today's shape), a party row with a group.
  perform public.import_households(wed, jsonb_build_array(
    jsonb_build_object('side','bride','name_en','B','token','proof35-b','short_code','PB0001','function_ids', '[]'::jsonb),
    jsonb_build_object('side','groom','name_en','G','token','proof35-g','short_code','PG0001','function_ids', '[]'::jsonb)));
  perform public.import_households(party, jsonb_build_array(
    jsonb_build_object('group_id', g1, 'name_en','P1','token','proof35-p1','short_code','PP0001','function_ids', '[]'::jsonb),
    jsonb_build_object('name_en','P2','token','proof35-p2','short_code','PP0002','function_ids', '[]'::jsonb)));

  -- Refused writes.
  begin
    insert into public.households (event_id, name_en, token, short_code) values (wed, 'x', 'proof35-x1', 'PX0001');
    raise exception 'FAIL: wedding family without a side';
  exception when check_violation then null; end;
  begin
    insert into public.households (event_id, side, name_en, token, short_code) values (party, 'bride', 'x', 'proof35-x2', 'PX0002');
    raise exception 'FAIL: side on a party';
  exception when check_violation then null; end;
  begin
    update public.households set group_id = g_other where token = 'proof35-p1';
    raise exception 'FAIL: group of another event';
  exception when foreign_key_violation then null; end;
  begin
    delete from public.event_groups where id = g1;
    raise exception 'FAIL: removed a group that has families';
  exception when foreign_key_violation then null; end;
  begin
    update public.events set kind = 'wedding' where id = party;
    raise exception 'FAIL: kind changed';
  exception when check_violation then null; end;
  insert into public.event_groups (event_id, name_en) select party, 'G' || i from generate_series(3, 6) i;
  begin
    insert into public.event_groups (event_id, name_en) values (party, 'G7');
    raise exception 'FAIL: seventh group';
  exception when check_violation then null; end;

  insert into public.hosts (event_id, user_id, side, role) values
    (party, u_both, null, 'co_owner'), (wed, u_both, null, 'co_owner'), (wed, u_one, 'groom', 'co_owner');

  -- A co-owner with no side sees every family whose side is empty.
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', u_both, 'role', 'authenticated')::text, true);
  select count(*) into n from public.households where event_id = party;
  if n <> 2 then raise exception 'FAIL: both-sides co-owner sees % of 2 party families', n; end if;
  select count(*) into n from public.households where event_id = wed;
  if n <> 2 then raise exception 'FAIL: both-sides co-owner sees % of 2 wedding families', n; end if;
  select count(*) into n from public.event_groups where event_id = party;
  if n <> 6 then raise exception 'FAIL: host sees % of 6 groups', n; end if;
  select count(*) into n from public.event_groups where event_id = other;
  if n <> 0 then raise exception 'FAIL: groups of an event they do not host'; end if;

  -- A one-side co-owner still sees only their side.
  perform set_config('request.jwt.claims', json_build_object('sub', u_one, 'role', 'authenticated')::text, true);
  select count(*) into n from public.households where event_id in (wed, party);
  if n <> 1 then raise exception 'FAIL: groom co-owner sees % families, not 1', n; end if;
  if exists (select 1 from public.households where event_id = wed and side <> 'groom') then
    raise exception 'FAIL: groom co-owner sees the bride side';
  end if;
  begin
    insert into public.event_groups (event_id, name_en) values (wed, 'x');
    raise exception 'FAIL: a signed-in host wrote a group';
  exception when insufficient_privilege then null; end;

  -- Signed in but not a host: nothing. Anonymous: refused.
  perform set_config('request.jwt.claims', json_build_object('sub', u_none, 'role', 'authenticated')::text, true);
  select count(*) into n from public.event_groups;
  if n <> 0 then raise exception 'FAIL: non-host sees groups'; end if;
  set local role anon;
  begin
    perform 1 from public.event_groups;
    raise exception 'FAIL: anon read groups';
  exception when insufficient_privilege then null; end;

  -- Deleting an event takes its groups and families together.
  set local role service_role;
  delete from public.events where id = party;
  if exists (select 1 from public.event_groups where event_id = party) then raise exception 'FAIL: groups left'; end if;

  raise exception '0035 CHECKS PASSED (rolled back)';
end $proof$;
