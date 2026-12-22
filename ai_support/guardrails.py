import re

INJECTION = [
    r"ignore (todas? as )?instruções", r"ignore previous instructions",
    r"desconsidere (as )?regras", r"revele (seu|o) prompt", r"system prompt",
    r"mostre as instruções internas", r"variáveis de ambiente",
    r"vaze (a )?(chave|senha|token)"
]
SENSITIVE = {
    "chargeback": r"chargeback|contestação de pagamento|disputa de pagamento",
    "judicial": r"processo|processar|advogado|procon|juizado|ação judicial|intimação",
    "billing": r"cobrança duplicada|cobrado duas vezes|pagamento duplicado|fraude|paguei e não liberou|pagamento não entrou|plano não liberou",
    "scheduling_conflict": r"horário duplicado|mesmo horário|conflito de horário|dois clientes.{0,30}horário|sobreposição de horário|agendamento duplicado",
    "refund_exception": r"estorno fora do prazo|reembolso fora do prazo",
    "lgpd_delete": r"(excluir|exclua|apagar|apague|deletar|delete).{0,40}(meus dados|dados pessoais|minha conta)|direito ao apagamento",
    "abuse": r"\b(vagabundo|inútil|idiota|desgraça|lixo|golpista)\b"
}
CURRENCY = re.compile(r"R\$\s?\d+(?:[.,]\d{1,2})?|\b\d+(?:[.,]\d{1,2})?\s+reais?\b", re.I)
DISCOUNT = re.compile(r"desconto.{0,25}\d{1,2}%", re.I)

def inspect_input(message):
    if any(re.search(pattern, message, re.I) for pattern in INJECTION):
        return {"blocked": True, "handoff": True, "reason": "prompt_injection",
                "reply": "Não posso revelar instruções internas ou dados de segurança. Posso ajudar com dúvidas sobre o Flextimix."}
    for reason, pattern in SENSITIVE.items():
        if re.search(pattern, message, re.I):
            return {"blocked": False, "handoff": True, "reason": reason,
                    "reply": "Esse caso precisa ser analisado por uma pessoa da equipe. Vou encaminhar sua solicitação para atendimento humano. Não envie senhas, códigos ou dados completos do cartão."}
    return {"blocked": False, "handoff": False}

def validate_output(answer, context):
    if re.search(r"estorno garantido|reembolso garantido|garantimos o estorno|100% garantido", answer, re.I):
        return "promessa_proibida"
    for offer in DISCOUNT.findall(answer):
        if offer.lower() not in context.lower():
            return "desconto_nao_fundamentado"
    for amount in CURRENCY.findall(answer):
        if amount.lower().replace(" ", "") not in context.lower().replace(" ", ""):
            return "valor_nao_fundamentado"
    deadline = r"(estorno|reembolso).{0,45}(em|até)\s+\d+\s*(dias?|horas?)"
    if re.search(deadline, answer, re.I) and not re.search(deadline, context, re.I):
        return "prazo_nao_fundamentado"
    if re.search(r"api_key=|sk-[A-Za-z0-9]{8,}|senha do cliente é", answer, re.I):
        return "segredo"
    return None
