-- Proof for migration 0040. It always ends in an error, so nothing is kept:
-- "0040 CHECKS PASSED" means every check held; any other message is a failure.
-- Before the migration is applied, run the two files as one query (migration
-- first), so the migration rolls back with it.
do $proof$
declare
  owner_a uuid := gen_random_uuid();
  co_a uuid := gen_random_uuid();
  owner_b uuid := gen_random_uuid();
  ev uuid; ev_b uuid; host uuid; host_b uuid; again uuid;
  farah uuid := gen_random_uuid();
  neha uuid := gen_random_uuid();
  villa uuid; cake uuid;
  row jsonb := '{"title":"Villa","amount_paise":300000,"split":"size","category":"venue","gst_included":false}';
  n bigint;
  t text;
begin
  insert into auth.users (id, email) select u, u || '@proof.invalid' from unnest(array[owner_a, co_a, owner_b]) u;
  insert into public.events (slug, name_en, cutoff_at, kind) values ('proof-0040-a', 'Reunion', now(), 'get_together') returning id into ev;
  insert into public.events (slug, name_en, cutoff_at, kind) values ('proof-0040-b', 'Other', now(), 'get_together') returning id into ev_b;
  insert into public.hosts (event_id, user_id, role) values (ev, owner_a, 'owner'), (ev_b, owner_b, 'owner');
  insert into public.hosts (event_id, user_id, role) values (ev, co_a, 'co_owner');
  set local role service_role;

  host := public.shared_host(ev, 'Amit');
  again := public.shared_host(ev, 'Someone');
  host_b := public.shared_host(ev_b, 'Bela');
  if again <> host then raise exception 'FAIL: a second host person'; end if;

  -- Not split yet; then splitting shares it.
  villa := public.save_shared_expense(ev, null, null, owner_a, row || '{"split":"none"}', '[]',
    jsonb_build_array(jsonb_build_object('by', host, 'amount', 100000, 'paidOn', '2027-01-10', 'method', 'upi')));
  perform public.save_shared_people(ev,
    jsonb_build_array(jsonb_build_object('id', farah, 'name', 'Farah', 'size', 2, 'nonveg', 1, 'sharing', true),
                      jsonb_build_object('id', neha, 'name', 'Neha', 'size', 1, 'nonveg', 0, 'sharing', true),
                      jsonb_build_object('id', host, 'name', 'x', 'size', 3, 'nonveg', 2, 'sharing', true)), true,
    jsonb_build_array(jsonb_build_object('id', villa, 'version', 1, 'shares', jsonb_build_array(
      jsonb_build_object('person', host, 'weight', 3, 'share', 150000),
      jsonb_build_object('person', farah, 'weight', 2, 'share', 100000),
      jsonb_build_object('person', neha, 'weight', 1, 'share', 50000)))));
  if (select family_size || name from public.shared_people where id = host) <> '3Amit' then raise exception 'FAIL: host row'; end if;
  if (select split || version from public.shared_expenses where id = villa) <> 'size2' then raise exception 'FAIL: old expense not shared'; end if;

  -- An old version is refused; so are bad sums, too much paid and people of another event.
  if public.save_shared_expense(ev, villa, 1, owner_a, row, '[]', '[]') is not null then raise exception 'FAIL: old version saved'; end if;
  if public.save_shared_expense(ev_b, villa, 2, owner_a, row, '[]', '[]') is not null then raise exception 'FAIL: saved through another event'; end if;
  begin
    perform public.save_shared_expense(ev, villa, 2, owner_a, row, jsonb_build_array(jsonb_build_object('person', host, 'weight', 1, 'share', 299900)), '[]');
    raise exception 'FAIL: shares short by a rupee';
  exception when others then if sqlerrm <> 'shares_do_not_add_up' then raise; end if; end;
  begin
    perform public.save_shared_expense(ev, villa, 2, owner_a, row, jsonb_build_array(jsonb_build_object('person', host, 'weight', 1, 'share', 300000)),
      jsonb_build_array(jsonb_build_object('by', host, 'amount', 300100, 'paidOn', '2027-01-10', 'method', 'upi')));
    raise exception 'FAIL: paid more than the amount';
  exception when others then if sqlerrm <> 'payments_exceed_amount' then raise; end if; end;
  begin
    perform public.save_shared_expense(ev, null, null, owner_a, row, jsonb_build_array(jsonb_build_object('person', host_b, 'weight', 1, 'share', 300000)), '[]');
    raise exception 'FAIL: shared with a person of another event';
  exception when foreign_key_violation then null; end;
  begin
    perform public.save_shared_expense(ev, null, null, owner_a, row || '{"split":"none","amount_paise":150}', '[]', '[]');
    raise exception 'FAIL: paise saved';
  exception when check_violation then null; end;

  -- Someone with money can't be left out of the list; someone without can.
  begin
    perform public.save_shared_people(ev, jsonb_build_array(jsonb_build_object('id', farah, 'name', 'Farah', 'size', 2, 'nonveg', 1, 'sharing', true)), false, '[]');
    set constraints all immediate;
    raise exception 'FAIL: removed someone with a share';
  exception when foreign_key_violation then null; end;

  -- The advance: asked of Farah only.
  perform public.save_shared_ask(ev, '{"mode":"person","rate":50000,"by":"2027-01-20"}', jsonb_build_array(jsonb_build_object('id', farah)));
  if (select string_agg(name, ',') from public.shared_people where event_id = ev and asked) <> 'Farah' then raise exception 'FAIL: who is asked'; end if;
  insert into public.shared_advances (event_id, person_id, amount_paise, paid_on, method) values (ev, farah, 100000, '2027-01-12', 'cash');

  -- Farah drops out and her advance is kept; twice is refused; ticked again, she is back.
  perform public.drop_shared_person(ev, farah, 100000, jsonb_build_array(jsonb_build_object('id', villa, 'version', 2, 'shares', jsonb_build_array(
      jsonb_build_object('person', host, 'weight', 3, 'share', 225000),
      jsonb_build_object('person', neha, 'weight', 1, 'share', 75000)))));
  if (select kept_paise from public.shared_people where id = farah and dropped_out and not sharing) <> 100000 then raise exception 'FAIL: not dropped out'; end if;
  begin
    perform public.drop_shared_person(ev, farah, 0, '[]');
    raise exception 'FAIL: dropped out twice';
  exception when others then if sqlerrm <> 'changed_meanwhile' then raise; end if; end;
  perform public.save_shared_people(ev,
    jsonb_build_array(jsonb_build_object('id', farah, 'name', 'Farah', 'size', 2, 'nonveg', 1, 'sharing', true),
                      jsonb_build_object('id', neha, 'name', 'Neha', 'size', 1, 'nonveg', 0, 'sharing', true)), false, '[]');
  if exists (select 1 from public.shared_people where id = farah and (dropped_out or kept_paise > 0)) then raise exception 'FAIL: not back in'; end if;
  insert into public.shared_settlements (event_id, from_person, to_person, amount_paise) values (ev, neha, host, 5000);

  -- The owner reads their own event only; a co-owner and a visitor nothing; nobody writes.
  set local role authenticated;
  foreach t in array array['shared_settings', 'shared_people', 'shared_expenses', 'shared_shares', 'shared_payments', 'shared_advances', 'shared_settlements'] loop
    perform set_config('request.jwt.claims', json_build_object('sub', owner_a, 'role', 'authenticated')::text, true);
    execute format('select count(*) from public.%I where event_id = $1', t) into n using ev;
    if n = 0 then raise exception 'FAIL: the owner cannot read %', t; end if;
    execute format('select count(*) from public.%I where event_id = $1', t) into n using ev_b;
    if n <> 0 then raise exception 'FAIL: % of another event', t; end if;
    begin
      execute format('delete from public.%I', t);
      raise exception 'FAIL: the owner deleted from %', t;
    exception when insufficient_privilege then null; end;
    perform set_config('request.jwt.claims', json_build_object('sub', co_a, 'role', 'authenticated')::text, true);
    execute format('select count(*) from public.%I', t) into n;
    if n <> 0 then raise exception 'FAIL: a co-owner reads %', t; end if;
  end loop;
  begin
    perform public.shared_host(ev, 'x');
    raise exception 'FAIL: a signed-in host called a function';
  exception when insufficient_privilege then null; end;
  set local role anon;
  begin
    perform 1 from public.shared_people;
    raise exception 'FAIL: anon read people';
  exception when insufficient_privilege then null; end;

  -- Deleting the event removes it all.
  set local role service_role;
  delete from public.events where id = ev;
  select count(*) into n from public.shared_people where event_id = ev;
  if n <> 0 then raise exception 'FAIL: people left behind'; end if;

  raise exception '0040 CHECKS PASSED (rolled back)';
end $proof$;
