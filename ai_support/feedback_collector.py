import json,os,re
from pathlib import Path
from datetime import datetime,timezone
PATH=Path(os.getenv("FEEDBACK_PATH","/tmp/flextimix_feedback.jsonl"))
def collect_feedback(session_id,tenant_id,message_id,rating,comment=""):
 if rating not in {"thumbs_down","not_resolved"}: raise ValueError("rating inválido")
 def clean(s):
  s=re.sub(r"[\\w.+-]+@[\\w.-]+\\.[A-Za-z]{2,}","[EMAIL_REDACTED]",str(s)); s=re.sub(r"\\b\\d{11,}\\b","[NUMERO_REDACTED]",s); return s[:1000]
 PATH.parent.mkdir(parents=True,exist_ok=True); row={"created_at":datetime.now(timezone.utc).isoformat(),"session_id":clean(session_id),"tenant_id":clean(tenant_id),"message_id":clean(message_id),"rating":rating,"comment":clean(comment)}
 with PATH.open("a",encoding="utf-8") as f: f.write(json.dumps(row,ensure_ascii=False)+"\\n")
 return {"saved":True}
