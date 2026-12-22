create table if not exists private.subscription_history (
  id bigint generated always as identity primary key,
  business_id uuid not null,
  subscription_id uuid,
  event_type text not null check (event_type in ('created','updated')),
  snapshot jsonb not null,
  recorded_at timestamptz not null default now()
);

create index if not exists subscription_history_business_recorded_idx
  on private.subscription_history (business_id, recorded_at desc, id desc);

revoke all on table private.subscription_history from public, anon, authenticated;

create or replace function public.keep_subscription_history()
returns trigger language plpgsql security definer
set search_path = public, private, pg_temp
as $$
begin
  insert into private.subscription_history (business_id, subscription_id, event_type, snapshot)
  values (new.business_id, new.id, case when tg_op = 'INSERT' then 'created' else 'updated' end, to_jsonb(new));
  return new;
end;
$$;

create or replace function public.prevent_subscription_deletion()
returns trigger language plpgsql security definer
set search_path = public, private, pg_temp
as $$
begin
  raise exception 'SUBSCRIPTION_DELETE_BLOCKED: a assinatura é protegida contra exclusão acidental. Use o fluxo de cancelamento.';
end;
$$;

drop trigger if exists subscriptions_keep_history on public.subscriptions;
create trigger subscriptions_keep_history after insert or update on public.subscriptions
for each row execute function public.keep_subscription_history();

drop trigger if exists subscriptions_prevent_delete on public.subscriptions;
create trigger subscriptions_prevent_delete before delete on public.subscriptions
for each row execute function public.prevent_subscription_deletion();

revoke all on function public.keep_subscription_history() from public, anon, authenticated;
revoke all on function public.prevent_subscription_deletion() from public, anon, authenticated;
