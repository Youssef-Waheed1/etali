-- 0007: وصول كامل للموظفين (owner/admin) لكل الدروس (حتى غير المنشورة) من غير اشتراك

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
      and (
        p.role in ('owner', 'admin')
        or (
          l.is_published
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
        )
      )
  );
$$;

revoke all on function public.svc_user_can_access(uuid, text) from public, anon, authenticated;
grant execute on function public.svc_user_can_access(uuid, text) to service_role;
