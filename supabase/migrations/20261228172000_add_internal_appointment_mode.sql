-- Flextimix: agendamentos cadastrados diretamente pela empresa.
-- Mantém os registros antigos como solicitações online e preserva os limites
-- mensais, a validação de horários e o controle de assinatura já existentes.

alter table public.appointments
  add column if not exists booking_source text not null default 'online',
  add column if not exists created_by uuid references auth.users(id) on delete set null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'appointments_booking_source_check'
      and conrelid = 'public.appointments'::regclass
  ) then
    alter table public.appointments
      add constraint appointments_booking_source_check
      check (booking_source in ('online', 'internal'));
  end if;
end
$$;

create policy "Owners and assigned employees create internal appointments"
on public.appointments
for insert
to authenticated
with check (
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
);
