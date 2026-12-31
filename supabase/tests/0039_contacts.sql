-- Proof for migration 0039. It always ends in an error, so nothing is kept:
-- "0039 CHECKS PASSED" means every check held; any other message is a failure.
-- Before the migration is applied, run the two files as one query (migration
-- first), so the migration rolls back with it.
do $proof$
declare
  u_a uuid := gen_random_uuid();
  u_b uuid := gen_random_uuid();
  fam uuid; fri uuid; b_group uuid;
  c1 uuid; c2 uuid; b1 uuid;
  n int;
begin
  insert into auth.users (id, email) select u, u || '@proof.invalid' from unnest(array[u_a, u_b]) u;
  set local role service_role;

  fam := public.save_contact_group(u_a, null, 'Family', '{}');
  fri := public.save_contact_group(u_a, null, 'Friends', '{}');
  b_group := public.save_contact_group(u_b, null, 'Family', '{}');

  -- In two groups, in none, and never in another host's group.
  c1 := public.save_contact(u_a, null, 'Joshi', 'जोशी', '+919876543210', 'Pune', 4, array[fam, fri, b_group]);
  c2 := public.save_contact(u_a, null, 'Rane', null, null, null, null, '{}');
  b1 := public.save_contact(u_b, null, 'Joshi', null, '+919876543210', null, null, '{}');
  select count(*) into n from public.contact_group_members where contact_id = c1;
  if n <> 2 then raise exception 'FAIL: contact is in % groups, not 2', n; end if;
  begin
    insert into public.contact_group_members values (u_a, c1, b_group);
    raise exception 'FAIL: put in another host''s group';
  exception when foreign_key_violation then null; end;

  -- One contact per mobile, one group per name (whatever its capitals).
  begin
    perform public.save_contact(u_a, null, 'Other', null, '+919876543210', null, null, '{}');
    raise exception 'FAIL: same mobile twice';
  exception when unique_violation then null; end;
  begin
    perform public.save_contact_group(u_a, null, 'FAMILY', '{}');
    raise exception 'FAIL: same group name twice';
  exception when unique_violation then null; end;

  -- Another host's rows can't be edited, and their contacts can't join a group.
  if public.save_contact(u_b, c1, 'Hacked', null, null, null, null, '{}') is not null
     or public.save_contact_group(u_b, fam, 'Hacked', '{}') is not null then
    raise exception 'FAIL: edited another host''s row';
  end if;
  perform public.save_contact_group(u_a, fam, 'Family', array[c1, c2, b1]);
  select count(*) into n from public.contact_group_members where group_id = fam;
  if n <> 2 then raise exception 'FAIL: group has % members, not 2', n; end if;

  -- Copying: a group of the same name is reused, a new one made, a saved mobile skipped.
  n := public.copy_contacts(u_a, jsonb_build_array(
    jsonb_build_object('id', gen_random_uuid(), 'name_en', 'New one', 'mobile', '+919876500001', 'guest_count', 3, 'group', 'family'),
    jsonb_build_object('id', gen_random_uuid(), 'name_en', 'New two', 'group', 'School'),
    jsonb_build_object('id', gen_random_uuid(), 'name_en', 'No group'),
    jsonb_build_object('id', gen_random_uuid(), 'name_en', 'Joshi again', 'mobile', '+919876543210', 'group', 'School')));
  if n <> 3 then raise exception 'FAIL: copied %, not 3', n; end if;
  select count(*) into n from public.contact_groups where owner_id = u_a;
  if n <> 3 then raise exception 'FAIL: % groups after the copy, not 3', n; end if;
  select count(*) into n from public.contact_group_members where group_id = fam;
  if n <> 3 then raise exception 'FAIL: Family has % after the copy, not 3', n; end if;

  -- Deleting a group keeps its contacts; an account with contacts can't be deleted.
  delete from public.contact_groups where id = fri;
  if not exists (select 1 from public.contacts where id = c1) then raise exception 'FAIL: contact went with its group'; end if;
  reset role;
  begin
    delete from auth.users where id = u_a;
    raise exception 'FAIL: account deleted with its contacts';
  exception when foreign_key_violation or restrict_violation then null; end;

  -- A signed-in host reads only their own and writes nothing.
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', u_b, 'role', 'authenticated')::text, true);
  select count(*) into n from public.contacts;
  if n <> 1 then raise exception 'FAIL: host B sees % contacts, not 1', n; end if;
  select count(*) into n from public.contact_groups;
  if n <> 1 then raise exception 'FAIL: host B sees % groups, not 1', n; end if;
  select count(*) into n from public.contact_group_members;
  if n <> 0 then raise exception 'FAIL: host B sees memberships'; end if;
  begin
    update public.contacts set name_en = 'x';
    raise exception 'FAIL: a signed-in host wrote a contact';
  exception when insufficient_privilege then null; end;
  begin
    perform public.copy_contacts(u_b, '[]');
    raise exception 'FAIL: a signed-in host called copy_contacts';
  exception when insufficient_privilege then null; end;
  set local role anon;
  begin
    perform 1 from public.contacts;
    raise exception 'FAIL: anon read contacts';
  exception when insufficient_privilege then null; end;

  raise exception '0039 CHECKS PASSED (rolled back)';
end $proof$;
