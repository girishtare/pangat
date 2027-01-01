-- Proof for migration 0046. It always ends in an error, so nothing is kept:
-- "0046 CHECKS PASSED" means every check held; any other message is a failure.
-- Before the migration is applied, run the two files as one query (migration
-- first), so the migration rolls back with it.
do $proof$
declare
  u uuid := gen_random_uuid();
  g uuid := gen_random_uuid();
  ev uuid; old_ev uuid; wed uuid; asked uuid;
  farah uuid; kavita uuid; neha uuid; rohit uuid; vikram uuid; tanvi uuid;
  dinner uuid; drinks uuid; lunch uuid;
  n int;
  row record;
begin
  insert into auth.users (id, email) values (u, u || '@proof.invalid'), (g, g || '@proof.invalid');
  set local role service_role;
  ev := public.create_event(u, 'proof-0046', 'Reunion', null, now() + interval '9 days', '[
    {"name_en":"Dinner","starts_at":"2027-02-19T19:00:00+05:30","sort_order":1},
    {"name_en":"Drinks","starts_at":"2027-02-19T18:00:00+05:30","catered":false,"sort_order":2},
    {"name_en":"Lunch","starts_at":"2027-02-20T12:00:00+05:30","veg_only":true,"sort_order":3}]', 'get_together', '[]', '{"invite_for":"family"}');
  old_ev := public.create_event(u, 'proof-0046-b', 'Old', null, now(), '[{"name_en":"Lunch","starts_at":"2027-02-19T12:00:00+05:30"}]', 'trip');
  wed := public.create_event(u, 'proof-0046-c', 'Wedding', null, now(), '[{"name_en":"Wedding","starts_at":"2027-02-19T12:00:00+05:30"}]');
  if (select invite_for from public.events where id = ev) <> 'family' or exists (select 1 from public.events where id in (old_ev, wed) and invite_for is not null) then raise exception 'FAIL: what create_event saves'; end if;
  begin
    perform public.create_event(u, 'proof-0046-d', 'x', null, now(), '[]', 'wedding', '[]', '{"invite_for":"person"}');
    raise exception 'FAIL: a wedding for one person';
  exception when check_violation then null; end;
  begin
    perform public.change_invite_for(wed, 'person', u);
    raise exception 'FAIL: changed a wedding';
  exception when others then if sqlerrm <> 'not_for_this_kind' then raise; end if; end;

  select id into dinner from public.functions where event_id = ev and name_en = 'Dinner';
  select id into drinks from public.functions where event_id = ev and name_en = 'Drinks';
  select id into lunch from public.functions where event_id = ev and name_en = 'Lunch';
  insert into public.households (event_id, name_en, token, short_code, soft_cap) values (ev, 'Farah', 'proof-0046-1', 'PR0F61', 4) returning id into farah;
  insert into public.households (event_id, name_en, token, short_code) values (ev, 'Kavita', 'proof-0046-2', 'PR0F62') returning id into kavita;
  insert into public.households (event_id, name_en, token, short_code) values (ev, 'Neha', 'proof-0046-3', 'PR0F63') returning id into neha;
  insert into public.households (event_id, name_en, token, short_code) values (ev, 'Rohit', 'proof-0046-4', 'PR0F64') returning id into rohit;
  insert into public.households (event_id, name_en, token, short_code) values (ev, 'Vikram', 'proof-0046-5', 'PR0F65') returning id into vikram;
  insert into public.households (event_id, name_en, token, short_code) values (ev, 'Tanvi', 'proof-0046-6', 'PR0F66') returning id into tanvi;
  insert into public.invites select x, f from unnest(array[farah, kavita, neha, rohit, vikram, tanvi]) x, unnest(array[dinner, drinks, lunch]) f;
  -- Farah 3 (1 non-veg) everywhere, Kavita 2 veg, Neha 1 non-veg, Rohit 4 at Lunch only, Vikram can't, Tanvi hasn't replied.
  insert into public.responses (household_id, function_id, status, heads, veg, nonveg, source) values
    (farah, dinner, 'yes', 3, 2, 1, 'link'), (farah, drinks, 'yes', 2, 0, 0, 'link'), (farah, lunch, 'yes', 3, 3, 0, 'link'),
    (kavita, dinner, 'yes', 2, 2, 0, 'link'), (kavita, drinks, 'yes', 2, 0, 0, 'link'), (kavita, lunch, 'no', 0, 0, 0, 'link'),
    (neha, dinner, 'yes', 1, 0, 1, 'qr'), (neha, drinks, 'yes', 1, 0, 0, 'qr'), (neha, lunch, 'yes', 1, 1, 0, 'qr'),
    (rohit, dinner, 'no', 0, 0, 0, 'link'), (rohit, drinks, 'no', 0, 0, 0, 'link'), (rohit, lunch, 'yes', 4, 4, 0, 'link'),
    (vikram, dinner, 'no', 0, 0, 0, 'link'), (vikram, drinks, 'no', 0, 0, 0, 'link'), (vikram, lunch, 'no', 0, 0, 0, 'link');
  insert into public.group_requests (event_id, user_id, name, email, heads) values (ev, g, 'Gita', g || '@proof.invalid', 5);

  perform public.change_invite_for(ev, 'person', u);
  for row in select * from (values ('Farah', farah, 3, 0, 1), ('Kavita', kavita, 2, 1, 0), ('Neha', neha, null, 0, 1), ('Vikram', vikram, null, 0, 0), ('Rohit', rohit, 4, 0, 0), ('Tanvi', tanvi, null, null, null)) v(who, id, said, veg, nonveg) loop
    if (select said_before from public.households where id = row.id) is distinct from row.said then raise exception 'FAIL: what % had said', row.who; end if;
    if (select max(heads) from public.responses where household_id = row.id) > 1 then raise exception 'FAIL: % counts for more than one', row.who; end if;
    if (select (veg, nonveg)::text from public.responses where household_id = row.id and function_id = dinner) is distinct from (case when row.veg is not null then (row.veg, row.nonveg)::text end) then raise exception 'FAIL: the food of %', row.who; end if;
  end loop;
  if (select (heads, veg, nonveg)::text from public.responses where household_id = farah and function_id = drinks) <> '(1,0,0)'
     or (select (heads, veg, nonveg)::text from public.responses where household_id = farah and function_id = lunch) <> '(1,1,0)' then raise exception 'FAIL: no food, or veg only'; end if;
  if (select soft_cap from public.households where id = farah) <> 4 then raise exception 'FAIL: the typed guest count went'; end if;
  if (select count(*) from public.response_history where household_id = farah) <> 6 or (select count(*) from public.response_history where household_id = neha) <> 3 then raise exception 'FAIL: the history'; end if;
  if (select source from public.responses where household_id = farah and function_id = dinner) <> 'link' then raise exception 'FAIL: how they replied'; end if;
  if (select heads from public.group_requests where event_id = ev) <> 1 then raise exception 'FAIL: someone waiting'; end if;
  begin
    update public.responses set heads = 2 where household_id = neha and function_id = dinner;
    raise exception 'FAIL: two on one invitation';
  exception when others then if sqlerrm <> 'one_person_only' then raise; end if; end;
  -- Someone waiting with an older page open: still one.
  update public.group_requests set heads = 5 where event_id = ev;
  if not public.put_guest_in(ev, tanvi, g, 'Gita', g || '@proof.invalid') then raise exception 'FAIL: letting in'; end if;
  if (select string_agg(distinct heads::text, ',') from public.responses where household_id = tanvi) <> '1' then raise exception 'FAIL: the reply of someone let in'; end if;
  -- Asked again for the same: nothing changes.
  select count(*) into n from public.response_history;
  perform public.change_invite_for(ev, 'person', u);
  if (select count(*) from public.response_history) <> n or (select said_before from public.households where id = farah) <> 3 then raise exception 'FAIL: the same choice twice'; end if;

  perform public.change_invite_for(ev, 'family', u);
  if (select string_agg(name_en, ',' order by name_en) from public.households where event_id = ev and said_before = 1) <> 'Farah,Kavita,Neha,Rohit,Tanvi'
     or exists (select 1 from public.households where event_id = ev and said_before > 1) or (select max(heads) from public.responses where household_id = farah) <> 1 then raise exception 'FAIL: back to the family'; end if;
  update public.responses set heads = 5 where household_id = farah and function_id = drinks;

  -- Made before there was a choice: choosing the family tells nobody.
  insert into public.households (event_id, name_en, token, short_code) values (old_ev, 'Amit', 'proof-0046-7', 'PR0F67') returning id into asked;
  insert into public.responses (household_id, function_id, status, heads, veg, source) select asked, id, 'yes', 3, 3, 'link' from public.functions where event_id = old_ev;
  perform public.change_invite_for(old_ev, 'family', u);
  if (select said_before from public.households where id = asked) is not null or (select invite_for from public.events where id = old_ev) <> 'family' then raise exception 'FAIL: an event from before'; end if;

  reset role;
  if has_function_privilege('authenticated', 'public.change_invite_for(uuid, text, uuid)', 'execute') or has_function_privilege('anon', 'public.change_invite_for(uuid, text, uuid)', 'execute') then raise exception 'FAIL: who may change it'; end if;
  raise exception '0046 CHECKS PASSED';
end $proof$;
