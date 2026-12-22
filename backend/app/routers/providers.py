"""AI provider status, local Ollama discovery, and connection test endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query

from app.config import AllowedProvider, get_settings
from app.dependencies import get_provider_manager
from app.schemas import ProvidersStatusResponse
from app.services.ai_providers import AIProviderManager

router = APIRouter(prefix="/api/providers", tags=["providers"])


@router.get("/status", response_model=ProvidersStatusResponse)
async def get_providers_status(
    manager: AIProviderManager = Depends(get_provider_manager),
) -> ProvidersStatusResponse:
    """Return status and available models for all free/local AI providers."""
    settings = get_settings()
    providers = await manager.get_providers_status()
    return ProvidersStatusResponse(
        default_provider=settings.default_ai_provider,
        fallback_order=settings.fallback_order_list,
        providers=providers,
    )


@router.post("/test")
async def test_provider(
    provider: AllowedProvider = Query(...),
    model: str | None = Query(default=None),
    manager: AIProviderManager = Depends(get_provider_manager),
) -> dict[str, object]:
    """Run a quick test call against a specific free AI provider."""
    return await manager.test_provider(provider, model_override=model)
