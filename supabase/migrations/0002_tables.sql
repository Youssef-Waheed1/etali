-- 0002: الجداول والقيود والفهارس
-- ملاحظة: الوحدة النقدية = القرش (piastres). كل المعرّفات النصية ثابتة.

-- 1) profiles
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  phone text,
  role text not null default 'student' check (role in ('student', 'owner', 'admin')),
  status text not null default 'active' check (status in ('active', 'suspended')),
  must_change_password boolean not null default false,
  created_at timestamptz not null default now()
);
create index profiles_phone_idx on public.profiles (phone);

-- 2) trades
create table public.trades (
  id text primary key check (id ~ '^[a-z][a-z0-9-]{1,40}$'),
  name_ar text not null,
  name_it text not null,
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 3) lessons
create table public.lessons (
  id text primary key check (id ~ '^[a-z]+-\d{2}$'),
  trade_id text not null references public.trades(id) on delete restrict,
  slug text not null,
  title_ar text not null,
  title_it text not null,
  situation_ar text not null default '',
  is_free boolean not null default false,
  is_published boolean not null default false,
  published_at timestamptz,
  video_key text,
  poster_key text,
  duration_sec int not null default 0 check (duration_sec >= 0),
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index lessons_trade_idx on public.lessons (trade_id, sort_order);

-- 4) phrases
create table public.phrases (
  id text primary key check (id ~ '^[a-z]+-\d{2}-p\d{1,2}$'),
  lesson_id text not null references public.lessons(id) on delete cascade,
  position int not null,
  text_it text not null,
  text_ar text not null,
  pronunciation_ar text not null default '',
  note_ar text not null default '',
  audio_key text,
  start_sec numeric(8, 2) not null default 0,
  unique (lesson_id, position)
);

-- 5) flashcards
create table public.flashcards (
  id text primary key check (id ~ '^[a-z]+-\d{2}-c\d{2}$'),
  lesson_id text not null references public.lessons(id) on delete cascade,
  position int not null,
  front_it text not null,
  back_ar text not null,
  image_key text,
  audio_key text,
  unique (lesson_id, position)
);

-- 6) quiz_questions  (بدون الإجابة)
create table public.quiz_questions (
  id text primary key check (id ~ '^[a-z]+-\d{2}-q\d{2}$'),
  lesson_id text not null references public.lessons(id) on delete cascade,
  position int not null,
  kind text not null check (kind in ('meaning', 'say', 'scene', 'listen')),
  question_ar text not null,
  explanation_ar text not null default '',
  audio_key text,
  options jsonb not null default '[]'::jsonb,
  unique (lesson_id, position)
);

-- 7) quiz_answers (بدون أي policy)
create table public.quiz_answers (
  question_id text primary key references public.quiz_questions(id) on delete cascade,
  answer_index smallint not null check (answer_index >= 0)
);

-- 8) lesson_progress
create table public.lesson_progress (
  user_id uuid not null references public.profiles(id) on delete cascade,
  lesson_id text not null references public.lessons(id) on delete cascade,
  step text not null check (step in ('video', 'phrases', 'cards', 'quiz')),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

-- 9) card_state
create table public.card_state (
  user_id uuid not null references public.profiles(id) on delete cascade,
  card_id text not null references public.flashcards(id) on delete cascade,
  box smallint not null default 1 check (box between 1 and 5),
  due_on date not null default current_date,
  primary key (user_id, card_id)
);
create index card_state_user_due_idx on public.card_state (user_id, due_on);

-- 10) quiz_attempts (قراءة للطالب فقط؛ الكتابة من السيرفر)
create table public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  lesson_id text not null references public.lessons(id) on delete cascade,
  score smallint not null,
  total smallint not null,
  created_at timestamptz not null default now()
);
create index quiz_attempts_user_lesson_idx on public.quiz_attempts (user_id, lesson_id, created_at desc);

-- 11) plans
create table public.plans (
  id text primary key,
  name_ar text not null,
  months smallint not null check (months > 0),
  price_piastres int not null check (price_piastres >= 0),
  currency text not null default 'EGP' check (currency in ('EGP', 'EUR')),
  is_active boolean not null default true,
  sort_order int not null default 0
);

-- 12) payments
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  plan_id text not null references public.plans(id) on delete restrict,
  amount_piastres int not null check (amount_piastres >= 0),
  currency text not null default 'EGP' check (currency in ('EGP', 'EUR')),
  method text not null default 'instapay' check (method = 'instapay'),
  code text not null unique,
  reference text,
  sender_phone text,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'rejected')),
  created_at timestamptz not null default now(),
  confirmed_at timestamptz,
  confirmed_by uuid
);
create index payments_user_created_idx on public.payments (user_id, created_at desc);
create unique index payments_method_reference_uidx on public.payments (method, reference) where reference is not null;
create unique index payments_one_pending_per_user_uidx on public.payments (user_id) where status = 'pending';

-- 13) subscriptions
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  plan_id text not null references public.plans(id) on delete restrict,
  payment_id uuid references public.payments(id) on delete set null,
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  constraint subscriptions_no_overlap exclude using gist (
    user_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  ) where (revoked_at is null)
);
create index subscriptions_user_idx on public.subscriptions (user_id);

-- 14) devices
create table public.devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  client_key text not null,
  label text not null default '',
  slot smallint not null check (slot between 1 and 10),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz
);
create unique index devices_user_client_uidx on public.devices (user_id, client_key) where revoked_at is null;
create unique index devices_user_slot_uidx on public.devices (user_id, slot) where revoked_at is null;
create index devices_user_idx on public.devices (user_id);

-- 15) app_sessions
create table public.app_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  device_id uuid not null references public.devices(id) on delete cascade,
  supabase_session_id uuid unique,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days'),
  revoked_at timestamptz
);
create index app_sessions_user_idx on public.app_sessions (user_id);

-- 16) app_settings (صف واحد)
create table public.app_settings (
  id int primary key default 1 check (id = 1),
  free_lessons_enabled boolean not null default true,
  max_devices smallint not null default 2 check (max_devices between 1 and 10),
  instapay_handle text not null default '',
  instapay_name text not null default '',
  whatsapp_support text not null default '',
  updated_at timestamptz not null default now()
);
insert into public.app_settings (id) values (1) on conflict (id) do nothing;

-- 17) admin_audit (بدون RLS)
create table public.admin_audit (
  id bigserial primary key,
  actor uuid,
  action text not null,
  target text,
  details jsonb not null default '{}'::jsonb,
  ip text,
  created_at timestamptz not null default now()
);
