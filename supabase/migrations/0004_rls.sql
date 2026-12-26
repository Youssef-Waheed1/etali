-- 0004: تفعيل RLS + السياسات + صلاحيات الجداول

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- صلاحيات القراءة/الكتابة المصرح بها (قبل ما RLS يحكم)
grant select on public.trades, public.lessons, public.phrases, public.flashcards,
  public.quiz_questions, public.profiles, public.plans, public.quiz_attempts to authenticated;
grant select, insert, update on public.lesson_progress, public.card_state to authenticated;

alter table public.profiles enable row level security;
alter table public.trades enable row level security;
alter table public.lessons enable row level security;
alter table public.phrases enable row level security;
alter table public.flashcards enable row level security;
alter table public.quiz_questions enable row level security;
alter table public.quiz_answers enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.card_state enable row level security;
alter table public.quiz_attempts enable row level security;
alter table public.plans enable row level security;
alter table public.payments enable row level security;
alter table public.subscriptions enable row level security;
alter table public.devices enable row level security;
alter table public.app_sessions enable row level security;
alter table public.app_settings enable row level security;
alter table public.admin_audit enable row level security;

-- profiles: صفه فقط (أو موظف)
create policy profiles_select_self_or_staff on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_staff());

-- trades: الحرفات النشطة
create policy trades_select_active on public.trades
  for select to authenticated
  using (is_active);

-- lessons: بالوصول
create policy lessons_select_access on public.lessons
  for select to authenticated
  using (public.can_access_lesson(id));

-- المحتوى التابع للدرس: بالوصول
create policy phrases_select_access on public.phrases
  for select to authenticated
  using (public.can_access_lesson(lesson_id));

create policy flashcards_select_access on public.flashcards
  for select to authenticated
  using (public.can_access_lesson(lesson_id));

create policy quiz_questions_select_access on public.quiz_questions
  for select to authenticated
  using (public.can_access_lesson(lesson_id));

-- quiz_answers: مفيش أي policy (service_role بس)

-- lesson_progress: صفوفه فقط + جلسة جهاز حية
create policy lesson_progress_select_own on public.lesson_progress
  for select to authenticated
  using (user_id = auth.uid() and public.has_live_device_session());

create policy lesson_progress_insert_own on public.lesson_progress
  for insert to authenticated
  with check (user_id = auth.uid() and public.has_live_device_session());

create policy lesson_progress_update_own on public.lesson_progress
  for update to authenticated
  using (user_id = auth.uid() and public.has_live_device_session())
  with check (user_id = auth.uid() and public.has_live_device_session());

-- card_state: صفوفه فقط + جلسة جهاز حية
create policy card_state_select_own on public.card_state
  for select to authenticated
  using (user_id = auth.uid() and public.has_live_device_session());

create policy card_state_insert_own on public.card_state
  for insert to authenticated
  with check (user_id = auth.uid() and public.has_live_device_session());

create policy card_state_update_own on public.card_state
  for update to authenticated
  using (user_id = auth.uid() and public.has_live_device_session())
  with check (user_id = auth.uid() and public.has_live_device_session());

-- quiz_attempts: قراءة صفوفه فقط (الكتابة من /api/quiz/submit)
create policy quiz_attempts_select_own on public.quiz_attempts
  for select to authenticated
  using (user_id = auth.uid() and public.has_live_device_session());

-- plans: النشطة
create policy plans_select_active on public.plans
  for select to authenticated
  using (is_active);

-- payments, subscriptions, devices, app_sessions, app_settings, admin_audit, quiz_answers:
-- RLS مفعّل ومفيش policies = مفيش وصول للطالب؛ service_role بس.
