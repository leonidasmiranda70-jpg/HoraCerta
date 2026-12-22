import math,re,os
from .ingest import load_chunks,embed_texts
STOP={"para","com","uma","que","como","qual","quais","dos","das","por","isso","está","meu","minha","não","tem"}
def toks(s): return {w for w in re.findall(r"[a-z0-9áéíóúâêôãõç]+",s.lower()) if len(w)>2 and w not in STOP}
def cosine(a,b):
 dot=sum(x*y for x,y in zip(a,b)); na=math.sqrt(sum(x*x for x in a)); nb=math.sqrt(sum(y*y for y in b)); return dot/(na*nb) if na and nb else 0
class Retriever:
 def __init__(self): self.chunks=load_chunks(); self.vectors=None
 def search(self,q,k=4):
  if self.vectors is None and os.getenv("OPENAI_API_KEY"):
   try: self.vectors=embed_texts([c["text"] for c in self.chunks])
   except Exception: self.vectors=None
  if self.vectors:
   try:
    qv=embed_texts([q])[0]; rows=sorted(zip(self.chunks,self.vectors),key=lambda x:cosine(qv,x[1]),reverse=True)
    return [{**c,"score":cosine(qv,v)} for c,v in rows[:k] if cosine(qv,v)>.12]
   except Exception: pass
  qt=toks(q); rows=[]
  for c in self.chunks:
   corpus=toks(c["title"]+" "+c["topic"]+" "+c["text"]); score=len(qt&corpus)/max(1,len(qt))
   if score: rows.append({**c,"score":score})
  return sorted(rows,key=lambda x:x["score"],reverse=True)[:k]
