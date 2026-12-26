-- 0006: دعم اليورو (EUR) جانب الجنيه المصري (EGP)
-- العمود price_piastres/amount_piastres يفضل بوحدات صغيرة (سنت/قرش) = السعر × 100.

alter table public.plans drop constraint if exists plans_currency_check;
alter table public.plans add constraint plans_currency_check check (currency in ('EGP', 'EUR'));

alter table public.payments drop constraint if exists payments_currency_check;
alter table public.payments add constraint payments_currency_check check (currency in ('EGP', 'EUR'));

-- start_payment: يستخدم عملة الخطة بدل ما يثبت EGP
create or replace function public.start_payment(p_user uuid, p_plan_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan public.plans;
  v_pay public.payments;
  v_code text;
  v_try int := 0;
  v_chars constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if not exists (select 1 from public.profiles p where p.id = p_user and p.status = 'active') then
    raise exception 'ACCOUNT_SUSPENDED';
  end if;

  select * into v_plan from public.plans pl where pl.id = p_plan_id and pl.is_active;
  if not found then
    raise exception 'NOT_FOUND';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('payment:' || p_user::text, 0));

  select * into v_pay from public.payments pay where pay.user_id = p_user and pay.status = 'pending';
  if found then
    return jsonb_build_object(
      'id', v_pay.id, 'code', v_pay.code, 'amount_piastres', v_pay.amount_piastres,
      'currency', v_pay.currency, 'plan_id', v_pay.plan_id, 'created_at', v_pay.created_at,
      'existing', true
    );
  end if;

  loop
    v_try := v_try + 1;
    if v_try > 20 then raise exception 'INTERNAL'; end if;
    v_code := 'ETL-';
    for i in 1..4 loop
      v_code := v_code || substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1);
    end loop;
    begin
      insert into public.payments (user_id, plan_id, amount_piastres, currency, method, code)
      values (p_user, v_plan.id, v_plan.price_piastres, v_plan.currency, 'instapay', v_code)
      returning * into v_pay;
      exit;
    exception when unique_violation then
      -- كود مكرر؛ جرب تاني
      if v_try >= 20 then raise; end if;
    end;
  end loop;

  return jsonb_build_object(
    'id', v_pay.id, 'code', v_pay.code, 'amount_piastres', v_pay.amount_piastres,
    'currency', v_pay.currency, 'plan_id', v_pay.plan_id, 'created_at', v_pay.created_at,
    'existing', false
  );
end;
$$;
