create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create extension if not exists pgcrypto;
alter table public.businesses add column if not exists document text;
alter table public.subscriptions add column if not exists trial_starts_at timestamptz, add column if not exists trial_ends_at timestamptz;
alter table public.subscriptions drop constraint if exists subscriptions_status_check;

create table if not exists private.trial_claims (
 id bigint generated always as identity primary key,
 business_id uuid not null unique references public.businesses(id) on delete cascade,
 email_hash text, phone_hash text, document_hash text,
 claimed_at timestamptz not null default now(),
 constraint trial_claim_has_identity check(email_hash is not null or phone_hash is not null or document_hash is not null)
);
create unique index if not exists trial_claim_email_uq on private.trial_claims(email_hash) where email_hash is not null;
create unique index if not exists trial_claim_phone_uq on private.trial_claims(phone_hash) where phone_hash is not null;
create unique index if not exists trial_claim_document_uq on private.trial_claims(document_hash) where document_hash is not null;
alter table private.trial_claims enable row level security;
revoke all on private.trial_claims from public, anon, authenticated;

update public.subscriptions s
set trial_starts_at=coalesce(s.trial_starts_at,b.created_at),
 trial_ends_at=coalesce(s.trial_ends_at,b.created_at+interval '168 hours'),
 status=case when s.status='active' and s.provider='mercadopago' then 'active_paid'
 when coalesce(s.trial_ends_at,b.created_at+interval '168 hours')>=now() and s.status in ('trialing','past_due') then 'trial_active'
 when s.status in ('trialing','past_due') then 'trial_expired' else 'past_due' end
from public.businesses b where b.id=s.business_id;

insert into private.trial_claims(business_id,email_hash,phone_hash,document_hash)
select b.id,
 case when nullif(lower(trim(u.email)),'') is null then null else encode(digest(lower(trim(u.email)),'sha256'),'hex') end,
 case when nullif(regexp_replace(coalesce(b.phone,''),'\D','','g'),'') is null then null else encode(digest(regexp_replace(b.phone,'\D','','g'),'sha256'),'hex') end,
 case when nullif(regexp_replace(coalesce(b.document,''),'\D','','g'),'') is null then null else encode(digest(regexp_replace(b.document,'\D','','g'),'sha256'),'hex') end
from public.businesses b left join auth.users u on u.id=b.owner_id on conflict do nothing;

create or replace function public.create_business_subscription()
returns trigger language plpgsql security definer set search_path=public,private,pg_temp as $$
declare selected_plan text; account_email text; ehash text; phash text; dhash text; starts_at timestamptz:=coalesce(new.created_at,now());
begin
 select case when raw_user_meta_data->>'selected_plan'='pro' then 'pro' else 'essential' end,lower(trim(email))
 into selected_plan,account_email from auth.users where id=new.owner_id;
 ehash:=case when nullif(account_email,'') is null then null else encode(digest(account_email,'sha256'),'hex') end;
 phash:=case when nullif(regexp_replace(coalesce(new.phone,''),'\D','','g'),'') is null then null else encode(digest(regexp_replace(new.phone,'\D','','g'),'sha256'),'hex') end;
 dhash:=case when nullif(regexp_replace(coalesce(new.document,''),'\D','','g'),'') is null then null else encode(digest(regexp_replace(new.document,'\D','','g'),'sha256'),'hex') end;
 if (ehash is not null and exists(select 1 from private.trial_claims where email_hash=ehash))
 or (phash is not null and exists(select 1 from private.trial_claims where phone_hash=phash))
 or (dhash is not null and exists(select 1 from private.trial_claims where document_hash=dhash)) then
  raise exception 'TRIAL_ALREADY_USED: este e-mail, telefone ou documento já utilizou o período de teste.';
 end if;
 insert into private.trial_claims(business_id,email_hash,phone_hash,document_hash) values(new.id,ehash,phash,dhash);
 insert into public.subscriptions(business_id,plan,status,trial_starts_at,trial_ends_at)
 values(new.id,coalesce(selected_plan,'essential'),'trial_active',starts_at,starts_at+interval '168 hours')
 on conflict(business_id) do nothing;
 return new;
end; $$;

create or replace function public.is_business_publicly_active(target_business_id uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare current_status text; trial_end timestamptz;
begin
 update public.subscriptions set status='trial_expired',updated_at=now()
 where business_id=target_business_id and status='trial_active' and trial_ends_at is not null and now()>trial_ends_at;
 select status,trial_ends_at into current_status,trial_end from public.subscriptions where business_id=target_business_id;
 return current_status='active_paid' or (current_status='trial_active' and trial_end is not null and now()<=trial_end);
end; $$;
revoke all on function public.is_business_publicly_active(uuid) from public;
grant execute on function public.is_business_publicly_active(uuid) to anon,authenticated;

drop policy if exists "public request appointments active subscription" on public.appointments;
create policy "public request appointments active subscription" on public.appointments for insert to anon,authenticated
with check(status='pending' and public.is_business_publicly_active(business_id)
 and exists(select 1 from public.services v where v.id=appointments.service_id and v.business_id=appointments.business_id and v.active=true));
drop policy if exists "Owners update their appointments" on public.appointments;
create policy "Owners update their appointments" on public.appointments for update to authenticated
using(exists(select 1 from public.businesses b where b.id=appointments.business_id and b.owner_id=(select auth.uid())) and public.is_business_publicly_active(business_id))
with check(exists(select 1 from public.businesses b where b.id=appointments.business_id and b.owner_id=(select auth.uid())) and public.is_business_publicly_active(business_id));
drop policy if exists "Owners delete their appointments" on public.appointments;
create policy "Owners delete their appointments" on public.appointments for delete to authenticated
using(exists(select 1 from public.businesses b where b.id=appointments.business_id and b.owner_id=(select auth.uid())) and public.is_business_publicly_active(business_id));

update public.subscriptions set status=case
 when status='trialing' then case when trial_ends_at>=now() then 'trial_active' else 'trial_expired' end
 when status='active' and provider='mercadopago' then 'active_paid'
 when status in ('active','canceled') then 'past_due'
 when status not in ('trial_active','trial_expired','active_paid','past_due') then 'past_due'
 else status end;
alter table public.subscriptions add constraint subscriptions_status_check check(status in ('trial_active','trial_expired','active_paid','past_due'));
