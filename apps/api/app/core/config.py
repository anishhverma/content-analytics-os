"""Application configuration.

All settings come from environment variables, validated via pydantic-settings.
Never read os.environ directly anywhere else in the codebase — import `settings`
from this module instead.
"""

from __future__ import annotations

from functools import lru_cache
from typing import Literal

from pydantic import Field, PostgresDsn, RedisDsn, computed_field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Top-level settings. Values come from environment, with `.env` as fallback."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # ---- Core ------------------------------------------------------------
    environment: Literal["development", "staging", "production"] = "development"
    debug: bool = False
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"
    secret_key: str = Field(
        default="dev-secret-key-replace-in-production-32-bytes-min",
        min_length=32,
    )

    # ---- Database --------------------------------------------------------
    database_url: PostgresDsn = Field(
        default="postgresql+asyncpg://postgres:postgres@localhost:5432/content_analytics",  # type: ignore[arg-type]
    )

    # ---- Redis -----------------------------------------------------------
    redis_url: RedisDsn = Field(default="redis://localhost:6379/0")  # type: ignore[arg-type]
    celery_broker_url: RedisDsn = Field(default="redis://localhost:6379/1")  # type: ignore[arg-type]
    celery_result_backend: RedisDsn = Field(default="redis://localhost:6379/2")  # type: ignore[arg-type]

    # ---- Supabase (Phase 3) ---------------------------------------------
    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""
    supabase_jwt_secret: str = ""

    # ---- Encryption (Phase 4) -------------------------------------------
    encryption_key: str = ""

    # ---- YouTube (Phase 4) ----------------------------------------------
    google_oauth_client_id: str = ""
    google_oauth_client_secret: str = ""
    google_oauth_redirect_uri: str = "http://localhost:8000/v1/integrations/youtube/callback"
    youtube_daily_quota: int = 10_000

    # ---- Meta / Instagram (Phase 5) -------------------------------------
    meta_app_id: str = ""
    meta_app_secret: str = ""
    meta_oauth_redirect_uri: str = "http://localhost:8000/v1/integrations/instagram/callback"
    meta_api_version: str = "v21.0"

    # ---- Anthropic (Phase 13) -------------------------------------------
    anthropic_api_key: str = ""
    anthropic_model: str = "claude-sonnet-4-6"

    # ---- Sentry (Phase 16) ----------------------------------------------
    sentry_dsn: str = ""
    sentry_environment: str = "development"

    # ---- CORS ------------------------------------------------------------
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    # ---- Web app URL -----------------------------------------------------
    web_app_url: str = "http://localhost:3000"

    # ----- Validators -----------------------------------------------------
    @field_validator("cors_origins")
    @classmethod
    def _strip_cors(cls, v: str) -> str:
        return ",".join(o.strip() for o in v.split(",") if o.strip())

    @computed_field  # type: ignore[prop-decorator]
    @property
    def cors_origin_list(self) -> list[str]:
        return [o for o in self.cors_origins.split(",") if o]

    @computed_field  # type: ignore[prop-decorator]
    @property
    def is_production(self) -> bool:
        return self.environment == "production"

    @computed_field  # type: ignore[prop-decorator]
    @property
    def is_development(self) -> bool:
        return self.environment == "development"


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Cached settings accessor. Use this everywhere."""
    return Settings()


settings = get_settings()
