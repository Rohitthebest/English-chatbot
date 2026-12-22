"""Application configuration loaded from environment variables (.env).

All AI provider credentials live exclusively on the backend and are never
sent to or exposed in frontend code.
"""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

PROJECT_ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = Path(__file__).resolve().parents[1]

AllowedProvider = Literal["gemini", "ollama", "huggingface"]
ProviderSelection = Literal["auto", "gemini", "ollama", "huggingface"]
EnglishLevel = Literal["beginner", "intermediate", "advanced"]


class Settings(BaseSettings):
    """Runtime settings for the English Tutor backend."""

    model_config = SettingsConfigDict(
        env_file=(
            str(PROJECT_ROOT / ".env"),
            str(BACKEND_DIR / ".env"),
        ),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Database (SQLite default; PostgreSQL optional via DATABASE_URL)
    database_url: str = Field(default=f"sqlite:///{(BACKEND_DIR / 'data' / 'english_tutor.db').as_posix()}")

    # Free AI Provider routing & fallback
    default_ai_provider: ProviderSelection = "auto"
    provider_fallback_order: str = "ollama,gemini,huggingface"
    ai_request_timeout_seconds: float = 45.0

    # 1. Google Gemini Free Tier
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"

    # 2. Ollama (local models: Qwen, Llama, Gemma)
    ollama_base_url: str = "http://127.0.0.1:11434"
    ollama_model: str = "qwen2.5:7b"

    # 3. Hugging Face Free Inference
    hf_api_token: str = ""
    hf_model: str = "Qwen/Qwen2.5-7B-Instruct"

    # Speech-to-Text (optional local Whisper)
    enable_local_whisper: bool = False
    whisper_model_size: str = "base"
    whisper_device: str = "cpu"

    # Text-to-Speech (optional local Piper TTS)
    piper_executable: str = ""
    piper_model_path: str = ""

    # Server / CORS
    backend_host: str = "127.0.0.1"
    backend_port: int = 8000
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    @property
    def fallback_order_list(self) -> list[AllowedProvider]:
        """Return sanitized list of free AI providers in fallback order."""
        valid: set[str] = {"gemini", "ollama", "huggingface"}
        order: list[AllowedProvider] = []
        for raw in self.provider_fallback_order.split(","):
            item = raw.strip().lower()
            if item in valid and item not in order:
                order.append(item)  # type: ignore[arg-type]
        for default_item in ("ollama", "gemini", "huggingface"):
            if default_item not in order:
                order.append(default_item)  # type: ignore[arg-type]
        return order

    @property
    def cors_origin_list(self) -> list[str]:
        """Return list of allowed CORS origins."""
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()
