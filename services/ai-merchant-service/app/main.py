from pathlib import Path
from typing import List, Optional

import chromadb
import httpx
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

app = FastAPI(title="Cronks AI Merchant Service", version="0.1.0")

#  Cau hinh co ban 
OLLAMA_URL = "http://127.0.0.1:11434/api/generate"
OLLAMA_MODEL = "qwen2.5:3b"
CHROMA_DIR = Path(__file__).resolve().parent.parent / "chroma_db"

chroma_client = chromadb.PersistentClient(path=str(CHROMA_DIR))
collection = chroma_client.get_or_create_collection(name="cronks_rag_docs")


# Schemas 
class PriceRequest(BaseModel):
    crop_name: str = Field(..., example="strawberry")
    base_price: float = Field(..., gt=0, example=50000)
    supply_qty: int = Field(..., ge=0, example=80)
    demand_qty: int = Field(..., ge=0, example=120)
    freshness_score: float = Field(1.0, ge=0.5, le=1.2, example=1.05)


class RagDocument(BaseModel):
    doc_id: str = Field(..., example="doc-1")
    text: str = Field(..., example="Dau tay Da Lat co gia nen 50,000 VND/kg.")
    source: Optional[str] = Field("internal-note", example="market-guide")


class ChatRequest(BaseModel):
    question: str = Field(..., example="Tai sao gia dau tay hom nay tang?")
    top_k: int = Field(3, ge=1, le=10)


#  Endpoints 
@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "service": "ai-merchant-service",
        "ollama_model": OLLAMA_MODEL,
        "chroma_count": collection.count(),
    }


@app.post("/pricing/suggest")
def suggest_price(req: PriceRequest):
    """Cong thuc dinh gia dong: P = P_base * demand_factor * freshness_score."""
    ratio = (req.demand_qty + 1) / (req.supply_qty + 1)
    demand_factor = max(0.7, min(1.5, ratio))
    suggested = round(req.base_price * demand_factor * req.freshness_score, -2)
    return {
        "crop_name": req.crop_name,
        "base_price": req.base_price,
        "demand_factor": round(demand_factor, 3),
        "freshness_score": req.freshness_score,
        "suggested_price": suggested,
    }


@app.post("/rag/ingest")
def ingest_documents(docs: List[RagDocument]):
    collection.upsert(
        ids=[d.doc_id for d in docs],
        documents=[d.text for d in docs],
        metadatas=[{"source": d.source or "internal-note"} for d in docs],
    )
    return {"ingested": len(docs), "total_docs": collection.count()}


@app.post("/chat")
async def chat_with_merchant(req: ChatRequest):
    results = collection.query(query_texts=[req.question], n_results=req.top_k)
    docs = results.get("documents", [[]])[0]
    context = "\n".join(f"- {d}" for d in docs) if docs else "Khong co du lieu RAG."

    prompt = (
        "Ban la AI Merchant cho du an nong trai Cronks. "
        "Tra loi ngan gon bang tieng Viet dua tren ngu canh sau:\n"
        f"{context}\n\n"
        f"Cau hoi: {req.question}"
    )

    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(
                OLLAMA_URL,
                json={"model": OLLAMA_MODEL, "prompt": prompt, "stream": False},
            )
            resp.raise_for_status()
            answer = resp.json().get("response", "")
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail=f"Khong ket noi duoc Ollama: {exc}")

    return {"answer": answer, "sources_used": len(docs)}