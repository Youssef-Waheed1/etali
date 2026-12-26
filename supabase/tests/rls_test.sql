-- rls_test.sql — الاختبار الإلزامي لمصفوفة RLS (القسم 6.3 من الخطة)
-- يتشغل على staging/prod في Supabase (SQL Editor أو psql). كله داخل معاملة وترجع (rollback).
-- الاستخدام: الصق الملف كله مرة واحدة. أي فشل يطلع exception برسالة FAIL.
-- ملاحظة: بيعتمد على auth.uid() / auth.jwt() بتوع Supabase، فمش بيشتغل على Postgres عادي.

begin;

do $$
declare
  u_free    uuid := '11111111-1111-1111-1111-111111111111';
  u_expired uuid := '22222222-2222-2222-2222-222222222222';
  u_active  uuid := '33333333-3333-3333-3333-333333333333';
  u_susp    uuid := '44444444-4444-4444-4444-444444444444';
  u_admin   uuid := '55555555-5555-5555-5555-555555555555';

  sid_free    uuid := 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  sid_expired uuid := 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  sid_active  uuid := 'cccccccc-cccc-cccc-cccc-cccccccccccc';
  sid_susp    uuid := 'dddddddd-dddd-dddd-dddd-dddddddddddd';
  sid_admin   uuid := 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee';
  sid_third   uuid := '99999999-9999-9999-9999-999999999999';

  v_n int;
  v_j jsonb;
  v_ref text := 'TESTREF-' || gen_random_uuid()::text;
  v_pay1 jsonb;
  v_pay2 jsonb;
  v_dup boolean;
begin
  -- ============ تجهيز البيانات ============
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values
    ('00000000-0000-0000-0000-000000000000', u_free,    'authenticated', 'authenticated', 'free@test.local',    'x', now(), '{}', '{"name":"طالب بدون اشتراك"}', now(), now()),
    ('00000000-0000-0000-0000-000000000000', u_expired, 'authenticated', 'authenticated', 'expired@test.local', 'x', now(), '{}', '{"name":"طالب منتهي"}', now(), now()),
    ('00000000-0000-0000-0000-000000000000', u_active,  'authenticated', 'authenticated', 'active@test.local',  'x', now(), '{}', '{"name":"طالب مشترك"}', now(), now()),
    ('00000000-0000-0000-0000-000000000000', u_susp,    'authenticated', 'authenticated', 'susp@test.local',    'x', now(), '{}', '{"name":"طالب موقوف"}', now(), now()),
    ('00000000-0000-0000-0000-000000000000', u_admin,   'authenticated', 'authenticated', 'admin@test.local',   'x', now(), '{}', '{"name":"أدمن"}', now(), now());

  update public.profiles set role = 'admin' where id = u_admin;
  update public.profiles set status = 'suspended' where id = u_susp;

  insert into public.trades (id, name_ar, name_it, sort_order) values ('tst-trade', 'اختبار', 'test', 0);
  insert into public.lessons (id, trade_id, slug, title_ar, title_it, is_free, is_published)
  values
    ('tst-01', 'tst-trade', 'paid', 'درس مدفوع', 'lezione', false, true),
    ('tst-02', 'tst-trade', 'free', 'درس مجاني', 'lezione', true, true),
    ('tst-03', 'tst-trade', 'draft', 'مسودة', 'bozza', false, false);

  insert into public.phrases (id, lesson_id, position, text_it, text_ar)
  values ('tst-01-p1', 'tst-01', 1, 'Ciao', 'أهلا'),
         ('tst-02-p1', 'tst-02', 1, 'Grazie', 'شكرا');

  insert into public.flashcards (id, lesson_id, position, front_it, back_ar)
  values ('tst-01-c01', 'tst-01', 1, 'Ciao', 'أهلا');

  insert into public.quiz_questions (id, lesson_id, position, kind, question_ar, explanation_ar, options)
  values ('tst-01-q01', 'tst-01', 1, 'meaning', 'معنى Ciao؟', 'تحية', '["أهلا","سلام"]');
  insert into public.quiz_answers (question_id, answer_index) values ('tst-01-q01', 0);

  insert into public.plans (id, name_ar, months, price_piastres)
  values ('tst-plan', 'خطة اختبار', 6, 100000);

  insert into public.subscriptions (user_id, plan_id, starts_at, ends_at)
  values
    (u_active,  'tst-plan', now() - interval '1 day',  now() + interval '30 days'),
    (u_expired, 'tst-plan', now() - interval '40 days', now() - interval '1 day');

  -- أجهزة وجلسات
  insert into public.devices (id, user_id, client_key, label, slot)
  values
    ('d1111111-1111-1111-1111-111111111111', u_free,    'client-free-0001', 'لاب', 1),
    ('d2222222-2222-2222-2222-222222222222', u_expired, 'client-expired-1', 'موبايل', 1),
    ('d3333333-3333-3333-3333-333333333333', u_active,  'client-active-01', 'موبايل', 1),
    ('d4444444-4444-4444-4444-444444444444', u_susp,    'client-susp-0001', 'موبايل', 1),
    ('d5555555-5555-5555-5555-555555555555', u_admin,   'client-admin-001', 'لابتوب', 1);
  insert into public.devices (id, user_id, client_key, label, slot)
  values ('d3333334-3333-3333-3333-333333333333', u_active, 'client-active-02', 'تابلت', 2);

  insert into public.app_sessions (user_id, device_id, supabase_session_id, token_hash)
  values
    (u_free,    'd1111111-1111-1111-1111-111111111111', sid_free,    'hash-free'),
    (u_expired, 'd2222222-2222-2222-2222-222222222222', sid_expired, 'hash-expired'),
    (u_active,  'd3333333-3333-3333-3333-333333333333', sid_active,  'hash-active'),
    (u_susp,    'd4444444-4444-4444-4444-444444444444', sid_susp,    'hash-susp'),
    (u_admin,   'd5555555-5555-5555-5555-555555555555', sid_admin,   'hash-admin');

  -- ============ 1) anon: مفيش أي وصول ============
  execute 'set local role anon';
  v_dup := false;
  begin
    select count(*) into v_n from public.lessons;
  exception when insufficient_privilege then
    v_dup := true;
  end;
  if not v_dup then raise exception 'FAIL: anon قدر يقرا lessons'; end if;
  execute 'reset role';

  -- ============ 2) طالب بدون اشتراك على جهاز مسجل ============
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u_free, 'session_id', sid_free)::text, true);

  select count(*) into v_n from public.lessons where id = 'tst-01';
  if v_n <> 0 then raise exception 'FAIL: غير مشترك شاف درس مدفوع'; end if;
  select count(*) into v_n from public.lessons where id = 'tst-02';
  if v_n <> 1 then raise exception 'FAIL: غير مشترك مش شايف الدرس المجاني والمفتاح شغال'; end if;
  select count(*) into v_n from public.lessons where id = 'tst-03';
  if v_n <> 0 then raise exception 'FAIL: مسودة ظهرت'; end if;
  select count(*) into v_n from public.phrases where lesson_id = 'tst-01';
  if v_n <> 0 then raise exception 'FAIL: عبارات درس مدفوع ظهرت لغير مشترك'; end if;
  execute 'reset role';

  -- 2أ) استثناء مقروءة quiz_answers: مفيش grant أصلًا
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u_free, 'session_id', sid_free)::text, true);
  v_dup := false;
  begin
    select count(*) into v_n from public.quiz_answers;
  exception when insufficient_privilege then
    v_dup := true;
  end;
  if not v_dup then raise exception 'FAIL: quiz_answers مقروءة'; end if;
  execute 'reset role';

  -- ============ 3) طالب باشتراك منتهي ============
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u_expired, 'session_id', sid_expired)::text, true);
  select count(*) into v_n from public.lessons where id = 'tst-01';
  if v_n <> 0 then raise exception 'FAIL: اشتراك منتهي فتح الدرس المدفوع'; end if;
  select count(*) into v_n from public.lessons where id = 'tst-02';
  if v_n <> 1 then raise exception 'FAIL: اشتراك منتهي مش شايف المجاني'; end if;
  execute 'reset role';

  -- ============ 4) طالب مشترك على جهاز مسجل (الحالة اللي بتكشف SECURITY DEFINER) ============
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u_active, 'session_id', sid_active)::text, true);
  select count(*) into v_n from public.lessons where id = 'tst-01';
  if v_n <> 1 then raise exception 'FAIL: مشترك على جهاز مسجل مش شايف الدرس المدفوع'; end if;
  select count(*) into v_n from public.phrases where lesson_id = 'tst-01';
  if v_n <> 1 then raise exception 'FAIL: مشترك مش شايف عبارات الدرس'; end if;
  select count(*) into v_n from public.flashcards where lesson_id = 'tst-01';
  if v_n <> 1 then raise exception 'FAIL: مشترك مش شايف الكروت'; end if;
  select count(*) into v_n from public.quiz_questions where lesson_id = 'tst-01';
  if v_n <> 1 then raise exception 'FAIL: مشترك مش شايف الأسئلة'; end if;
  select count(*) into v_n from public.lessons where id = 'tst-03';
  if v_n <> 0 then raise exception 'FAIL: مسودة ظهرت لمشترك'; end if;

  -- التقدم والكروت: صفوفه فقط
  insert into public.lesson_progress (user_id, lesson_id, step, completed_at)
  values (u_active, 'tst-01', 'video', now());
  insert into public.card_state (user_id, card_id, box, due_on)
  values (u_active, 'tst-01-c01', 1, current_date);
  update public.lesson_progress set step = 'phrases' where user_id = u_active and lesson_id = 'tst-01';

  v_dup := false;
  begin
    insert into public.lesson_progress (user_id, lesson_id, step)
    values (u_free, 'tst-01', 'video');
  exception when insufficient_privilege or check_violation then
    v_dup := true;
  end;
  if not v_dup then raise exception 'FAIL: طالب كتب تقدم لغيره'; end if;

  -- quiz_attempts: كتابة ممنوعة، قراءة صفوفه مسموحة
  v_dup := false;
  begin
    insert into public.quiz_attempts (user_id, lesson_id, score, total)
    values (u_active, 'tst-01', 8, 8);
  exception when insufficient_privilege then
    v_dup := true;
  end;
  if not v_dup then raise exception 'FAIL: الطالب كتب في quiz_attempts'; end if;
  select count(*) into v_n from public.quiz_attempts;
  if v_n <> 0 then raise exception 'FAIL: قراءة attempts غلط'; end if;

  -- payment/subscription/devices غير مقروءة للطالب
  v_dup := false;
  begin
    select count(*) into v_n from public.payments;
  exception when insufficient_privilege then
    v_dup := true;
  end;
  if not v_dup then raise exception 'FAIL: الطالب قرا payments'; end if;

  execute 'reset role';

  -- ============ 5) توكن جهاز تالت (من غير صف في app_sessions) ============
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u_active, 'session_id', sid_third)::text, true);
  select count(*) into v_n from public.lessons;
  if v_n <> 0 then raise exception 'FAIL: توكن جهاز تالت شاف محتوى'; end if;
  select count(*) into v_n from public.lesson_progress;
  if v_n <> 0 then raise exception 'FAIL: توكن جهاز تالت شاف تقدم'; end if;
  select count(*) into v_n from public.profiles where id <> u_active;
  if v_n <> 0 then raise exception 'FAIL: توكن جهاز تالت شاف بروفايلات'; end if;
  execute 'reset role';

  -- ============ 6) حساب موقوف على جلسة مسجلة ============
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u_susp, 'session_id', sid_susp)::text, true);
  select count(*) into v_n from public.lessons;
  if v_n <> 0 then raise exception 'FAIL: حساب موقوف شاف محتوى'; end if;
  execute 'reset role';

  -- ============ 7) إقفال free_lessons_enabled ============
  update public.app_settings set free_lessons_enabled = false where id = 1;

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u_free, 'session_id', sid_free)::text, true);
  select count(*) into v_n from public.lessons;
  if v_n <> 0 then raise exception 'FAIL: إقفال المجاني ما قفلش الدرس المجاني'; end if;
  execute 'reset role';

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u_active, 'session_id', sid_active)::text, true);
  select count(*) into v_n from public.lessons where id = 'tst-01';
  if v_n <> 1 then raise exception 'FAIL: إقفال المجاني قفل المشترك'; end if;
  execute 'reset role';

  update public.app_settings set free_lessons_enabled = true where id = 1;

  -- ============ 8) الأدمن ============
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u_admin, 'session_id', sid_admin)::text, true);
  select count(*) into v_n from public.profiles;
  if v_n < 5 then raise exception 'FAIL: الأدمن مش شايف البروفايلات'; end if;
  if not public.is_staff() then raise exception 'FAIL: is_staff غلط للأدمن'; end if;
  execute 'reset role';

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u_free, 'session_id', sid_free)::text, true);
  if public.is_staff() then raise exception 'FAIL: is_staff رجعت true لطالب'; end if;
  v_dup := false;
  begin
    perform public.confirm_payment(gen_random_uuid(), u_admin, 'x');
  exception when insufficient_privilege then
    v_dup := true;
  end;
  if not v_dup then raise exception 'FAIL: الطالب قدر ينادي confirm_payment'; end if;
  v_dup := false;
  begin
    perform public.start_payment(u_free, 'tst-plan');
  exception when insufficient_privilege then
    v_dup := true;
  end;
  if not v_dup then raise exception 'FAIL: الطالب قدر ينادي start_payment'; end if;
  v_dup := false;
  begin
    perform public.activate_subscription(u_free, 'tst-plan', null);
  exception when insufficient_privilege then
    v_dup := true;
  end;
  if not v_dup then raise exception 'FAIL: الطالب قدر ينادي activate_subscription'; end if;
  v_dup := false;
  begin
    perform public.svc_user_can_access(u_free, 'tst-01');
  exception when insufficient_privilege then
    v_dup := true;
  end;
  if not v_dup then raise exception 'FAIL: الطالب قدر ينادي svc_user_can_access'; end if;
  execute 'reset role';

  -- ============ 9) service_role: حد الأجهزة + الدفع ============
  execute 'set local role service_role';
  perform set_config('request.jwt.claims', '', true);

  -- حد الجهازين: u_free عنده جهاز واحد، max=2
  v_j := public.claim_device(u_free, sid_free, 'client-free-0001', 'لاب');
  if (v_j ->> 'status') <> 'ok' then raise exception 'FAIL: إعادة استخدام جهاز فشلت'; end if;
  v_j := public.claim_device(u_free, sid_free, 'client-free-0002', 'موبايل');
  if (v_j ->> 'status') <> 'ok' then raise exception 'FAIL: الجهاز التاني اترفض'; end if;
  v_j := public.claim_device(u_free, sid_free, 'client-free-0003', 'تالت');
  if (v_j ->> 'status') <> 'device_limit' then raise exception 'FAIL: الجهاز التالت ما اترفضش'; end if;
  if jsonb_array_length(v_j -> 'devices') <> 2 then raise exception 'FAIL: قائمة الأجهزة غلط'; end if;

  -- دفع: u_free
  v_pay1 := public.start_payment(u_free, 'tst-plan');
  v_pay2 := public.start_payment(u_free, 'tst-plan');
  if (v_pay1 ->> 'id') <> (v_pay2 ->> 'id') then raise exception 'FAIL: مطالبتين معلقتين لنفس المستخدم'; end if;
  v_j := public.confirm_payment((v_pay1 ->> 'id')::uuid, u_admin, v_ref);
  if (v_j ->> 'status') <> 'confirmed' then raise exception 'FAIL: تأكيد الدفع'; end if;
  v_j := public.confirm_payment((v_pay1 ->> 'id')::uuid, u_admin, v_ref);
  if not (v_j ->> 'already')::boolean then raise exception 'FAIL: تأكيد الدفع مش idempotent'; end if;

  -- مرجع مكرر لمطالبة تانية
  v_pay2 := public.start_payment(u_expired, 'tst-plan');
  v_dup := false;
  begin
    perform public.confirm_payment((v_pay2 ->> 'id')::uuid, u_admin, v_ref);
  exception when unique_violation then
    v_dup := true;
  end;
  if not v_dup then raise exception 'FAIL: مرجع تحويل مكرر اتحفظ'; end if;

  -- إيقاف جهاز u_active (اللي عليه الجلسة)
  if not public.revoke_device(u_active, 'd3333333-3333-3333-3333-333333333333') then
    raise exception 'FAIL: revoke_device رجعت false';
  end if;
  -- revoke_device بيفصل مستخدم عن جهاز مش بتاعه
  if public.revoke_device(u_free, 'd3333334-3333-3333-3333-333333333333') then
    raise exception 'FAIL: revoke_device قدر يوقف جهاز مش بتاعه';
  end if;

  execute 'reset role';

  -- ============ 10) بعد الدفع: طالب كان بدون اشتراك بقى يشوف الدرس المدفوع ============
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u_free, 'session_id', sid_free)::text, true);
  select count(*) into v_n from public.lessons where id = 'tst-01';
  if v_n <> 1 then raise exception 'FAIL: بعد التأكيد، المشترك الجديد مش شايف الدرس'; end if;
  execute 'reset role';

  -- ============ 11) إيقاف الجهاز = إلغاء فوري للقراءة المباشرة ============
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u_active, 'session_id', sid_active)::text, true);
  select count(*) into v_n from public.lessons;
  if v_n <> 0 then raise exception 'FAIL: جهاز موقوف لسه شايف محتوى'; end if;
  select count(*) into v_n from public.lesson_progress;
  if v_n <> 0 then raise exception 'FAIL: جهاز موقوف لسه شايف تقدم'; end if;
  execute 'reset role';

  -- ============ 12) إلغاء الجلسة = إلغاء فوري ============
  update public.app_sessions set revoked_at = now()
  where user_id = u_free and supabase_session_id = sid_free;

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', u_free, 'session_id', sid_free)::text, true);
  select count(*) into v_n from public.lessons;
  if v_n <> 0 then raise exception 'FAIL: جلسة ملغية لسه شايفة محتوى'; end if;
  execute 'reset role';

  raise notice 'RLS TEST: ALL PASSED';
end;
$$;

rollback;
