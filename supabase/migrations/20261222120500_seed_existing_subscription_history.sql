insert into private.subscription_history (business_id, subscription_id, event_type, snapshot)
select s.business_id, s.id, 'created', to_jsonb(s)
from public.subscriptions s
where not exists (
  select 1 from private.subscription_history h
  where h.subscription_id = s.id
);
