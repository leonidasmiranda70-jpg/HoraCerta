# Flextimix AI Support

Python 3.11+. Instale dependências com: pip install -r requirements.txt

Execução local: uvicorn ai_support.api:app --reload --port 8000

POST /suporte/chat recebe session_id, tenant_id e mensagem. POST /suporte/feedback recebe session_id, tenant_id, message_id, rating (thumbs_down ou not_resolved) e comentário opcional.

Configure OPENAI_API_KEY no ambiente do servidor. OPENAI_MODEL (padrão gpt-4o-mini), EMBEDDING_MODEL (padrão text-embedding-3-small) e CORS_ORIGINS também são configuráveis. Nunca coloque a chave no HTML.

Avaliação: python -m ai_support.eval_suite. Ingestão/embeddings: python -m ai_support.ingest.

A rota api/index.py exporta FastAPI para Vercel. /tmp e memória de processo são efêmeros em serverless: histórico, logs, feedback e cache podem desaparecer. Antes de produção, persistir logs/feedback/histórico em Supabase com isolamento por tenant. A suite mede guardrails e cobertura da base, não substitui avaliação humana de respostas geradas. Adicione proteção antiabuso/WAF antes de divulgar publicamente.
