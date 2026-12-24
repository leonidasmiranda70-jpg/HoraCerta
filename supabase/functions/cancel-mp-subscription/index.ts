import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return Response.json({ error: "method_not_allowed" }, { status: 405, headers: cors });

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const auth = req.headers.get("Authorization") || "";
  const sbUser = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: auth } }
  });
  const { data: { user }, error: authError } = await sbUser.auth.getUser();
  if (authError || !user) return Response.json({ error: "Sua sessão expirou. Entre novamente." }, { status: 401, headers: cors });

  const admin = createClient(supabaseUrl, serviceKey);
  const { data: business, error: businessError } = await admin
    .from("businesses").select("id").eq("owner_id", user.id).maybeSingle();
  if (businessError || !business) return Response.json({ error: "Negócio não encontrado." }, { status: 404, headers: cors });

  const { data: sub, error: subError } = await admin
    .from("subscriptions")
    .select("provider_subscription_id,provider_subscription_status,pending_plan,status,current_period_end")
    .eq("business_id", business.id).maybeSingle();
  if (subError || !sub) return Response.json({ error: "Assinatura não encontrada." }, { status: 404, headers: cors });

  // Cancelar um teste grátis encerra o acesso imediatamente; não é cancelamento de renovação paga.
  if (sub.status === "trial_active") {
    if (sub.provider_subscription_id && sub.provider_subscription_status !== "cancelled") {
      const token = Deno.env.get("MP_ACCESS_TOKEN");
      if (!token) return Response.json({ error: "Mercado Pago não está configurado no servidor. O teste continua ativo até a confirmação do cancelamento." }, { status: 503, headers: cors });
      const response = await fetch("https://api.mercadopago.com/preapproval/" + encodeURIComponent(sub.provider_subscription_id), {
        method: "PUT",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ status: "cancelled" })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || String(result.status || "").toLowerCase() !== "cancelled") {
        return Response.json({ error: "Não foi possível encerrar o teste no Mercado Pago. O acesso não foi alterado.", details: result }, { status: 502, headers: cors });
      }
    }

    const trialUpdate: Record<string, unknown> = {
      status: "trial_expired",
      trial_ends_at: new Date().toISOString(),
      pending_plan: null,
      provider_next_payment_at: null,
      updated_at: new Date().toISOString()
    };
    if (sub.provider_subscription_id) trialUpdate.provider_subscription_status = "cancelled";
    const { error: updateError } = await admin.from("subscriptions")
      .update(trialUpdate).eq("business_id", business.id).eq("status", "trial_active");
    if (updateError) return Response.json({ error: "Não foi possível encerrar o teste no Flextimix. Entre em contato com o suporte." }, { status: 500, headers: cors });
    return Response.json({ ok: true, ended_trial: true }, { headers: cors });
  }

  if (!sub.provider_subscription_id) {
    return Response.json({ error: "Não há uma assinatura recorrente do Mercado Pago para cancelar." }, { status: 409, headers: cors });
  }
  if (sub.provider_subscription_status === "cancelled") {
    return Response.json({ ok: true, already_cancelled: true, access_until: sub.current_period_end }, { headers: cors });
  }

  const token = Deno.env.get("MP_ACCESS_TOKEN");
  if (!token) return Response.json({ error: "Mercado Pago não está configurado no servidor." }, { status: 503, headers: cors });
  const response = await fetch("https://api.mercadopago.com/preapproval/" + encodeURIComponent(sub.provider_subscription_id), {
    method: "PUT",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ status: "cancelled" })
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || String(result.status || "").toLowerCase() !== "cancelled") {
    return Response.json({ error: "O Mercado Pago não confirmou o cancelamento. Nenhuma alteração foi feita no Flextimix.", details: result }, { status: 502, headers: cors });
  }

  const { error: updateError } = await admin.from("subscriptions").update({
    provider_subscription_status: "cancelled",
    pending_plan: null,
    provider_next_payment_at: null,
    updated_at: new Date().toISOString()
  }).eq("business_id", business.id);
  if (updateError) return Response.json({ error: "O Mercado Pago cancelou a renovação, mas não foi possível atualizar o painel. Entre em contato com o suporte." }, { status: 500, headers: cors });

  return Response.json({
    ok: true,
    access_until: sub.current_period_end || null,
    cancelled_pending: sub.provider_subscription_status === "pending"
  }, { headers: cors });
});
