# Configuração do Mercado Pago

O checkout e o webhook já estão implantados no Supabase. Para habilitar pagamentos reais, configure os secrets das Edge Functions no Supabase Dashboard:

- `MP_ACCESS_TOKEN`: Access Token de produção da aplicação Mercado Pago.
- `MP_WEBHOOK_SECRET`: chave secreta de assinatura do webhook configurada no painel Mercado Pago.

Webhook URL: `https://llnuajjcoaqzkcsrzaaz.supabase.co/functions/v1/mercadopago-webhook`

Evento: pagamentos (`payment`). A função valida a assinatura HMAC, consulta o pagamento diretamente na API do Mercado Pago, exige status `approved`, moeda BRL e valor do plano (R$ 19 ou R$ 39), e chama uma função SQL transacional idempotente. Reenvios do mesmo pagamento não reativam novamente nem duplicam processamento.

O checkout atual cobra um mês por vez. Renovação recorrente automática não está habilitada nesta implementação.
