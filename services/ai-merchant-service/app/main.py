import os
from pathlib import Path
from typing import List, Optional

import chromadb
import httpx
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parent.parent
ENV_FILE = BASE_DIR / ".env"


def _load_env_file(path: Path) -> None:
    """Tu nap bien tu file .env neu chua co trong moi truong."""
    if not path.is_file():
        return
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


_load_env_file(ENV_FILE)

app = FastAPI(title="Cronks AI Merchant Service", version="0.3.0")

# Cau hinh co ban
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()
GEMINI_URL = (
    f"https://generativelanguage.googleapis.com/v1beta/models/"
    f"{GEMINI_MODEL}:generateContent"
)
GEMINI_EMBED_MODEL = os.getenv("GEMINI_EMBED_MODEL", "gemini-embedding-001").strip()
GEMINI_EMBED_URL = (
    f"https://generativelanguage.googleapis.com/v1beta/models/"
    f"{GEMINI_EMBED_MODEL}:embedContent"
)
CHROMA_DIR = BASE_DIR / "chroma_db"

chroma_client = chromadb.PersistentClient(path=str(CHROMA_DIR))
collection = chroma_client.get_or_create_collection(name="cronks_rag_docs_v2")


# Schemas
class PriceRequest(BaseModel):
    crop_name: str = Field(..., example="strawberry")
    base_price: float = Field(..., gt=0, example=50000)
    supply_qty: int = Field(..., ge=0, example=80)
    demand_qty: int = Field(..., ge=0, example=120)
    freshness_score: float = Field(1.0, ge=0.5, le=1.2, example=1.05)


class RagDocument(BaseModel):
    doc_id: str = Field(..., example="doc-1")
    text: str = Field(..., example="Dau tay Da Lat hop nhiet do 15-25C, do am dat 60-70%.")
    source: Optional[str] = Field("internal-note", example="crop-guide")


class ChatRequest(BaseModel):
    question: str = Field(..., example="Tai sao gia dau tay hom nay tang?")
    top_k: int = Field(3, ge=1, le=10)


class CropAdviceRequest(BaseModel):
    soil_moisture: Optional[float] = Field(None, ge=0, le=100, example=65.0)
    temperature: Optional[float] = Field(None, example=24.5)
    humidity: Optional[float] = Field(None, ge=0, le=100, example=75.0)
    light_lux: Optional[float] = Field(None, ge=0, example=12000)
    season: Optional[str] = Field(None, example="mua mua")
    location: Optional[str] = Field(None, example="Da Lat")
    note: Optional[str] = Field(None, example="Dat thoat nuoc tot")
    top_k: int = Field(3, ge=1, le=10)


# Helpers
async def _get_embedding(text: str) -> List[float]:
    if not GEMINI_API_KEY:
        raise HTTPException(
            status_code=500,
            detail="Thieu bien moi truong GEMINI_API_KEY trong .env hoac he thong.",
        )
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                GEMINI_EMBED_URL,
                headers={"x-goog-api-key": GEMINI_API_KEY},
                json={
                    "model": f"models/{GEMINI_EMBED_MODEL}",
                    "content": {"parts": [{"text": text}]},
                    "output_dimensionality": 768,
                },
            )
            resp.raise_for_status()
            data = resp.json()
            values = data.get("embedding", {}).get("values")
            if not values:
                raise HTTPException(
                    status_code=502,
                    detail="Gemini Embedding API khong tra ve vector embedding.",
                )
            return values
    except httpx.HTTPStatusError as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Gemini Embedding loi HTTP {exc.response.status_code}: {exc.response.text}",
        )
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Khong ket noi duoc Gemini Embedding API: {exc}",
        )


async def _generate_text(prompt: str, empty_msg: str) -> str:
    if not GEMINI_API_KEY:
        raise HTTPException(
            status_code=500,
            detail="Thieu bien moi truong GEMINI_API_KEY trong .env hoac he thong.",
        )
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                GEMINI_URL,
                headers={"x-goog-api-key": GEMINI_API_KEY},
                json={"contents": [{"parts": [{"text": prompt}]}]},
            )
            resp.raise_for_status()
            data = resp.json()
    except httpx.HTTPStatusError as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Gemini API loi HTTP {exc.response.status_code}: {exc.response.text}",
        )
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Khong ket noi duoc Gemini API: {exc}",
        )

    candidates = data.get("candidates") or []
    parts = (candidates[0].get("content", {}).get("parts") or []) if candidates else []
    text = parts[0].get("text", "") if parts else ""
    if not text:
        raise HTTPException(status_code=502, detail=empty_msg)
    return text


# Endpoints
@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "service": "ai-merchant-service",
        "gemini_model": GEMINI_MODEL,
        "embedding_model": GEMINI_EMBED_MODEL,
        "gemini_configured": bool(GEMINI_API_KEY),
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
async def ingest_documents(docs: List[RagDocument]):
    if not docs:
        return {"ingested": 0, "total_docs": collection.count()}

    embeddings = [await _get_embedding(d.text) for d in docs]
    collection.upsert(
        ids=[d.doc_id for d in docs],
        documents=[d.text for d in docs],
        embeddings=embeddings,
        metadatas=[{"source": d.source or "internal-note"} for d in docs],
    )
    return {
        "ingested": len(docs),
        "embedding_model": GEMINI_EMBED_MODEL,
        "total_docs": collection.count(),
    }


@app.post("/chat")
async def chat_with_merchant(req: ChatRequest):
    query_vec = await _get_embedding(req.question)
    results = collection.query(query_embeddings=[query_vec], n_results=req.top_k)
    docs = results.get("documents", [[]])[0]
    context = "\n".join(f"- {d}" for d in docs) if docs else "Khong co du lieu RAG."

    prompt = (
        "Ban la AI Merchant cho du an nong trai Cronks. "
        "Tra loi ngan gon bang tieng Viet dua tren ngu canh sau:\n"
        f"{context}\n\n"
        f"Cau hoi: {req.question}"
    )
    answer = await _generate_text(prompt, "Gemini API khong tra ve noi dung phan hoi.")
    return {"answer": answer, "sources_used": len(docs)}


@app.post("/crop/advice")
async def suggest_crop(req: CropAdviceRequest):
    conditions = (
        f"Do am dat: {req.soil_moisture}%, "
        f"Nhiet do: {req.temperature} C, "
        f"Do am khong khi: {req.humidity}%, "
        f"Anh sang: {req.light_lux} lux, "
        f"Mua: {req.season}, "
        f"Khu vuc: {req.location}, "
        f"Ghi chu: {req.note}"
    )

    query_vec = await _get_embedding(f"goi y giong cay phu hop voi {conditions}")
    results = collection.query(query_embeddings=[query_vec], n_results=req.top_k)
    docs = results.get("documents", [[]])[0]
    context = "\n".join(f"- {d}" for d in docs) if docs else "Khong co du lieu RAG."

    prompt = (
        "Ban la AI Merchant cho du an nong trai Cronks. "
        "Dua tren ngu canh nong nghiep va dieu kien cam bien duoi day, "
        "hay goi y 2-3 giong cay phu hop nhat kem ly do ngan gon bang tieng Viet:\n"
        f"Ngu canh:\n{context}\n\n"
        f"Dieu kien hien tai:\n{conditions}"
    )
    advice = await _generate_text(prompt, "Gemini API khong tra ve noi dung goi y.")
    return {"advice": advice, "sources_used": len(docs)}