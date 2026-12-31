-- Proof for migration 0044. It always ends in an error, so nothing is kept:
-- "0044 CHECKS PASSED" means every check held; any other message is a failure.
do $proof$
declare
  owner_a uuid := gen_random_uuid();
  ev uuid; host uuid; dinner uuid;
  rohit uuid := gen_random_uuid();
  row jsonb := '{"title":"Dinner","amount_paise":840000,"split":"size","category":"food","gst_included":false}';
begin
  insert into auth.users (id, email) values (owner_a, owner_a || '@proof.invalid');
  insert into public.events (slug, name_en, cutoff_at, kind) values ('proof-0044', 'Reunion', now(), 'get_together') returning id into ev;
  insert into public.hosts (event_id, user_id, role) values (ev, owner_a, 'owner');
  set local role service_role;
  host := public.shared_host(ev, 'Amit');
  perform public.save_shared_people(ev, jsonb_build_array(
    jsonb_build_object('id', host, 'name', 'Amit', 'size', 4, 'nonveg', 0, 'sharing', true, 'sizeOwn', true),
    jsonb_build_object('id', rohit, 'name', 'Rohit', 'size', 4, 'nonveg', 0, 'sharing', true)), true, '[]');
  if (select array_agg(size_own order by is_host desc) from public.shared_people where event_id = ev) <> '{t,f}' then raise exception 'FAIL: size_own'; end if;
  dinner := public.save_shared_expense(ev, null, null, owner_a, row, jsonb_build_array(
    jsonb_build_object('person', host, 'weight', 4, 'share', 540000),
    jsonb_build_object('person', rohit, 'weight', 4, 'share', 300000, 'set', true)), '[]');
  if (select array_agg(is_set order by sort_order) from public.shared_shares where expense_id = dinner) <> '{f,t}' then raise exception 'FAIL: is_set'; end if;
  begin
    perform public.save_shared_expense(ev, dinner, 1, owner_a, row, jsonb_build_array(jsonb_build_object('person', rohit, 'weight', 4, 'share', 300000, 'set', true)), '[]');
    raise exception 'FAIL: set shares short of the amount';
  exception when others then if sqlerrm <> 'shares_do_not_add_up' then raise; end if; end;
  if has_function_privilege('authenticated', 'public.set_shared_shares(uuid, uuid, jsonb)', 'execute')
    or has_function_privilege('anon', 'public.save_shared_people(uuid, jsonb, boolean, jsonb)', 'execute') then raise exception 'FAIL: anyone can call these'; end if;
  raise exception '0044 CHECKS PASSED';
end $proof$;
