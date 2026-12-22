"""Shared FastAPI dependencies for services."""

from __future__ import annotations

from functools import lru_cache

from app.services.ai_providers import AIProviderManager
from app.services.speech_service import SpeechService


@lru_cache(maxsize=1)
def get_provider_manager() -> AIProviderManager:
    """Return singleton AIProviderManager."""
    return AIProviderManager()


@lru_cache(maxsize=1)
def get_speech_service() -> SpeechService:
    """Return singleton SpeechService."""
    return SpeechService()
