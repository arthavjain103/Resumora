"""App factory.

`create_app()` keeps import-time work minimal (lazy heavy deps live in the
service modules) and lets tests build an isolated app. Run with:

    uvicorn app.main:app --reload --port 8000
"""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app import errors
from app.config import get_settings
from app.routes import build_api_router


def create_app() -> FastAPI:
    settings = get_settings()
    logging.basicConfig(level=settings.log_level, format="%(levelname)s %(name)s %(message)s")
    logger = logging.getLogger("resumora")

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        logger.info(
            "Resumora API starting (llm=%s model=%s max_file_mb=%s)",
            "on" if settings.llm_enabled else "off (heuristic fallback)",
            settings.groq_model,
            settings.max_file_mb,
        )
        yield

    app = FastAPI(title="Resumora API", version="1.0.0", lifespan=lifespan)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type"],
    )

    @app.exception_handler(errors.ApiError)
    async def api_error_handler(_request: Request, exc: errors.ApiError) -> JSONResponse:
        return JSONResponse(status_code=exc.status, content=exc.to_dict())

    @app.exception_handler(Exception)
    async def unhandled_handler(_request: Request, exc: Exception) -> JSONResponse:
        logger.exception("Unhandled error: %s", exc)
        err = errors.internal_error()
        return JSONResponse(status_code=err.status, content=err.to_dict())

    app.include_router(build_api_router())
    return app


app = create_app()
