"""Application settings.

Values come from environment variables (or a local .env file when running
from backend/). `get_settings` is lru_cached so the settings object is built
once and shared — import it anywhere instead of re-reading the environment.
"""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # Groq (LLM structuring). Empty key = offline heuristic mode.
    groq_api_key: str = ""
    groq_model: str = "llama-3.3-70b-versatile"
    llm_timeout_seconds: float = 30.0
    # Cap how much resume text we pay to send to the LLM.
    max_llm_chars: int = 12_000

    # Upload limits
    max_file_mb: float = 5.0

    # Comma-separated allowed CORS origins.
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    log_level: str = "INFO"

    @property
    def max_file_bytes(self) -> int:
        return int(self.max_file_mb * 1024 * 1024)

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def llm_enabled(self) -> bool:
        return bool(self.groq_api_key.strip())


@lru_cache
def get_settings() -> Settings:
    return Settings()
