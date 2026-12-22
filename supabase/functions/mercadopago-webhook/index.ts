import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

async function verifySignature(req: Request, dataId: string, secret: string): Promise<boolean> {
  const signature = req.headers.get("x-signature") || "";
  const requestId = req.headers.get("x-request-id") || "";
  const parts = Object.fromEntries(signature.split(",").map(v => v.trim().split("=", 2)));
  const ts = parts.ts, received = parts.v1;
  if (!ts || !received || !requestId || !dataId) return false;
  const manifest = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${ts};`;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(manifest)));
  const expected = Array.from(mac, b => b.toString(16).padStart(2, "0")).join("");
  if (expected.length !== received.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ received.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response("method_not_allowed", { status: 405 });
  const token = Deno.env.get("MP_ACCESS_TOKEN");
  const secret = Deno.env.get("MP_WEBHOOK_SECRET");
  if (!token || !secret) return Response.json({ error: "Webhook Mercado Pago não configurado." }, { status: 503 });
  const body = await req.json().catch(() => ({}));
  const paymentId = String(body?.data?.id || new URL(req.url).searchParams.get("data.id") || "");
  const type = String(body?.type || body?.topic || "");
  if (!paymentId || (type && !["payment", "payments"].includes(type))) return Response.json({ received: true, ignored: true });
  if (!await verifySignature(req, paymentId, secret)) return Response.json({ error: "invalid_signature" }, { status: 401 });

  const paymentResponse = await fetch("https://api.mercadopago.com/v1/payments/" + encodeURIComponent(paymentId), {
    headers: { Authorization: "Bearer " + token }
  });
  const payment = await paymentResponse.json();
  if (!paymentResponse.ok) return Response.json({ error: "payment_lookup_failed" }, { status: 502 });
  if (payment.status !== "approved") return Response.json({ received: true, status: payment.status });

  const businessId = String(payment.external_reference || payment.metadata?.business_id || "");
  const plan = String(payment.metadata?.plan || "");
  if (!businessId || !["essential", "pro"].includes(plan) || payment.currency_id !== "BRL") {
    return Response.json({ error: "invalid_payment_reference_plan_or_currency" }, { status: 400 });
  }
  if (payment.metadata?.business_id && String(payment.metadata.business_id) !== businessId) {
    return Response.json({ error: "business_reference_mismatch" }, { status: 400 });
  }
  const expectedAmount = plan === "pro" ? 39 : 19;
  if (Math.abs(Number(payment.transaction_amount) - expectedAmount) > 0.009) {
    return Response.json({ error: "payment_amount_mismatch" }, { status: 400 });
  }

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data, error } = await admin.rpc("apply_mercadopago_payment", {
    p_payment_id: String(payment.id),
    p_business_id: businessId,
    p_approved_at: payment.date_approved || new Date().toISOString(),
    p_payload: payment,
    p_plan: plan
  });
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ received: true, processed: data });
});