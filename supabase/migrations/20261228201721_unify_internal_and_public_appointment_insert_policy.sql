-- Consolida as regras de criação de agendamentos.
-- Solicitações públicas continuam pendentes; registros internos exigem
-- usuário autenticado, origem interna e vínculo com o estabelecimento.

alter policy "public request appointments active subscription"
on public.appointments
with check (
  (
    booking_source = 'online'
    and status = 'pending'
    and is_business_publicly_active(business_id)
    and exists (
      select 1
      from public.services v
      where v.id = appointments.service_id
        and v.business_id = appointments.business_id
        and v.active = true
    )
  )
  or
  (
    booking_source = 'internal'
    and created_by = (select auth.uid())
    and status = 'confirmed'
    and is_business_publicly_active(business_id)
    and exists (
      select 1
      from public.services v
      where v.id = appointments.service_id
        and v.business_id = appointments.business_id
        and v.active = true
    )
    and (
      exists (
        select 1
        from public.businesses b
        where b.id = appointments.business_id
          and b.owner_id = (select auth.uid())
      )
      or exists (
        select 1
        from public.staff s
        where s.id = appointments.staff_id
          and s.business_id = appointments.business_id
          and s.user_id = (select auth.uid())
          and s.active = true
      )
    )
  )
);

drop policy "Owners and assigned employees create internal appointments"
on public.appointments;

create index if not exists appointments_created_by_idx
  on public.appointments(created_by);

create index if not exists appointments_business_phone_created_idx
  on public.appointments(business_id, customer_phone, created_at desc);
