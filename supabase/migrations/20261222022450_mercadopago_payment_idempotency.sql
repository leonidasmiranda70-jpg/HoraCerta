create table if not exists private.mercadopago_payments (
 payment_id text primary key,
 business_id uuid not null references public.businesses(id) on delete cascade,
 approved_at timestamptz not null,
 payload jsonb not null default '{}'::jsonb
);
alter table private.mercadopago_payments enable row level security;
revoke all on private.mercadopago_payments from public,anon,authenticated;
create or replace function public.apply_mercadopago_payment(p_payment_id text,p_business_id uuid,p_approved_at timestamptz,p_payload jsonb default '{}'::jsonb)
returns boolean language plpgsql security definer set search_path=public,private,pg_temp as $$
declare inserted_count integer;
begin
 if p_payment_id is null or p_payment_id='' or p_business_id is null then raise exception 'invalid payment reference'; end if;
 insert into private.mercadopago_payments(payment_id,business_id,approved_at,payload)
 values(p_payment_id,p_business_id,coalesce(p_approved_at,now()),coalesce(p_payload,'{}'::jsonb))
 on conflict(payment_id) do nothing;
 get diagnostics inserted_count=row_count;
 if inserted_count=0 then return false; end if;
 update public.subscriptions set status='active_paid',provider='mercadopago',updated_at=now() where business_id=p_business_id;
 if not found then raise exception 'subscription not found'; end if;
 return true;
end; $$;
revoke all on function public.apply_mercadopago_payment(text,uuid,timestamptz,jsonb) from public,anon,authenticated;
grant execute on function public.apply_mercadopago_payment(text,uuid,timestamptz,jsonb) to service_role;
