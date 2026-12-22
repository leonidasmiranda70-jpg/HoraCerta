import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return Response.json({ error: "method_not_allowed" }, { status: 405, headers: cors });

  const token = Deno.env.get("MP_ACCESS_TOKEN");
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  if (!token) return Response.json({ error: "Mercado Pago ainda não foi configurado no servidor (MP_ACCESS_TOKEN)." }, { status: 503, headers: cors });

  const auth = req.headers.get("Authorization") || "";
  const sbUser = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
  const { data: { user }, error: userError } = await sbUser.auth.getUser();
  if (userError || !user) return Response.json({ error: "Sessão inválida." }, { status: 401, headers: cors });

  const sbAdmin = createClient(supabaseUrl, serviceKey);
  const { data: business, error: businessError } = await sbAdmin.from("businesses").select("id,name").eq("owner_id", user.id).maybeSingle();
  if (businessError || !business) return Response.json({ error: "Negócio não encontrado." }, { status: 404, headers: cors });

  const body = await req.json().catch(() => ({}));
  if (!["essential", "pro"].includes(body?.plan)) {
    return Response.json({ error: "Plano inválido. Escolha Essencial ou Profissional." }, { status: 400, headers: cors });
  }
  const plan = body.plan as "essential" | "pro";
  const amount = plan === "pro" ? 39 : 19;
  const base = req.headers.get("origin") || "https://horacerta-eight.vercel.app";

  const preference = {
    items: [{
      id: "flextimix-" + plan,
      title: "Flextimix — Plano " + (plan === "pro" ? "Profissional" : "Essencial") + " (1 mês)",
      quantity: 1,
      currency_id: "BRL",
      unit_price: amount
    }],
    external_reference: business.id,
    metadata: { business_id: business.id, plan, owner_id: user.id },
    notification_url: supabaseUrl + "/functions/v1/mercadopago-webhook",
    back_urls: {
      success: base + "/app/assinatura?pagamento=retorno",
      pending: base + "/app/assinatura?pagamento=pendente",
      failure: base + "/app/assinatura?pagamento=falhou"
    },
    auto_return: "approved"
  };

  const response = await fetch("https://api.mercadopago.com/checkout/preferences", {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify(preference)
  });
  const result = await response.json();
  if (!response.ok) return Response.json({ error: "Não foi possível criar o pagamento.", details: result }, { status: 502, headers: cors });
  return Response.json({ init_point: result.init_point }, { headers: cors });
});