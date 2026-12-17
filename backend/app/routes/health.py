"""GET /api/health — liveness probe (also reports whether LLM mode is on)."""

from fastapi import APIRouter

from app.config import get_settings
from app.schemas import HealthOut

router = APIRouter(tags=["health"])


@router.get("/api/health", response_model=HealthOut)
def health() -> HealthOut:
    return HealthOut(status="ok", llmEnabled=get_settings().llm_enabled)
