-- 0003: الدوال (كلها في public، وكل SECURITY DEFINER فيه SET search_path = '')
-- قاعدة: مفيش Auth Hook. الربط بين توكن سوبابيز والجهاز عبر app_sessions.supabase_session_id.

-- 1) قاعدة الوصول الوحيدة
create or replace function public.svc_user_can_access(p_user uuid, p_lesson text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.lessons l
    join public.profiles p on p.id = p_user and p.status = 'active'
    where l.id = p_lesson
      and l.is_published
      and (
        (
          l.is_free
          and coalesce((select s.free_lessons_enabled from public.app_settings s where s.id = 1), false)
        )
        or exists (
          select 1 from public.subscriptions sub
          where sub.user_id = p_user
            and sub.revoked_at is null
            and sub.starts_at <= now()
            and sub.ends_at > now()
        )
      )
  );
$$;

-- 2) هل التوكن الحالي تابع لجلسة شغالة في جهاز مش موقوف وحساب نشط؟
create or replace function public.has_live_device_session()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.app_sessions s
    join public.devices d on d.id = s.device_id
    join public.profiles p on p.id = s.user_id
    where s.user_id = auth.uid()
      and s.supabase_session_id::text = (auth.jwt() ->> 'session_id')
      and s.revoked_at is null
      and s.expires_at > now()
      and d.revoked_at is null
      and p.status = 'active'
  );
$$;

-- 3) غلاف RLS للدروس
create or replace function public.can_access_lesson(p_lesson text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_live_device_session()
     and public.svc_user_can_access(auth.uid(), p_lesson);
$$;

-- 4) موظف؟
create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.role in ('owner', 'admin')
      and p.status = 'active'
  );
$$;

-- 5) حجز/إعادة استخدام جهاز
create or replace function public.claim_device(
  p_user uuid,
  p_session_id uuid,
  p_client_key text,
  p_label text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_max smallint;
  v_dev public.devices;
  v_count int;
  v_slot smallint;
  v_devices jsonb;
begin
  if p_user is null or p_session_id is null or p_client_key is null or length(p_client_key) < 8 then
    raise exception 'INVALID_INPUT';
  end if;

  if not exists (select 1 from public.profiles p where p.id = p_user and p.status = 'active') then
    raise exception 'ACCOUNT_SUSPENDED';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('device:' || p_user::text, 0));

  select s.max_devices into v_max from public.app_settings s where s.id = 1;
  v_max := coalesce(v_max, 2);

  select * into v_dev
  from public.devices d
  where d.user_id = p_user and d.client_key = p_client_key and d.revoked_at is null;

  if found then
    update public.devices d
    set last_seen_at = now(),
        label = coalesce(nullif(p_label, ''), d.label)
    where d.id = v_dev.id
    returning * into v_dev;
    return jsonb_build_object('status', 'ok', 'device_id', v_dev.id, 'slot', v_dev.slot);
  end if;

  select count(*) into v_count
  from public.devices d
  where d.user_id = p_user and d.revoked_at is null;

  if v_count >= v_max then
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', d.id, 'label', d.label, 'slot', d.slot, 'last_seen_at', d.last_seen_at
           ) order by d.slot), '[]'::jsonb)
      into v_devices
    from public.devices d
    where d.user_id = p_user and d.revoked_at is null;
    return jsonb_build_object('status', 'device_limit', 'devices', v_devices);
  end if;

  select min(g) into v_slot
  from generate_series(1, v_max) g
  where not exists (
    select 1 from public.devices d
    where d.user_id = p_user and d.slot = g and d.revoked_at is null
  );

  insert into public.devices (user_id, client_key, label, slot)
  values (p_user, p_client_key, coalesce(p_label, ''), v_slot)
  returning * into v_dev;

  return jsonb_build_object('status', 'ok', 'device_id', v_dev.id, 'slot', v_dev.slot);
end;
$$;

-- 6) إيقاف جهاز (ويلغي جلساته فورًا)
create or replace function public.revoke_device(p_user uuid, p_device_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  update public.devices d
  set revoked_at = now()
  where d.id = p_device_id and d.user_id = p_user and d.revoked_at is null
  returning d.id into v_id;

  if v_id is null then
    return false;
  end if;

  update public.app_sessions s
  set revoked_at = now()
  where s.device_id = v_id and s.revoked_at is null;

  return true;
end;
$$;

-- 7) بدء مطالبة دفع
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

-- 8) تفعيل اشتراك (يمد من max(now(), ends_at))
create or replace function public.activate_subscription(p_user uuid, p_plan_id text, p_payment uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan public.plans;
  v_base timestamptz;
  v_end timestamptz;
  v_sub public.subscriptions;
begin
  select * into v_plan from public.plans pl where pl.id = p_plan_id;
  if not found then
    raise exception 'NOT_FOUND';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('subscription:' || p_user::text, 0));

  select greatest(now(), coalesce(max(s.ends_at), now()))
    into v_base
  from public.subscriptions s
  where s.user_id = p_user and s.revoked_at is null and s.ends_at > now();

  v_end := v_base + make_interval(months => v_plan.months);

  insert into public.subscriptions (user_id, plan_id, payment_id, starts_at, ends_at)
  values (p_user, v_plan.id, p_payment, v_base, v_end)
  returning * into v_sub;

  return jsonb_build_object('id', v_sub.id, 'starts_at', v_sub.starts_at, 'ends_at', v_sub.ends_at);
end;
$$;

-- 9) تأكيد الدفع (idempotent)
create or replace function public.confirm_payment(p_payment_id uuid, p_actor uuid, p_ref text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pay public.payments;
  v_sub jsonb;
  v_ref text;
begin
  v_ref := nullif(btrim(coalesce(p_ref, '')), '');
  if v_ref is null then
    raise exception 'INVALID_INPUT';
  end if;

  select * into v_pay from public.payments pay where pay.id = p_payment_id for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;

  if v_pay.status = 'confirmed' then
    return jsonb_build_object('status', 'confirmed', 'already', true, 'id', v_pay.id, 'code', v_pay.code);
  end if;
  if v_pay.status <> 'pending' then
    raise exception 'INVALID_INPUT';
  end if;

  update public.payments pay
  set status = 'confirmed', reference = v_ref, confirmed_at = now(), confirmed_by = p_actor
  where pay.id = p_payment_id
  returning * into v_pay;

  v_sub := public.activate_subscription(v_pay.user_id, v_pay.plan_id, v_pay.id);

  insert into public.admin_audit (actor, action, target, details)
  values (p_actor, 'payment.confirm', v_pay.id::text,
          jsonb_build_object('code', v_pay.code, 'reference', v_ref, 'user_id', v_pay.user_id, 'subscription', v_sub));

  return jsonb_build_object('status', 'confirmed', 'already', false, 'id', v_pay.id, 'code', v_pay.code,
                            'subscription', v_sub);
end;
$$;

-- 10) رفض الدفع
create or replace function public.reject_payment(p_payment_id uuid, p_actor uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pay public.payments;
begin
  select * into v_pay from public.payments pay where pay.id = p_payment_id for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if v_pay.status <> 'pending' then
    raise exception 'INVALID_INPUT';
  end if;

  update public.payments pay
  set status = 'rejected', confirmed_at = now(), confirmed_by = p_actor
  where pay.id = p_payment_id
  returning * into v_pay;

  insert into public.admin_audit (actor, action, target, details)
  values (p_actor, 'payment.reject', v_pay.id::text,
          jsonb_build_object('code', v_pay.code, 'reason', coalesce(p_reason, ''), 'user_id', v_pay.user_id));

  return jsonb_build_object('status', 'rejected', 'id', v_pay.id, 'code', v_pay.code);
end;
$$;

-- الصلاحيات: Postgres بيدي EXECUTE للجميع افتراضيًا
revoke all on function public.svc_user_can_access(uuid, text) from public, anon, authenticated;
revoke all on function public.has_live_device_session() from public, anon, authenticated;
revoke all on function public.can_access_lesson(text) from public, anon, authenticated;
revoke all on function public.is_staff() from public, anon, authenticated;
revoke all on function public.claim_device(uuid, uuid, text, text) from public, anon, authenticated;
revoke all on function public.revoke_device(uuid, uuid) from public, anon, authenticated;
revoke all on function public.start_payment(uuid, text) from public, anon, authenticated;
revoke all on function public.activate_subscription(uuid, text, uuid) from public, anon, authenticated;
revoke all on function public.confirm_payment(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.reject_payment(uuid, uuid, text) from public, anon, authenticated;

grant execute on function public.has_live_device_session() to authenticated;
grant execute on function public.can_access_lesson(text) to authenticated;
grant execute on function public.is_staff() to authenticated;

grant execute on function public.svc_user_can_access(uuid, text) to service_role;
grant execute on function public.claim_device(uuid, uuid, text, text) to service_role;
grant execute on function public.revoke_device(uuid, uuid) to service_role;
grant execute on function public.start_payment(uuid, text) to service_role;
grant execute on function public.activate_subscription(uuid, text, uuid) to service_role;
grant execute on function public.confirm_payment(uuid, uuid, text) to service_role;
grant execute on function public.reject_payment(uuid, uuid, text) to service_role;
