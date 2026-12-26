-- تعيين المالك الأول بعد إنشاء حسابه من الموقع.
-- بدّل البريد واعمل تشغيل في SQL Editor على مشروع سوبابيز.
update public.profiles p
set role = 'owner'
from auth.users u
where u.id = p.id
  and u.email = 'OWNER_EMAIL';

-- تأكيد
select p.id, u.email, p.role, p.status
from public.profiles p
join auth.users u on u.id = p.id
where p.role in ('owner', 'admin');
