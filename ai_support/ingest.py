import json,os,sqlite3,hashlib,re
from pathlib import Path
from openai import OpenAI
ROOT=Path(__file__).resolve().parent
KB=ROOT/"knowledge_base.json"
CACHE=Path(os.getenv("EMBEDDING_CACHE_PATH","/tmp/flextimix_embeddings.sqlite3"))
MODEL=os.getenv("EMBEDDING_MODEL","text-embedding-3-small")
def load_chunks(max_chars=900):
 data=json.loads(KB.read_text(encoding="utf-8")); out=[]
 for item in data["policies"]:
  text=item["title"]+". "+item["content"]; buf=""
  for sentence in re.split(r"(?<=[.!?])\\s+",text):
   if buf and len(buf)+len(sentence)>max_chars: out.append({"id":item["id"],"title":item["title"],"topic":item["topic"],"text":buf}); buf=""
   buf=(buf+" "+sentence).strip()
  if buf: out.append({"id":item["id"],"title":item["title"],"topic":item["topic"],"text":buf})
 return out
def embed_texts(texts):
 CACHE.parent.mkdir(parents=True,exist_ok=True); db=sqlite3.connect(CACHE); db.execute("CREATE TABLE IF NOT EXISTS e(k TEXT PRIMARY KEY,v TEXT NOT NULL)")
 out=[None]*len(texts); pending=[]
 for i,t in enumerate(texts):
  k=hashlib.sha256((MODEL+"\\0"+t).encode()).hexdigest(); row=db.execute("SELECT v FROM e WHERE k=?",(k,)).fetchone()
  if row: out[i]=json.loads(row[0])
  else: pending.append((i,k,t))
 if pending:
  response=OpenAI().embeddings.create(model=MODEL,input=[x[2] for x in pending])
  for (i,k,_),v in zip(pending,response.data): out[i]=v.embedding; db.execute("INSERT OR REPLACE INTO e VALUES(?,?)",(k,json.dumps(v.embedding)))
 db.commit(); db.close(); return out
def build_index():
 chunks=load_chunks()
 if os.getenv("OPENAI_API_KEY"):
  return [{**c,"embedding":v} for c,v in zip(chunks,embed_texts([x["text"] for x in chunks]))]
 return chunks
if __name__=="__main__": print("Chunks:",len(build_index()))
