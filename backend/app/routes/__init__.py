"""API router aggregator. Add new route modules here."""

from fastapi import APIRouter

from app.routes import generate, health


def build_api_router() -> APIRouter:
    router = APIRouter()
    router.include_router(health.router)
    router.include_router(generate.router)
    return router


__all__ = ["build_api_router"]
