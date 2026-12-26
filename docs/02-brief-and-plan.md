# «إيطالي» — البرِيف والخطة التنفيذية الكاملة

**الإصدار:** 1.1 (معتمد — بعد مراجعة المالك)
**التاريخ:** 25 ديسمبر 2026
**يبني على:** `docs/01-engineering-review.md` (قرارات الفريق)

---

## 1. البرِيف: المشروع في صفحة

**إيه هو؟**
منصة كورس لتعليم الحرفيين المصريين الإيطالية العملية. يبدأ بمهنة النجارة، ثم الكهرباء والسباكة بنفس القالب. الدرس موقف واحد من الورشة، بيتقدم في فيديو عمودي قصير (30–45 ثانية) مع عبارات إيطالية بمعناها المصري ونطقها بالعربي، وكروت مراجعة، واختبار قصير.

**لمين؟**
حرفي مصري، 18–45 سنة، عايز يسافر أو يشتغل مع شركات إيطالية، مستواه مبتدئ، عنده أندرويد ونت متغير، مش مهندس ومش متعود يدفع أونلاين.

**إيه اللي بياخده؟**
18 درس في 9 أسابيع (درسين في الأسبوع). يحفظ المواقف اللي هتقابله أول ما يوصل إيطاليا، ويعرف يرد ويطلب بالأساسيات.

**إيه اللي بيميزه؟**
مش كورس عام. كل جملة مربوطة بموقف في الورشة وبفيديو قصير يبان فيه الموقف. والمحتوى الإيطالي ماينشرش غير بعد مراجعة متحدث أصلي.

**الوصول والفلوس:**
خطة واحدة للكورس كله (نجارة، 6 شهور) بتحويل InstaPay يتأكد يدويًا من الأدمن. فيه إعداد تشغيل/إطفاء للدروس المجانية. حد أجهزة: 2 أجهزة فعّالة لكل طالب. ردع ضد النسخ والتحميل + علامة مائية.

**الأدمن:**
داشبورد يضيف منه حروفًا جديدة ودروسًا وفيديوهات، وينشر ويوقف، ويدير الطلاب والأجهزة والدفعات، ويشغّل/يقفل الدروس المجانية.

**إيه اللي مش موجود في النسخة الأولى؟**
دفع أونلاين تلقائي، تطبيق موبايل، DRM، حرفتَين بعد النجارة (البنية جاهزة لهم)، شات دعم داخل الموقع، شهادة.

---

## 2. البرِيف: الخطة في صفحة

| البند | القيمة |
|---|---|
| مدة التنفيذ | **20–25 يوم شغل** للمطور الواحد (المرحلة 0 لـ 10)، منها 3–5 أيام احتياطي للمفاجآت |
| إجمالي الملفات اليدوية | كود الموقع + API + داشبورد + 18 درس (المحتوى بالتوازي) |
| المعمارية | صفحات ثابتة (Next.js static export) + API Worker صغير (Hono) + Supabase + R2 |
| أكبر خطر | سياسات RLS — ومعاه اختبار إلزامي |
| تكلفة البداية | ≈ 10 دولار/سنة دومين + بطاقة لـ R2. الباقي مجاني |
| أول مصاريف حقيقية | خطة Worker 5 دولار/شهر قبل الإطلاق العام؛ Supabase Pro 25 دولار/شهر مع الإيراد |
| الجاهز للإطلاق | نهاية المرحلة 10، بعد نجاح كل معايير القبول |
| مراحل التنفيذ | 11 مرحلة (0 ← 10)، كل مرحلة ليها معيار قبول مكتوب |

**الحكم الحاسم في الخطة:** مفيش مرحلة تبدأ قبل ما اللي قبلها تعدي معيار القبول. ومفيش نشر محتوى قبل اعتماد المتحدث الأصلي.

---

## 3. المعمارية النهائية

```
                         ┌──────────────────────────────────┐
   الطالب (أندرويد) ─────▶│  الموقع: ملفات ثابتة              │
   الأدمن (ديسكتوب) ────▶│  Next.js static export            │
                         │  على Cloudflare Static Assets     │
                         └───────┬───────────────┬──────────┘
                                 │               │
                    قراءة/كتابة  │               │  /api/*
                    مباشرة (RLS) ▼               ▼
                         ┌──────────────┐  ┌────────────────────┐
                         │  Supabase    │  │  API Worker (Hono) │
                         │  Auth + DB   │◀─│  جلسة، وصول، دفع،  │
                         │  + RLS       │  │  توقيع R2، أدمن    │
                         └──────┬───────┘  └─────────┬──────────┘
                                │                    │ توقيع URL
                                │                    ▼
                                │           ┌──────────────────────────┐
                                │           │ R2 خاص (course-media)    │
                                │           │ فيديو + صوت + صور كروت   │
                                │           ├──────────────────────────┤
                                │           │ R2 عام (course-public)   │
                                │           │ بوسترات بس              │
                                │           └──────────────────────────┘
                                │
                         ┌──────┴────────┐
                         │ مشروع Staging │  (نفس السكيما، للاختبار)
                         └───────────────┘
```

**قواعد الحدود:**
- المتصفح يقرأ المحتوى والتقدم من Supabase **بس في حاجات مسموحة بـ RLS**.
- أي قرار وصول حساس (توقيع فيديو، تصحيح اختبار، دفع، أدمن) يعدي على الـ API Worker.
- الـ API Worker بيتكلم مع سوبابيز عن طريق PostgREST (`service_role`) وبس — مفيش اتصال Postgres مباشر.
- الـ Worker مالوش حالة بين الطلبات. اللي محتاج حالة، مكانها الداتابيز.
- رابط واحد لتوقيع الوسائط: `POST /api/media/sign` — الفيديو والصوت وصور الكروت. اللينكات الموقّعة بتطلع من دومين S3 بتاع R2 على الباكت الخاص.
- الباكت العام للبوسترات بس، لأنها إعلانية أصلًا.

---

## 4. الريبو والملفات

```
etali/
├─ content/                      # المحتوى (يقرى بالـ seed وبـ validate.py)
│  ├─ schema.ts                  # تعريف أشكال lesson.json و trade.json
│  └─ trades/
│     ├─ carpentry/
│     │  ├─ trade.json
│     │  ├─ lessons/carp-01-primo-giorno/
│     │  │  ├─ lesson.json
│     │  │  ├─ video.mp4
│     │  │  ├─ audio/p1..p6.mp3
│     │  │  └─ cards/c01..c12.png
│     │  └─ ...
│     ├─ electrical/
│     └─ plumbing/
├─ rig/                          # محرك الرندر (بايثون)
│  ├─ common.py  render.py  scenes.py
│  └─ lib/
├─ tools/
│  ├─ validate.py  build_index.py
├─ out/                          # نواتج الرندر والمراجعة (مش هتتنشر)
├─ site/                         # تطبيق Next.js (static export)
│  ├─ src/
│  │  ├─ app/                    # الصفحات
│  │  ├─ components/
│  │  ├─ lib/                    # supabase client، types، error map
│  │  └─ styles/
│  ├─ shared/                    # أنواع مشتركة (عقود API)
│  ├─ scripts/seed.mjs
│  └─ package.json
├─ worker/                       # API Worker (Hono)
│  ├─ src/
│  │  ├─ index.ts
│  │  ├─ routes/ (session, devices, media, me, quiz, payments, admin/*)
│  │  ├─ lib/    (supabase, r2, guard, errors, audit)
│  │  └─ shared/ # نفس عقود site/shared
│  ├─ wrangler.jsonc
│  └─ package.json
├─ supabase/
│  ├─ migrations/                # ملفات SQL مرقمة
│  └─ tests/rls_test.sql
├─ docs/
└─ README.md
```

**ليه المجلدات كده:**
- `content/`, `rig/`, `tools/`: خط الإنتاج زي ما هو في مواصفة الدرس.
- `site/`: كل حاجة المستخدم بيشوفها.
- `worker/`: الـ API منفصل، عشان حد الـ CPU والمراجعة الأمنية.
- `shared/`: عقود الـ API مكتوبة مرة واحدة. (ملفات نسخ بسيطة — مش مونوريبو بأدوات.)

---

## 5. المتغيرات والإعدادات (الأسرار)

| المتغير | فين | السري؟ | الاستخدام |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | site | لا | عنوان سوبابيز |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | site | لا | مفتاح المتصفح |
| `SUPABASE_URL` | worker | لا | عنوان سوبابيز |
| `SUPABASE_SERVICE_ROLE_KEY` | worker (secret) | **نعم** | كتابة ودوال خدمة |
| `R2_ACCOUNT_ID` | worker | لا | توقيع R2 |
| `R2_ACCESS_KEY_ID` | worker (secret) | **نعم** | توقيع R2 |
| `R2_SECRET_ACCESS_KEY` | worker (secret) | **نعم** | توقيع R2 |
| `R2_BUCKET` | worker | لا | `course-media` (خاص: فيديو، صوت، صور كروت) |
| `R2_PUBLIC_BUCKET` | worker | لا | `course-public` (بوسترات بس) |
| `PUBLIC_MEDIA_HOST` | site | لا | دومين قراءة باكت البوسترات العام بس — مش بيستخدم لتوقيع أي حاجة |
| `SESSION_PEPPER` | worker (secret) | **نعم** | تجزئة توكن الجلسة |
| `OWNER_EMAIL` | worker | لا | الحساب المالك الأول (مرة واحدة) |

**قواعد:** `.env.local` و`wrangler.toml` secrets مستثنيين من git. مفاتيح مختلفة تمامًا لـ staging وprod. `service_role` مايشوفش المتصفح ولا git نهائيًا.

---

## 6. السكيما النهائية

### 6.1 الجداول

| الجدول | الحقول الأساسية | ملاحظات |
|---|---|---|
| `profiles` | `id uuid PK → auth.users`, `name`, `phone`, `role ('student','owner','admin')`, `status ('active','suspended')`, `must_change_password bool`, `created_at` | بيتعمل تلقائيًا بـ trigger عند التسجيل. `phone` هو اللي الأدمن بيأكد بيه هوية الطالب قبل إعادة تعيين الباسورد |
| `trades` | `id text PK` (slug), `name_ar`, `name_it`, `sort_order`, `is_active`, `created_at` | الحرفة = بيانات، مش كود |
| `lessons` | `id text PK` (`carp-01`), `trade_id → trades`, `slug`, `title_ar`, `title_it`, `situation_ar`، `is_free bool`, `is_published bool`, `published_at`, `video_key`, `poster_key`, `duration_sec`, `sort_order` | الحقول اللي الداشبورد بيديرها: النشر، الفيديو، البوستر، «مجاني»، الترتيب |
| `phrases` | `id text PK` (`carp-01-p3`), `lesson_id`, `position`, `text_it`, `text_ar`, `pronunciation_ar`, `note_ar`, `audio_key`, `start_sec` | `start_sec` من المشاهد وقت الـ seed (للنقل من العبارة للمشهد) |
| `flashcards` | `id text PK` (`carp-01-c07`), `lesson_id`, `position`, `front_it`, `back_ar`, `image_key`, `audio_key` | |
| `quiz_questions` | `id text PK` (`carp-01-q03`), `lesson_id`, `position`, `kind ('meaning','say','scene','listen')`, `question_ar`, `explanation_ar`, `audio_key`, `options jsonb` | **بدون الإجابة**. `explanation_ar` شرح قصير يظهر بعد التصحيح |
| `quiz_answers` | `question_id PK → quiz_questions`, `answer_index smallint` | بدون أي RLS policy |
| `lesson_progress` | `user_id`, `lesson_id`, `step ('video','phrases','cards','quiz')`, `completed_at`, `updated_at` | PK مركب (`user_id`, `lesson_id`) |
| `card_state` | `user_id`, `card_id`, `box smallint 1..5`, `due_on date` | PK مركب (`user_id`, `card_id`) |
| `quiz_attempts` | `id uuid PK`, `user_id`, `lesson_id`, `score smallint`, `total smallint`, `created_at` | قراءة للطالب فقط؛ الكتابة من السيرفر |
| `plans` | `id text PK`, `name_ar`, `months smallint`, `price_piastres int`, `currency 'EGP'`, `is_active`, `sort_order` | الأدمن يقدر يعدّل |
| `payments` | `id uuid PK`, `user_id`, `plan_id`, `amount_piastres`, `currency`, `method ('instapay')`, `code text UNIQUE` (`ETL-XXXX`), `reference text`, `sender_phone`, `status ('pending','confirmed','rejected')`, `created_at`, `confirmed_at`, `confirmed_by` | **فهرس فريد جزئي:** `(method, reference) WHERE reference IS NOT NULL`؛ وفهرس فريد جزئي: `user_id WHERE status='pending'` |
| `subscriptions` | `id uuid PK`, `user_id`, `plan_id`, `payment_id`, `starts_at`, `ends_at`, `revoked_at`, `created_at` | الصلاحية تُحسب من التاريخ. قيد استبعاد يمنع التراكب |
| `devices` | `id uuid PK`, `user_id`, `client_key text`, `label text`, `slot smallint` (1 أو 2), `created_at`, `last_seen_at`, `revoked_at` | فريد: `(user_id, client_key) WHERE revoked_at IS NULL`؛ وفريد: `(user_id, slot) WHERE revoked_at IS NULL` |
| `app_sessions` | `id uuid PK`, `user_id`, `device_id`, `supabase_session_id uuid UNIQUE`, `token_hash text UNIQUE`, `created_at`, `expires_at`, `revoked_at` | التوكين يتخزن sha256 بس. `supabase_session_id` هو الربط بين توكن سوبابيز والجهاز |
| `app_settings` | `id int PK = 1`, `free_lessons_enabled bool DEFAULT true`, `max_devices smallint DEFAULT 2`, `updated_at` | صف واحد |
| `admin_audit` | `id bigserial PK`, `actor uuid`, `action text`, `target text`, `details jsonb`, `ip text`, `created_at` | بدون RLS policy |

**قواعد عامة:** كل التواريخ `timestamptz DEFAULT now()`. الأنماط المحدودة `text + CHECK`. الفلوس بأعداد صحيحة بالقروش.

### 6.2 الدوال

| الدالة | النوع | بتعمل إيه |
|---|---|---|
| `public.svc_user_can_access(p_user uuid, p_lesson text)` | `SECURITY DEFINER`، تنفيذ لـ `service_role` فقط | الدرس منشور + المستخدم نشط + (مجاني و`free_lessons_enabled` أو اشتراك فعال) |
| `public.has_live_device_session()` | `STABLE SECURITY DEFINER`، تنفيذ لـ `authenticated` | فيه `app_sessions` فيها صف بـ `user_id = auth.uid()` و`supabase_session_id = (auth.jwt()->>'session_id')::uuid`، مش ملغي ولا منتهي، والجهاز مش موقوف، والحساب نشط |
| `public.can_access_lesson(p_lesson text)` | `STABLE SECURITY DEFINER`، تنفيذ لـ `authenticated` | `has_live_device_session() AND svc_user_can_access(auth.uid(), $1)` |
| `public.is_staff()` | `STABLE SECURITY DEFINER`، تنفيذ لـ `authenticated` | المستخدم `role IN ('owner','admin') AND status='active'` |
| `public.claim_device(p_user uuid, p_session_id uuid, p_client_key text, p_label text)` | `SECURITY DEFINER` + قفل استشاري على `p_user`، `service_role` | يعيد صف لنفس `client_key` أو ياخد مقعد فاضي أو يرمي `DEVICE_LIMIT` |
| `public.revoke_device(p_user uuid, p_device_id uuid)` | `service_role`، يتحقق إن الجهاز ملك `p_user`، ويلغي جلساته | يوقف الجهاز فورًا |
| `public.start_payment(p_user uuid, p_plan_id text)` | `service_role`، يقفل على `p_user` | ينشئ (أو يعيد) مطالبة معلقة بكود `ETL-XXXX` |
| `public.confirm_payment(p_payment_id uuid, p_actor uuid, p_ref text)` | `service_role`، idempotent | `pending → confirmed` + `activate_subscription` + audit بـ `p_actor` |
| `public.reject_payment(p_payment_id uuid, p_actor uuid, p_reason text)` | `service_role` | `pending → rejected` + audit بـ `p_actor` |
| `public.activate_subscription(p_user uuid, p_plan_id text, p_payment uuid)` | `service_role`، قفل على `p_user` | يمد من `max(now(), ends_at)` |
| `public.handle_new_user()` | trigger على `auth.users` | يعمل صف بروفايل |

**قاعدة ثابتة:** كل دالة `SECURITY DEFINER` لازم يكون فيها `SET search_path = ''` وكل الأسماء مؤهلة. والدوال كلها في schema `public` عشان PostgREST والـ Worker يقدروا ينادوها.

**قاعدة الصلاحيات (مهمة):** Postgres بيدي `EXECUTE` للجميع على الدوال افتراضيًا. فكل ملف ترحيل فيه دالة جديدة لازم ينتهي بـ:
- `REVOKE ALL ... FROM PUBLIC, anon, authenticated` على كل الدوال الجديدة.
- `GRANT EXECUTE` لـ `authenticated` على: `can_access_lesson`, `has_live_device_session`, `is_staff` بس (اللي الـ RLS محتاجها). **والتلاتة دول `SECURITY DEFINER`**، فالطالب مش محتاج `EXECUTE` على `svc_user_can_access` ولا أي صلاحية على الجداول اللي بيسأل عليها.
- `GRANT EXECUTE` لـ `service_role` على الباقي كله. `anon` مالوش أي صلاحية.
- **`service_role` مالوش `auth.uid()`:** فكل دوال الخدمة بتاخد `p_user` صريح من الـ Worker، والـ Worker بياخده من صف الجلسة بعد `guard` — مش من جسم الطلب.
- نفس القاعدة للجداول: `REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated`، ثم `GRANT` للقراءة على اللي في المصفوفة، وكتابة `lesson_progress` و`card_state` بس.

### 6.3 مصفوفة RLS

| الجدول | anon | طالب مسجّل | service_role (الـ API) |
|---|---|---|---|
| `trades` | ✗ | قراءة `is_active` | كل حاجة |
| `lessons` | ✗ | قراءة لو `can_access_lesson(id)` | كل حاجة |
| `phrases`, `flashcards`, `quiz_questions` | ✗ | قراءة لو `can_access_lesson(lesson_id)` | كل حاجة |
| `quiz_answers` | ✗ | ✗ | كل حاجة |
| `lesson_progress`, `card_state` | ✗ | قراءة وكتابة صفوفه فقط، بشرط `has_live_device_session()` | كل حاجة |
| `quiz_attempts` | ✗ | **قراءة صفوفه فقط** (الكتابة من `quiz/submit`) | كل حاجة |
| `profiles` | ✗ | قراءة صفه فقط | كل حاجة |
| `plans` | ✗ | قراءة `is_active` | كل حاجة |
| `payments` | ✗ | ✗ — بيشوفها من `/api/me` | كل حاجة |
| `subscriptions` | ✗ | ✗ — بيشوفها من `/api/me` | كل حاجة |
| `devices`, `app_sessions`, `app_settings`, `admin_audit` | ✗ | ✗ (عن طريق الـ API) | كل حاجة |

**شرط الجهاز على كل القراءة:** `can_access_lesson` بتشترط `has_live_device_session()` — يعني التوكن لازم يكون تابع لجلسة مسجلة في `app_sessions` بـ `supabase_session_id`، والجهاز مش موقوف والحساب نشط. ده مغطي الدروس والعبارات والكروت والأسئلة. والـ progress و`card_state` ليهم نفس الشرط. والدالتين `SECURITY DEFINER` فالطالب مش محتاج أي صلاحية على الجداول.

**الاختبار الإلزامي `rls_test.sql`:** بيتأكد من كل خلية في المصفوفة دي بحساب حقيقي لكل دور: طالب بدون اشتراك، طالب باشتراك منتهي، طالب باشتراك فعال، طالب موقوف، أدمن، anon. الاختبار ده لازم يعدي قبل أي نشر. وكمان بيثبت:
- طالب مشترك على جهاز مسجل (جلسة موجودة في `app_sessions`) **بيشوف** الدرس المدفوع. (دي الحالة اللي بتكشف لو الدالة محتاجة `SECURITY DEFINER`).
- توكن جهاز تالت (توكن سوبابيز من غير صف في `app_sessions`) مش شايف أي محتوى، حتى لو نفس المستخدم عنده جهازين تانيين شغالين.
- توكن جلسته ملغية أو جهازه موقوف: مش شايف حاجة فورًا.
- طالب مش قادر يكتب في `quiz_attempts`.
- طالب مش قادر ينادي ولا دالة خدمة (`confirm_payment`, `activate_subscription`, `start_payment`, ...).

### 6.4 الفهارس (المعتمد) — تسعة

1. `app_sessions(token_hash)` فريد + `app_sessions(supabase_session_id)` فريد
2. `devices(user_id, client_key)` فريد جزئي `WHERE revoked_at IS NULL`
3. `devices(user_id, slot)` فريد جزئي `WHERE revoked_at IS NULL`
4. `devices(user_id)` للقراءة
5. `subscriptions(user_id)` + قيد الاستبعاد على الفترة
6. `payments(user_id, created_at DESC)`
7. `payments(method, reference)` فريد جزئي `WHERE reference IS NOT NULL`
8. `payments(user_id)` فريد جزئي `WHERE status = 'pending'`
9. `card_state(user_id, due_on)` + `quiz_attempts(user_id, lesson_id, created_at DESC)`

مفيش فهارس على جداول المحتوى (صغيرة).

---

## 7. مسارات الـ API (الـ Worker)

كل الردود على شكل: `{ ok: true, data }` أو `{ ok: false, error: { code, message_ar } }`.
كل مسار محمي بـ `guard` (كوكي `sid` + فحص الجهاز) إلا ما هو مكتوب.

| المسار | الطريقة | الحماية | الوظيفة |
|---|---|---|---|
| `/api/session/start` | POST | توكن سوبابيز | يتحقق من التوكن، ياخد `user_id` و`session_id`، ينادي `claim_device`، يخزن `supabase_session_id`، ويعمل جلسة ويعيد الكوكيز |
| `/api/session/end` | POST | `sid` | يلغي الجلسة الحالية فقط |
| `/api/me` | GET | `sid` | البروفايل، حالة الاشتراك وتاريخ انتهائه، آخر دفعة، عدد الأجهزة، `must_change_password` |
| `/api/me/password-changed` | POST | `sid` | يمسح علم `must_change_password` بعد ما الطالب يغير باسورده |
| `/api/devices` | GET | `sid` | أجهزة الطالب + آخر ظهور |
| `/api/devices/revoke` | POST | `sid` | يوقف جهاز (مالكه) |
| `/api/media/sign` | POST | `sid` + وصول | يوقّع قائمة عناصر: `video` (10 دقائق)، `phrase_audio`، `card_audio`، `card_image`، `quiz_audio` (ساعة). أقصى 20 عنصر في الطلب |
| `/api/quiz/submit` | POST | `sid` | يتأكد من الوصول، يصحح من `quiz_answers`، يحفظ المحاولة، يرجع النتيجة بس |
| `/api/payments/claim` | POST | `sid` | `start_payment` + تعليمات الدفع + الكود |
| `/api/payments/instructions` | GET | `sid` | معلومات تحويل InstaPay من الإعدادات |
| `/api/admin/trades` | GET/POST/PATCH | أدمن | إدارة الحرف |
| `/api/admin/lessons` | GET/POST/PATCH | أدمن | إنشاء مسودة، نشر/إلغاء، «مجاني»، ترتيب |
| `/api/admin/lessons/[id]/upload-url` | POST | أدمن | توقيع PUT للفيديو أو البوستر (5 دقائق) |
| `/api/admin/lessons/[id]/media` | POST | أدمن | تثبيت المفتاح بعد الرفع + فحص HEAD + audit |
| `/api/admin/payments` | GET/POST | أدمن | قائمة المعلقة، تأكيد/رفض |
| `/api/admin/students` | GET/POST | أدمن | قائمة، إيقاف/تشغيل، إيقاف أجهزة |
| `/api/admin/students/reset-password` | POST | أدمن | بعد ما الأدمن يتأكد من هوية الطالب برقم الموبايل المسجل: يعمل باسورد مؤقت يتعرض مرة واحدة، يلغي كل جلساته (في سوبابيز وفي `app_sessions`)، ويعلم `must_change_password` |
| `/api/admin/settings` | GET/PATCH | أدمن | `free_lessons_enabled` و`max_devices` |

**أكواد الخطأ الموحدة (`message_ar` جاية من خريطة واحدة في `site/`):**

| الكود | HTTP | المعنى |
|---|---|---|
| `AUTH_REQUIRED` | 401 | مفيش جلسة صالحة |
| `NO_ACCESS` | 402 | الدرس مدفوع والاشتراك مش فعال |
| `DEVICE_LIMIT` | 409 | الأجهزة امتلأت (مع قائمة الأجهزة) |
| `SESSION_REVOKED` | 401 | الجلسة ملغية (جهاز موقوف أو خروج) |
| `ACCOUNT_SUSPENDED` | 403 | الحساب موقوف |
| `PAYMENT_DUPLICATE` | 409 | مرجع التحويل مستخدم قبل كده |
| `PAYMENT_PENDING_EXISTS` | 409 | فيه مطالبة معلقة أصلًا |
| `INVALID_INPUT` | 400 | تحقق فاشل |
| `NOT_FOUND` | 404 | مش موجود (أو مش مصرح) |
| `INTERNAL` | 500 | خطأ داخلي (يتسجل، مايتفصلش للمستخدم) |

**ملاحظات تنفيذية:**
- `media/sign` بيستخدم `svc_user_can_access` بـ `service_role` بعد `guard`، لكل عنصر حسب درسه. الدرس لازم يكون منشور وفيه المفتاح المطلوب.
- `quiz/submit` بيتأكد من الوصول أولًا (`svc_user_can_access`)، بعدها يصحح ويحفظ المحاولة بـ `service_role`. مايرجّعش الإجابات الصح — النتيجة والشرح العربي بس.
- الـ Worker مايبيعش ولا بيحفظ أي حالة في الذاكرة.
- الـ `p_user` في كل دوال الخدمة بييجي من صف الجلسة بعد `guard`، مش من جسم الطلب.
- لو الطالب أوقف نفسه أو الأدمن أوقفه: `guard` يرفض من أول طلب.

---

## 8. الإعدادات اللي بيشغلها الأدمن

| الإعداد | مكانه | التأثير |
|---|---|---|
| `free_lessons_enabled` | `app_settings` | لو مقفول: كل الدروس مدفوعة، حتى اللي عليها علامة «مجاني» |
| `max_devices` | `app_settings` | افتراضي 2. يتغير من الداشبورد |
| `is_free` (لكل درس) | `lessons` | علامة الدرس المجاني نفسه |
| `is_published` (لكل درس) | `lessons` | النشر والإلغاء |
| `is_active` (لكل حرفة) | `trades` | إظهار وإخفاء الحرفة |
| `plans` | جدول الخطط | الأسعار والمدد |

**قاعدة الانعكاس:** الصفحات الثابتة مايكتبوش «فيه درس مجاني». أي كلام عن المجاني يظهر بشكل ديناميكي بعد قراءة الإعداد، أو ما يظهرش خالص.

---

## 9. المراحل ومعايير القبول

**تقدير الوقت:** 20–25 يوم شغل لمطور واحد، شغل متواصل. منهم 3–5 أيام احتياطي للمفاجآت (إعدادات حسابات، مشاكل بيئة، تعديلات تطلع من معايير القبول). المحتوى (18 درس) بالتوازي.

### المرحلة 0 — الأساس (نصف يوم)
- إنشاء الريبو بكل المجلدات.
- حساب Cloudflare + دومين + باكتين R2 (خاص وعام) + CORS.
- مشروعا Supabase: staging وprod.
- **القبول:** `pnpm dev` للـ site و`wrangler dev` للـ worker بيشتغلوا محليًا.

### المرحلة 1 — هيكل منشور (يوم)
- Next static export بصفحة رئيسية عربية RTL + صفحة تسجيل.
- Worker بـ Hono فيه `/api/health`.
- نشر على Workers Static Assets مع `run_worker_first: ["/api/*"]` + الدومين.
- **القبول:** الدومين يفتح الموقع، و`/api/health` يرجّع `ok`. الطلبات للصفحات ماتستهلكش حصة Worker.

### المرحلة 2 — الداتابيز كاملة (2 يوم)
- ملفات migration مرقمة: الجداول ← الدوال ← RLS ← القيود والفهارس ← trigger البروفايل. مفيش Auth Hook.
- تطبيق على staging أولًا ثم prod.
- كتابة `rls_test.sql` وتشغيله على staging.
- **القبول:** اختبار SQL يثبت المصفوفة كاملة (6.3): طالب بدون اشتراك، منتهي، فعال، موقوف، أدمن، anon. مشترك بيشوف درس مدفوع، وغير مشترك لأ. إقفال `free_lessons_enabled` يقفل كل المجاني. طالب مشترك على جلسة مسجلة بيشوف الدرس المدفوع. توكن جهاز تالت (سوبابيز من غير `session/start`) مش شايف محتوى. جلسة ملغية أو جهاز موقوف مايشوفوش حاجة فورًا. الطالب مش قادر ينادي أي دالة خدمة ولا يكتب في `quiz_attempts`.

### المرحلة 3 — الدخول وحد الجهازين (2 يوم)
- صفحة تسجيل/دخول (بريد + باصورد) عبر `supabase-js`.
- `/api/session/start`، `/api/session/end`، `/api/devices`، `/api/devices/revoke`.
- ميدلوير `guard` وخرائط الأخطاء العربية.
- شاشة 409: قائمة الأجهزة + إيقاف + إعادة محاولة.
- **القبول:** 3 متصفحات: الاتنين الأولانيين يدخلوا، التالت ياخد 409 ويعرض الأجهزة، يوقف واحد وياخد مكانه. خروج ثم دخول من نفس المتصفح ماياكلش مقعد. توكن جهاز تالت (من غير `session/start`) مش شايف محتوى. إيقاف الجهاز يمنع الـ API والقراءة المباشرة من سوبابيز فورًا. طالب داخل جديد بيقدر يقرا من سوبابيز فورًا بعد `session/start`.

### المرحلة 4 — المحتوى والـ seed (1 يوم)
- `seed.mjs`: upsert للـ content كله بالمعرّفات الثابتة + حساب `start_sec` للعبارات من `scenes`.
- **Base seed مايلمسش:** `is_published`, `video_key`, `poster_key`, `published_at`, `is_free`, `sort_order`.
- `validate.py` بيتأكد من أحجام القوالب (6–8 مشاهد، 6–8 عبارات، 12 كارت، 8 أسئلة).
- **القبول:** seed يتنفذ مرتين بنفس النتيجة بلا تكرار. تعديل من الداشبورد لا يتمسح بإعادة seed.

### المرحلة 5 — الفيديو والصوت (2 يوم)
- `POST /api/media/sign` لتوقيع الفيديو والصوت (عبارات، كروت، أسئلة استماع) وصور الكروت. والرفع للأدمن: الفيديو على الباكت الخاص والبوستر على الباكت العام.
- مشغّل الدرس: فيديو عمودي بملء الشاشة، لينك يتجدد من نفسه قبل ما يخلص لو الطالب لسه فيه.
- **القبول:** الدرس الأول بيشتغل من المتصفح على الموبايل مع تقديم وتأخير (Range). صوت العبارة وصوت الكارت وصورة الكارت وصوت سؤال الاستماع كلهم بيتحملوا بروابط موقّعة. رابط من غير توقيع أو منتهي بيفشل. اشتراك منتهي ياخد 402 فورًا. تعطيل `is_published` يمنع التشغيل.

### المرحلة 6 — الكاردز والاختبار والتقدم (2 يوم)
- شاشات: عبارات (اضغط تسمع + اضغط تنقل للمشهد) ← كروت ← اختبار ← نتيجة.
- `POST /api/quiz/submit` (تصحيح في السيرفر) + حفظ `lesson_progress`, `card_state` مباشرة بـ RLS.
- **القبول:** طالب يخلص درس كامل، التقدم يتسجل، والاختبار يتصحح بدون ما الإجابات توصله في الشبكة، وشرح الإجابة العربي يظهر بعد التصحيح.

### المرحلة 7 — الداشبورد والأدمن (3 يوم)
- صفحات `/admin`: نظرة عامة، حرف، دروس، طلاب، دفعات، إعدادات.
- رفع فيديو وپوستر: توقيع PUT ← رفع مباشر لـ R2 بشريط تقدم ← تثبيت المفتاح + فحص HEAD (≤50 ميجا).
- تأكيد/رفض الدفع، إيقاف/تشغيل حساب، إيقاف أجهزة، تشغيل/إطفاء المجاني، إعادة تعيين باسورد مؤقت (بعد تأكيد الرقم المسجل، مع إلغاء جلساته وإجباره على التغيير).
- `admin_audit` على كل عملية.
- **القبول:** من الداشبورد: إضافة حرفة، رفع فيديو 1.5 ميجا، نشره، الطالب يشوفه. قفل «مجاني» يقفل الدرس المجاني فورًا. إيقاف طالب يموّت كل أجهزته وجلساته. إعادة تعيين الباسورد: الباسورد القديم مايدخلش، وكل جلسات الطالب القديمة بطلت، وأول دخول يجبره على باسورد جديد. مسارات الأدمن ترجع 404 لغير الموظفين.

### المرحلة 8 — الردع ضد النسخ (1 يوم)
- النصوص في HTML عادي مع `aria-label` طبيعي (مفيش Canvas).
- تعطيل التحديد والكليك اليمين والسحب والطباعة و`Ctrl+C/S/P`.
- إيقاف وتشويش عند طاب النافذة، علامة مائية، منع تحميل الفيديو، `display-capture=()`، رؤوس الأمان.
- **القبول:** Ctrl+C وCtrl+S وكليك يمين مش بيعملوا حاجة. تغيير التاب يوقف الفيديو ويشوش الصفحة. العلامة المائية ظاهرة في سكرين شوت. قارئ الشاشة بيقرا النص.

### المرحلة 9 — الإطلاق التجريبي والفحص (يوم)
- تجربة كاملة بحساب حقيقي: اشتراك ← مطالبة دفع ← تأكيد أدمن ← فيديو ← كاردز ← اختبار ← انتهاء اشتراك ← 402.
- تشغيل `rls_test.sql` على prod. تشغيل `validate.py` على المحتوى المنشور.
- نسخة `pg_dump` أولى.
- **القبول:** كل بنود التشيك ليست (22 بند) + كل اختبارات القبول فوق ناجحة.

### المرحلة 10 — المحتوى والدروس (مستمر، بالتوازي)
- الدرس الأول: المراجعة اللغوية أولًا، ثم الإصلاح لو اتغيرت جملة، ثم النشر.
- الدروس 2–18 بنفس خط الإنتاج المعدّل (قسم 11).

---

## 10. طريقة التنفيذ والعمل اليومي

### 10.1 البيئات

| البيئة | الموقع | سوبابيز | R2 | الاستخدام |
|---|---|---|---|---|
| محلي | `localhost` | staging أو مشروع محلي | bucket تجريبي | تطوير |
| Staging | `staging.الدومين` | مشروع staging | bucket تجريبي | اختبار قبل النشر |
| Prod | الدومين | مشروع prod | `course-media` | الإطلاق |

**قاعدة:** ممنوع تجريب migration على prod. أي تغيير سكيما يتجرب على staging الأول، و`rls_test.sql` يعدي، وبعدها prod.

### 10.2 دورة التغيير (Definition of Done)

أي مرحلة أو تغيير مايخلصش غير لما يعدي الأربعة دول:

1. **الكود:** TypeScript strict، ملف لكل ميزة، مسار API < 30 سطر.
2. **التحقق:** `tsc --noEmit` + build الـ site + build الـ worker.
3. **قبول المرحلة:** معيار القبول المكتوب فوق، متجرب بإيدك وبعينك.
4. **الأمان:** لو اللمسة في RLS أو دوال قواعد البيانات ← `rls_test.sql` لازم يعدي.

### 10.3 الترحيلات (Migrations)

- كل تغيير سكيما = ملف SQL جديد مرقم في `supabase/migrations/`. ممنوع تعديل ملف قديم بعد ما يتطبق على prod.
- التطبيق: `supabase db push` (staging ثم prod).
- القيود والفهارس في نفس ملف الجدول، والدوال في ملفات مستقلة.
- **العلاج لو حصل غلط:** ملف جديد يصلح. ممنوع `DROP` على prod بلا نسخة `pg_dump` قبله.

### 10.4 المحتوى (Seed)

- `node site/scripts/seed.mjs --target staging` أو `--target prod`.
- `seed` بيعمل upsert بالمعرفات، **ومايلمسش** حالة النشر ولا الفيديو ولا «مجاني» ولا الترتيب.
- أي تعديل نصي في `lesson.json` ← `validate.py` ← `seed` ← مراجعة على staging ← prod.

### 10.5 النشر

- **الصفحات:** `site`: build ثم `wrangler deploy` (Static Assets). ثواني، ورجوعها بسيط لأن الملفات ثابتة.
- **الـ API:** `worker`: `wrangler deploy` بعد الاختبار على staging.
- **الفيديو:** رفع من الداشبورد أو `scripts/videos-upload` من اللابتوب.
- **الـ secrets:** `wrangler secret put` مرة واحدة لكل بيئة.
- **الرجوع (Rollback):** إعادة نشر الإصدار السابق من الـ site أو الـ worker. الميديا مالهااش حاجة لأن المفاتيح نسخ (v1, v2).

---

## 11. خط إنتاج المحتوى (المعدّل)

### 11.1 القواعد الخمس (بعد التعديل)

1. الدرس موقف واحد، مش موضوع.
2. القالب: **6–8 مشاهد، 6–8 عبارات (كل عبارة = مشهد)، 12 كارت، 8 أسئلة**.
3. مفيش إيطالي بينشر قبل اعتماد متحدث أصلي (`reviewed_by` + `reviewed_at`).
4. **المراجعة قبل الصوت وقبل الرندر.** الصوت حسب المشهد المعتمد، ومدة الصوت هي اللي بتحدد مدة المشهد.
5. `lesson.json` هو المصدر الوحيد؛ الفيديو والكاردز والاختبار بيتولدوا منه.

### 11.2 المراحل بالترتيب الصحيح

موقف ← سكريبت ← فلتر إيطالي ← **اعتماد متحدث أصلي (بشري)** ← صوت ← أنيميشن ← رندر ← كاردز واختبار ← فحص ونشر.

**قاعدة التعديل:** لو المراجع غيّر جملة بعد الصوت: صوت جديد للمشهد ده + إعادة رندر. الدرس يفضل `review` لحد ما الدورة تخلص. الحساب: 45–90 دقيقة زيادة على الدرس في أسوأ حالة.

### 11.3 تعديلات على `lesson.json`

- كل عبارة فيها `reviewed_by` و`reviewed_at` (مش `reviewed_by` بس).
- الأصوات `audio/p1.mp3` … (مش `.m4a`)، والمعرف `carp-01-p3`.
- السمات حسب قرارات المراجعة: الأسماء الموحدة، 6 عبارات للدرس الأول مقبولة.
- `frames_reviewed`: 8 ستيلات ثابتة + لقطتين على الانتقالات، والليست بتتسجل في `meta`.

### 11.4 الريتم

درسين في الأسبوع × 9 أسابيع = 18 درس. المراجع البشري هو العنق الحقيقي، فنجمع عبارات 4–5 دروس في جلسة مراجعة واحدة.

### 11.5 الدرس الأول (`carp-01`) — أول خطوة

الحالة الحالية: رندر موجود بس المراجعة اللغوية لسه `null`. الخطوة الأولى إلزامي: مراجعة الست جمل + العنوان الإيطالي + النطق بالعربي. لو اتغيرت جملة: صوت جديد + رندر جديد. وبعد الاعتماد تنشر.

---

## 12. بعد الإطلاق (بالترتيب حسب الحاجة)

1. **دفع أونلاين (Kashier)** لما الإيراد يستاهل — الـ `PaymentProvider` جاهز للنقطة دي.
2. **مزوّد SMTP (Resend)** ثم تفعيل تأكيد البريد وإعادة تعيين الباسورد بالبريد.
3. **Supabase Pro (25 دولار)** مع نمو الإيراد: نسخ احتياطي يومي ومشروع مايقفش.
4. **خطة Worker 5 دولار** عند اقتراب 100 ألف طلب أو قبل حملة تسويق كبيرة.
5. **تشـفير HLS أو DRM** لو التسريب بقى تجاري.
6. **الحرفة التانية والثالثة** — بيانات بس، بدون كود جديد.
7. **تحسينات UX من الاستخدام الحقيقي:** مشكلات النقل من العبارة للمشهد، سرعة الفيديو، أسئلة متكررة.

---

## 13. أسئلة مفتوحة للمالك (مش بتوقف التنفيذ)

| السؤال | الافتراضي لو مفيش رد |
|---|---|
| اسم الدومين | `italiano-eg.com` تجريبي لحد ما تحدد |
| سعر الكورس | خطة واحدة: الكورس كله (نجارة) لمدة 6 شهور، السعر يحدده المالك من الداشبورد |
| خطط شهرية | مؤجلة؛ الدروس بتنزل درسين في الأسبوع فالمشترك في أول شهر هياخد حوالي 8 دروس بس. نضيفها وقت ما الكورس يكمل |
| رقم InstaPay | من الإعدادات، يحدده المالك |
| رابط واتساب الدعم | رقم المالك، يتحط في الإعدادات |
| اسم المراجع الإيطالي | مطلوب للدرس الأول |
| ترتيب الحرف | نجارة ← كهرباء ← سباكة |
| هل الدرس الأول يفضل مجاني؟ | `is_free = true` مع المفتاح العام شغال |
| هل `max_devices = 2` ياخد سليم؟ | 2، ويتغير من الداشبورد |

---

## 14. خلاصة القرارات في سطر واحد

صفحات ثابتة + API Worker صغير على نفس الدومين. قاعدة الوصول في دالة واحدة في الداتابيز. جلسة بطبقتين وحد جهازين مربوط بصف الجلسة نفسه. اشتراك يُحسب من التاريخ، ودفع يدوي بكود ومرجع فريد. داشبورد برفع مباشر إلى R2. مفتاح واحد للدروس المجانية. منع نسخ بالردع والعلامة المائية مش بالمنع الكامل. ومحتوى ماينشرش إلا بعد اعتماد متحدث أصلي.

**انتهى الملف.**
