create or replace function public.apply_mercadopago_payment(
 p_payment_id text,p_business_id uuid,p_approved_at timestamptz,p_payload jsonb default '{}'::jsonb
) returns boolean language plpgsql security definer set search_path=public,private,pg_temp as $$
declare inserted_count integer; paid_at timestamptz:=coalesce(p_approved_at,now());
begin
 if p_payment_id is null or p_payment_id='' or p_business_id is null then raise exception 'invalid payment reference'; end if;
 insert into private.mercadopago_payments(payment_id,business_id,approved_at,payload)
 values(p_payment_id,p_business_id,paid_at,coalesce(p_payload,'{}'::jsonb))
 on conflict(payment_id) do nothing;
 get diagnostics inserted_count=row_count;
 if inserted_count=0 then return false; end if;
 update public.subscriptions set status='active_paid',provider='mercadopago',
   current_period_start=paid_at,current_period_end=paid_at+interval '1 month',updated_at=now()
 where business_id=p_business_id;
 if not found then raise exception 'subscription not found'; end if;
 return true;
end; $$;
revoke all on function public.apply_mercadopago_payment(text,uuid,timestamptz,jsonb) from public,anon,authenticated;
grant execute on function public.apply_mercadopago_payment(text,uuid,timestamptz,jsonb) to service_role;
create or replace function public.is_business_publicly_active(target_business_id uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare current_status text; trial_end timestamptz; paid_end timestamptz;
begin
 update public.subscriptions set status='trial_expired',updated_at=now()
 where business_id=target_business_id and status='trial_active' and trial_ends_at is not null and now()>trial_ends_at;
 update public.subscriptions set status='past_due',updated_at=now()
 where business_id=target_business_id and status='active_paid' and current_period_end is not null and now()>current_period_end;
 select status,trial_ends_at,current_period_end into current_status,trial_end,paid_end
 from public.subscriptions where business_id=target_business_id;
 return (current_status='active_paid' and paid_end is not null and now()<=paid_end)
   or (current_status='trial_active' and trial_end is not null and now()<=trial_end);
end; $$;
revoke all on function public.is_business_publicly_active(uuid) from public;
grant execute on function public.is_business_publicly_active(uuid) to anon,authenticated;
