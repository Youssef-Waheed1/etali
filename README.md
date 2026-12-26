# «إيطالي» — منصة كورس الإيطالية للحرفيين

## التشغيل المحلي

### الـ API Worker
```bash
cd worker
cp .dev.vars.example .dev.vars   # املأ الأسرار
npm install
npm run dev                      # http://127.0.0.1:8787
```

### الموقع
```bash
cd site
cp .env.local.example .env.local # املأ NEXT_PUBLIC_*
npm install
npm run dev                      # http://localhost:3000
```

### قاعدة البيانات
طبق `supabase/migrations/*.sql` على staging أولاً، ثم `supabase/tests/rls_test.sql`.

### seed المحتوى
```bash
cd site
SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/seed.mjs --target staging
```

### التحقق
```bash
cd worker && npm run typecheck
cd site && npm run typecheck && npm run build
python tools/validate.py
```

## الألوان (Tokens)
- خلفية: `#E9D8C4` (clay)
- كروت: `#FFFFFF`
- أزرار: `#A8492B` (terracotta) نص أبيض
- نص: `#2B1A12`
- نجاح/صح: `#1F5C46`
- متغيرات CSS في `site/src/styles/globals.css`.
