"""POST /api/generate — upload validation, then hand off to the pipeline.

Validation order (cheap first, never buffer more than the limit in memory):
  extension -> MIME (when provided) -> streamed read with hard size cap
  -> empty check -> magic bytes (%PDF- within the first 1024 bytes).
The PDF parser then handles encryption/corruption/no-text cases.
"""

import logging

from fastapi import APIRouter, File, UploadFile

from app import errors
from app.config import get_settings
from app.pipeline import generate_portfolio
from app.schemas import PortfolioOut

logger = logging.getLogger(__name__)

router = APIRouter(tags=["generate"])

_CHUNK = 1024 * 1024  # 1 MiB streaming reads


async def _read_capped(file: UploadFile, max_bytes: int) -> bytes:
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await file.read(_CHUNK)
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            raise errors.file_too_large(get_settings().max_file_mb)
        chunks.append(chunk)
    return b"".join(chunks)


def _validate_upload(file: UploadFile, data: bytes) -> None:
    settings = get_settings()
    filename = (file.filename or "").lower()
    if not filename.endswith(".pdf"):
        raise errors.invalid_file_type("That doesn't look like a PDF. Please upload a .pdf file.")
    content_type = (file.content_type or "").lower()
    if content_type and content_type not in ("application/pdf", "application/x-pdf"):
        # Browsers sometimes send octet-stream for PDFs; magic bytes below are
        # authoritative, but an explicit non-PDF type is rejected fast.
        if content_type != "application/octet-stream":
            raise errors.invalid_file_type("That file type isn't supported. Please upload a PDF.")
    if not data:
        raise errors.empty_file()
    if b"%PDF-" not in data[:1024]:
        raise errors.invalid_file_type("This file isn't a valid PDF. Please try another resume file.")


@router.post(
    "/api/generate",
    response_model=PortfolioOut,
    responses={415: {"description": "Invalid file type"}, 413: {"description": "File too large"}, 422: {"description": "Unreadable / non-resume PDF"}, 429: {"description": "LLM rate limited"}, 502: {"description": "LLM error"}, 504: {"description": "LLM timeout"}},
)
async def generate(file: UploadFile = File(...)) -> PortfolioOut:
    settings = get_settings()
    logger.info("Generate requested: name=%s size=", file.filename)
    data = await _read_capped(file, settings.max_file_bytes)
    _validate_upload(file, data)
    logger.info("Generate accepted bytes=%d delegating to pipeline", len(data))
    return await generate_portfolio(data)
