-- Break the businesses <-> staff RLS policy cycle for employee accounts.
-- The SECURITY DEFINER helper reads staff membership without re-entering staff RLS.
create or replace function public.is_active_staff_for_business(target_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.staff s
    where s.business_id = target_business_id
      and s.user_id = (select auth.uid())
      and s.active = true
  );
$$;

revoke all on function public.is_active_staff_for_business(uuid) from public;
grant execute on function public.is_active_staff_for_business(uuid) to authenticated;

drop policy if exists "Employees view their business" on public.businesses;

create policy "Employees view their business"
on public.businesses
for select
to authenticated
using (public.is_active_staff_for_business(id));
