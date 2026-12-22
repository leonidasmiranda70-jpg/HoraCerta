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
 update public.businesses set document=null where id=new.id and document is not null;
 insert into public.subscriptions(business_id,plan,status,trial_starts_at,trial_ends_at)
 values(new.id,coalesce(selected_plan,'essential'),'trial_active',starts_at,starts_at+interval '168 hours')
 on conflict(business_id) do nothing;
 return new;
end; $$;
