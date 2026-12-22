from pathlib import Path
from fastapi.responses import FileResponse
from fastapi import HTTPException
from ai_support.api import app

ROOT = Path(__file__).resolve().parent

@app.get("/", include_in_schema=False)
async def home():
    return FileResponse(ROOT / "index.html")

@app.get("/{full_path:path}", include_in_schema=False)
async def spa_fallback(full_path: str):
    if full_path.startswith("api/"):
        raise HTTPException(status_code=404, detail="Endpoint não encontrado")
    return FileResponse(ROOT / "index.html")
