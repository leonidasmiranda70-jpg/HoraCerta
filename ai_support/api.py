import os,re,json,time,logging,asyncio
from pathlib import Path
from collections import defaultdict,deque
from threading import Lock
from fastapi import FastAPI,Request,HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel,Field
from .support_agent import get_agent
from .feedback_collector import collect_feedback
app=FastAPI(title="Flextimix Support AI",version="1.0.0")
origins=[x.strip() for x in os.getenv("CORS_ORIGINS","https://horacerta-leonidasmiranda70-3508.vercel.app").split(",") if x.strip()]
app.add_middleware(CORSMiddleware,allow_origins=origins,allow_methods=["GET","POST"],allow_headers=["Content-Type","Authorization"])
logging.basicConfig(level=logging.INFO); log=logging.getLogger("flextimix.support")
LOG=Path(os.getenv("CHAT_LOG_PATH","/tmp/flextimix_chat.jsonl")); rates=defaultdict(deque); lock=Lock()
class Chat(BaseModel): session_id:str=Field(min_length=8,max_length=100); tenant_id:str=Field(min_length=1,max_length=100); mensagem:str=Field(min_length=1,max_length=5000)
class Feedback(BaseModel): session_id:str=Field(min_length=8,max_length=100); tenant_id:str=Field(min_length=1,max_length=100); message_id:str=Field(min_length=1,max_length=100); rating:str; comment:str=Field(default="",max_length=1000)
def redact(s):
 s=re.sub(r"[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}","[EMAIL_REDACTED]",s); s=re.sub(r"(?i)(senha|password|token|authorization)\s*[:=]\s*\S+",r"\1=[REDACTED]",s); return s[:1200]
def limited(ip):
 now=time.time()
 with lock:
  q=rates[ip]
  while q and now-q[0]>60: q.popleft()
  if len(q)>=12: return False
  q.append(now); return True
def write(row):
 try:
  LOG.parent.mkdir(parents=True,exist_ok=True)
  with LOG.open("a",encoding="utf-8") as f: f.write(json.dumps(row,ensure_ascii=False)+"\n")
 except Exception: log.exception("log local indisponível")
@app.get("/api/health")
@app.get("/health")
async def health(): return {"status":"ok","provider_configured":bool(os.getenv("OPENAI_API_KEY"))}
@app.post("/api/suporte/chat")
@app.post("/suporte/chat")
async def chat(body:Chat,request:Request):
 ip=request.headers.get("x-forwarded-for",request.client.host if request.client else "unknown").split(",")[0].strip()
 if not limited(ip): raise HTTPException(429,"Limite temporário atingido; tente novamente em um minuto.")
 result=await asyncio.to_thread(get_agent().chat,body.session_id,body.tenant_id,body.mensagem.strip())
 write({"at":time.time(),"session_id":body.session_id,"tenant_id":body.tenant_id,"user":redact(body.mensagem),"assistant":redact(result["resposta"]),"handoff":result["handoff_humano"],"sources":result["fontes"]})
 return result
@app.post("/api/suporte/feedback")
@app.post("/suporte/feedback")
async def feedback(body:Feedback):
 try: return collect_feedback(body.session_id,body.tenant_id,body.message_id,body.rating,body.comment)
 except ValueError as e: raise HTTPException(422,str(e))
