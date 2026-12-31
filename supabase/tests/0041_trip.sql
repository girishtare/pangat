-- Proof for migration 0041. It always ends in an error, so nothing is kept:
-- "0041 CHECKS PASSED" means every check held; any other message is a failure.
-- Before the migration is applied, run the two files as one query (migration
-- first), so the migration rolls back with it.
do $proof$
declare
  u uuid := gen_random_uuid();
  ev uuid; other uuid;
  amit uuid; kavita uuid; meena uuid; neha uuid; suresh uuid;
  fri uuid; sat uuid; sun uuid; mon uuid;
  n int;
  row record;
begin
  insert into auth.users (id, email) values (u, u || '@proof.invalid');
  set local role service_role;
  ev := public.create_event(u, 'proof-0041', 'Alibaug', null, '2027-02-05 23:59+05:30', '[
    {"name_en":"Fri 19 Feb","starts_at":"2027-02-19T12:00:00+05:30","venue":"Villa","veg_only":true,"sort_order":1,"plan":"Bonfire"},
    {"name_en":"Sat 20 Feb","starts_at":"2027-02-20T12:00:00+05:30","venue":"Villa","veg_only":true,"sort_order":2},
    {"name_en":"Sun 21 Feb","starts_at":"2027-02-21T12:00:00+05:30","venue":"Villa","veg_only":true,"sort_order":3}]', 'trip');
  other := public.create_event(u, 'proof-0041-b', 'Lunch', null, now(), '[{"name_en":"Lunch","starts_at":"2027-02-19T12:00:00+05:30"}]', 'get_together');
  select id into fri from public.functions where event_id = ev and plan = 'Bonfire' and veg_only;
  select id into sat from public.functions where event_id = ev and name_en like 'Sat%';
  select id into sun from public.functions where event_id = ev and name_en like 'Sun%';
  if fri is null then raise exception 'FAIL: the plan or food of a day'; end if;

  -- Amit every day, Kavita Sat and Sun, Neha Fri only, Meena can't, Suresh hasn't replied.
  insert into public.households (event_id, name_en, token, short_code) values (ev, 'Amit', 'proof-0041-1', 'PR0F41') returning id into amit;
  insert into public.households (event_id, name_en, token, short_code) values (ev, 'Kavita', 'proof-0041-2', 'PR0F42') returning id into kavita;
  insert into public.households (event_id, name_en, token, short_code) values (ev, 'Neha', 'proof-0041-3', 'PR0F43') returning id into neha;
  insert into public.households (event_id, name_en, token, short_code) values (ev, 'Meena', 'proof-0041-4', 'PR0F44') returning id into meena;
  insert into public.households (event_id, name_en, token, short_code) values (ev, 'Suresh', 'proof-0041-5', 'PR0F45') returning id into suresh;
  insert into public.invites select h, f from unnest(array[amit, kavita, neha, meena, suresh]) h, unnest(array[fri, sat, sun]) f;
  insert into public.responses (household_id, function_id, status, heads, veg, source)
  select h, f, case when yes then 'yes' else 'no' end::public.response_status, case when yes then 2 else 0 end, case when yes then 2 else 0 end, 'link'
  from (select h, f, h = amit or (h = kavita and f <> fri) or (h = neha and f = fri) as yes
        from unnest(array[amit, kavita, neha, meena]) h, unnest(array[fri, sat, sun]) f) x;

  begin
    perform public.change_trip_dates(other, '[{"name_en":"a","starts_at":"2027-02-19T12:00:00+05:30"},{"name_en":"b","starts_at":"2027-02-20T12:00:00+05:30"}]');
    raise exception 'FAIL: changed an event that is no trip';
  exception when others then if sqlerrm <> 'not_a_trip' then raise; end if; end;
  foreach n in array array[1, 15] loop
    begin
      perform public.change_trip_dates(ev, (select jsonb_agg(jsonb_build_object('name_en', d, 'starts_at', d)) from generate_series('2027-02-19 12:00+05:30'::timestamptz, '2027-02-19 12:00+05:30'::timestamptz + (n - 1) * interval '1 day', '1 day') d));
      raise exception 'FAIL: a trip of % days', n;
    exception when others then if sqlerrm <> 'bad_trip_days' then raise; end if; end;
  end loop;
  begin
    perform public.change_trip_dates(ev, '[{"name_en":"a","starts_at":"2027-02-19T12:00:00+05:30"},{"name_en":"b","starts_at":"2027-02-22T12:00:00+05:30"}]');
    raise exception 'FAIL: a gap between days';
  exception when others then if sqlerrm <> 'bad_trip_days' then raise; end if; end;

  -- Fri goes, Mon is new.
  perform public.change_trip_dates(ev, '[{"name_en":"Sat 20 Feb","starts_at":"2027-02-20T12:00:00+05:30"},
    {"name_en":"Sun 21 Feb","starts_at":"2027-02-21T12:00:00+05:30"},{"name_en":"Mon 22 Feb","starts_at":"2027-02-22T12:00:00+05:30"}]');
  select id into mon from public.functions where event_id = ev and name_en = 'Mon 22 Feb' and venue = 'Villa' and veg_only and sort_order = 3 and plan is null;
  if mon is null or (select array_agg(id order by sort_order) from public.functions where event_id = ev) <> array[sat, sun, mon] then raise exception 'FAIL: the days'; end if;
  if (select count(*) from public.invites where function_id = mon) <> 5 then raise exception 'FAIL: invited to the new day'; end if;
  for row in select * from (values ('Amit', amit, 2, 0), ('Kavita', kavita, 2, 0), ('Neha', neha, 0, 0), ('Meena', meena, 0, 3), ('Suresh', suresh, 0, 0)) v(who, id, yes, no) loop
    if (select count(*) filter (where status = 'yes') from public.responses where household_id = row.id) <> row.yes
       or (select count(*) filter (where status = 'no') from public.responses where household_id = row.id) <> row.no then
      raise exception 'FAIL: replies of %', row.who;
    end if;
  end loop;

  -- No day stays: everyone is asked again.
  perform public.change_trip_dates(ev, '[{"name_en":"a","starts_at":"2027-03-05T12:00:00+05:30"},{"name_en":"b","starts_at":"2027-03-06T12:00:00+05:30"}]');
  if exists (select 1 from public.responses r join public.households h on h.id = r.household_id where h.event_id = ev) then raise exception 'FAIL: replies left'; end if;
  if (select count(*) from public.invites i join public.functions f on f.id = i.function_id where f.event_id = ev) <> 10 then raise exception 'FAIL: invites after a move'; end if;

  reset role;
  if has_function_privilege('authenticated', 'public.change_trip_dates(uuid, jsonb)', 'execute') then raise exception 'FAIL: open to signed-in users'; end if;
  raise exception '0041 CHECKS PASSED';
end $proof$;
