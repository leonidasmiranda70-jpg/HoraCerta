# HoraCerta — modelo SaaS e integração de cobrança

## Modelo de dados

- `users`: perfil associado ao usuário autenticado do Supabase Auth.
- `businesses`: um negócio por proprietário no fluxo atual; `slug` é único.
- `subscriptions`: uma assinatura por negócio, com `plan` = `essential | pro` e `status` = `trialing | active | past_due | canceled`.
- `services`: `duration_minutes`, `price_cents`, `active` e vínculo ao negócio.
- `appointments`: `business_id`, `service_id`, `appointment_date`, `appointment_time` e `status` = `pending | confirmed | canceled | done`.

## Regra de conflito de horário

O índice parcial `appointments_unique_active_slot` impede dois pedidos no mesmo negócio, data e horário quando os registros estão em `pending` ou `confirmed`. Cancelados e concluídos não bloqueiam um novo horário.

## Webhook de cobrança recorrente

Ponto de integração: Edge Function do Supabase, por exemplo `billing-webhook`, chamada pelo Stripe, Mercado Pago ou Asaas. O webhook deve:

1. Validar assinatura/autenticidade do evento do provedor.
2. Resolver o negócio por `provider_subscription_id` (ou metadado imutável `business_id`).
3. Atualizar a linha de `public.subscriptions` usando credencial de servidor (service role), nunca a chave pública do navegador.
4. Mapear pagamento confirmado/assinatura vigente para `active`; cobrança em atraso para `past_due`; cancelamento/expiração para `canceled`.
5. Registrar idempotência pelo ID do evento do provedor para não processar o mesmo evento duas vezes.

A política pública consulta `is_business_publicly_active(business_id)`; somente `trialing` e `active` liberam a página e a criação de solicitações. O onboarding cria a assinatura em `past_due`, até o provedor confirmar a cobrança. O checkout e o webhook do provedor ainda precisam ser conectados; não existe cobrança real nesta implantação.

## Tipos de domínio (TypeScript)

```ts
export type Plan = "essential" | "pro";
export type SubscriptionStatus = "trialing" | "active" | "past_due" | "canceled";
export type AppointmentStatus = "pending" | "confirmed" | "canceled" | "done";

export interface UserProfile {
  id: string;
  email: string | null;
  full_name: string | null;
}

export interface Business {
  id: string;
  owner_id: string;
  name: string;
  slug: string;
  category: string;
  phone: string | null;
}

export interface Subscription {
  id: string;
  business_id: string;
  plan: Plan;
  status: SubscriptionStatus;
  provider: "stripe" | "mercadopago" | "asaas" | null;
  provider_customer_id: string | null;
  provider_subscription_id: string | null;
  current_period_start: string | null;
  current_period_end: string | null;
}

export interface Service {
  id: string;
  business_id: string;
  name: string;
  duration_minutes: number;
  price_cents: number;
  active: boolean;
}

export interface Appointment {
  id: string;
  business_id: string;
  service_id: string;
  customer_name: string;
  customer_phone: string;
  appointment_date: string;
  appointment_time: string;
  status: AppointmentStatus;
}
```
