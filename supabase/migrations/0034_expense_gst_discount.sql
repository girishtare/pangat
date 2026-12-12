-- Pangat: GST and discount on expenses (owner, 12 Dec). One discount and one
-- GST rate per expense.
--
-- Additive only: five new columns on public.expenses, empty for every existing
-- row, and save_expense replaced (same signature, so its grants stay) to fill
-- them. `amount_paise` keeps its meaning: what is to be paid. The split, the
-- payments limit, settle up and due dates all work from it, so no existing
-- total changes.

alter table public.expenses
  -- The price on the bill, before the discount. Null = no discount or GST.
  add column price_paise    bigint check (price_paise is null or (price_paise > 0 and price_paise <= 100000000000)),
  add column discount_kind  text check (discount_kind in ('amount', 'pct')),
  -- Paise for 'amount', basis points for 'pct'.
  add column discount_value bigint check (discount_value is null or discount_value > 0),
  -- Basis points: 1800 = 18%.
  add column gst_bp         int check (gst_bp is null or gst_bp between 1 and 10000),
  add column gst_included   boolean not null default false,
  add constraint expenses_pricing_shape check (
    (discount_kind is null) = (discount_value is null)
    and (discount_kind is distinct from 'pct' or discount_value <= 10000)
    and (price_paise is null) = (discount_kind is null and gst_bp is null)
    and (gst_bp is not null or not gst_included));

create or replace function public.save_expense(
  p_event uuid,
  p_id uuid,
  p_user uuid,
  p jsonb,
  p_keep uuid[],
  p_new jsonb
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
  v_fn uuid := nullif(p->>'function_id', '')::uuid;
  v_amount bigint;
  v_paid bigint;
begin
  if v_fn is not null and not exists (select 1 from public.functions f where f.id = v_fn and f.event_id = p_event) then
    raise exception 'function % is not part of event %', v_fn, p_event;
  end if;

  if p_id is null then
    insert into public.expenses (
      event_id, title, vendor, vendor_phone, function_id, category, amount_paise, split,
      bride_share_paise, groom_share_paise, bride_pct_bp, due_date, notes, created_by,
      price_paise, discount_kind, discount_value, gst_bp, gst_included
    ) values (
      p_event, p->>'title', p->>'vendor', p->>'vendor_phone', v_fn, p->>'category', (p->>'amount_paise')::bigint, p->>'split',
      (p->>'bride_share_paise')::bigint, (p->>'groom_share_paise')::bigint, (p->>'bride_pct_bp')::int,
      (p->>'due_date')::date, p->>'notes', p_user,
      (p->>'price_paise')::bigint, p->>'discount_kind', (p->>'discount_value')::bigint, (p->>'gst_bp')::int,
      coalesce((p->>'gst_included')::boolean, false)
    ) returning id into v_id;
  else
    update public.expenses set
      title = p->>'title',
      vendor = p->>'vendor',
      vendor_phone = p->>'vendor_phone',
      function_id = v_fn,
      category = p->>'category',
      amount_paise = (p->>'amount_paise')::bigint,
      split = p->>'split',
      bride_share_paise = (p->>'bride_share_paise')::bigint,
      groom_share_paise = (p->>'groom_share_paise')::bigint,
      bride_pct_bp = (p->>'bride_pct_bp')::int,
      due_date = (p->>'due_date')::date,
      notes = p->>'notes',
      price_paise = (p->>'price_paise')::bigint,
      discount_kind = p->>'discount_kind',
      discount_value = (p->>'discount_value')::bigint,
      gst_bp = (p->>'gst_bp')::int,
      gst_included = coalesce((p->>'gst_included')::boolean, false),
      updated_at = now()
    where id = p_id and event_id = p_event
    returning id into v_id;
    if v_id is null then
      raise exception 'expense % not found in event %', p_id, p_event;
    end if;
    delete from public.expense_payments
    where expense_id = v_id and not (id = any (coalesce(p_keep, '{}'::uuid[])));
  end if;

  insert into public.expense_payments (expense_id, event_id, paid_on, amount_paise, paid_by, method, note, created_by)
  select v_id, p_event, (x->>'paid_on')::date, (x->>'amount_paise')::bigint, x->>'paid_by', x->>'method', nullif(x->>'note', ''), p_user
  from jsonb_array_elements(coalesce(p_new, '[]'::jsonb)) as x;

  select amount_paise into v_amount from public.expenses where id = v_id;
  select coalesce(sum(amount_paise), 0) into v_paid from public.expense_payments where expense_id = v_id;
  if v_paid > v_amount then
    raise exception 'payments_exceed_amount' using detail = format('paid %s, amount %s', v_paid, v_amount);
  end if;

  return v_id;
end;
$$;
