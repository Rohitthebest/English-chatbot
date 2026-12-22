"""Free & local AI provider integrations with automatic fallback.

Supported providers (100% free / local only — no paid APIs):
- Ollama (local Qwen, Llama, Gemma, etc.)
- Google Gemini API (Free Tier)
- Hugging Face (Free Inference Providers)
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import Any

import httpx

from app.config import AllowedProvider, EnglishLevel, ProviderSelection, Settings, get_settings
from app.schemas import ProviderStatusItem, TutorStructuredReply
from app.services.tutor_prompt import (
    build_grammar_check_prompt,
    build_tutor_system_prompt,
    parse_tutor_response,
)

logger = logging.getLogger(__name__)

GEMINI_SUGGESTED_MODELS = [
    "gemini-2.5-flash",
    "gemini-2.5-flash-lite",
    "gemini-2.0-flash",
]

HF_SUGGESTED_MODELS = [
    "Qwen/Qwen2.5-7B-Instruct",
    "meta-llama/Llama-3.1-8B-Instruct",
    "google/gemma-2-2b-it",
    "mistralai/Mistral-7B-Instruct-v0.3",
]

OLLAMA_SUGGESTED_MODELS = [
    "qwen2.5:7b",
    "llama3.2:3b",
    "gemma2:2b",
    "gemma3:4b",
]


class ProviderError(Exception):
    """Raised when a single AI provider call fails or hits quota limits."""

    def __init__(self, provider: str, message: str, is_quota_or_rate_limit: bool = False) -> None:
        super().__init__(message)
        self.provider = provider
        self.message = message
        self.is_quota_or_rate_limit = is_quota_or_rate_limit


class AllProvidersFailedError(Exception):
    """Raised when every selected/fallback free AI provider fails."""

    def __init__(self, attempts: list[dict[str, str]]) -> None:
        self.attempts = attempts
        summary = "; ".join(f"{a['provider']}: {a.get('reason', 'failed')}" for a in attempts)
        super().__init__(f"All configured free AI providers failed: {summary}")


@dataclass
class ProviderResult:
    """Result from a successful AI generation call."""

    structured: TutorStructuredReply
    provider_used: AllowedProvider
    model_used: str
    fallback_used: bool
    attempts: list[dict[str, str]]


class AIProviderManager:
    """Routes AI tutor requests across free/local providers with automatic fallback."""

    def __init__(self, settings: Settings | None = None) -> None:
        self.settings = settings or get_settings()

    def _resolve_provider_sequence(
        self,
        requested: ProviderSelection,
        enable_fallback: bool,
        custom_order: list[AllowedProvider] | None = None,
    ) -> list[AllowedProvider]:
        """Build ordered list of free providers to attempt. Never includes paid providers."""
        fallback_order = custom_order or self.settings.fallback_order_list
        if requested == "auto":
            return list(fallback_order)

        if not enable_fallback:
            return [requested]

        sequence: list[AllowedProvider] = [requested]
        for candidate in fallback_order:
            if candidate != requested:
                sequence.append(candidate)
        return sequence

    async def list_ollama_models(self) -> tuple[bool, list[str], str]:
        """Check whether local Ollama is reachable and return installed model tags."""
        url = f"{self.settings.ollama_base_url.rstrip('/')}/api/tags"
        try:
            async with httpx.AsyncClient(timeout=2.5) as client:
                resp = await client.get(url)
                if resp.status_code != 200:
                    return False, list(OLLAMA_SUGGESTED_MODELS), f"Ollama returned HTTP {resp.status_code}"
                payload = resp.json()
                models = [
                    str(item["name"])
                    for item in payload.get("models", [])
                    if isinstance(item, dict) and item.get("name")
                ]
                if not models:
                    return True, list(OLLAMA_SUGGESTED_MODELS), "Ollama running, no models pulled yet (run: ollama pull qwen2.5:7b)"
                return True, models, f"Connected ({len(models)} local model(s) ready)"
        except httpx.RequestError:
            return False, list(OLLAMA_SUGGESTED_MODELS), "Ollama is not running locally (start Ollama to use local models)"

    async def get_providers_status(self) -> list[ProviderStatusItem]:
        """Return safe status metadata for all free providers (never exposes API keys)."""
        ollama_ok, ollama_models, ollama_msg = await self.list_ollama_models()
        gemini_configured = bool(self.settings.gemini_api_key.strip())
        hf_configured = bool(self.settings.hf_api_token.strip())

        return [
            ProviderStatusItem(
                name="ollama",
                display_name="Ollama (Local Qwen / Llama / Gemma)",
                is_free=True,
                local=True,
                configured=True,
                available=ollama_ok,
                default_model=self.settings.ollama_model,
                models=ollama_models,
                status_message=ollama_msg,
            ),
            ProviderStatusItem(
                name="gemini",
                display_name="Google Gemini (Free Tier)",
                is_free=True,
                local=False,
                configured=gemini_configured,
                available=gemini_configured,
                default_model=self.settings.gemini_model,
                models=GEMINI_SUGGESTED_MODELS,
                status_message=(
                    "API key configured on backend"
                    if gemini_configured
                    else "Add GEMINI_API_KEY in .env (free from Google AI Studio)"
                ),
            ),
            ProviderStatusItem(
                name="huggingface",
                display_name="Hugging Face (Free Inference)",
                is_free=True,
                local=False,
                configured=hf_configured,
                available=hf_configured,
                default_model=self.settings.hf_model,
                models=HF_SUGGESTED_MODELS,
                status_message=(
                    "Token configured on backend"
                    if hf_configured
                    else "Add HF_API_TOKEN in .env (free from Hugging Face)"
                ),
            ),
        ]

    async def _call_ollama(
        self,
        model: str,
        system_prompt: str,
        messages: list[dict[str, str]],
    ) -> str:
        """Call local Ollama /api/chat endpoint."""
        url = f"{self.settings.ollama_base_url.rstrip('/')}/api/chat"
        ollama_messages = [{"role": "system", "content": system_prompt}, *messages]
        payload: dict[str, Any] = {
            "model": model,
            "messages": ollama_messages,
            "stream": False,
            "format": "json",
            "keep_alive": "15m",
            "options": {
                "temperature": 0.6,
                "num_predict": 420,
                "num_ctx": 2048,
            },
        }
        ollama_timeout = max(150.0, self.settings.ai_request_timeout_seconds)
        try:
            async with httpx.AsyncClient(timeout=ollama_timeout) as client:
                resp = await client.post(url, json=payload)
        except httpx.TimeoutException as exc:
            raise ProviderError("ollama", f"Ollama timed out after {ollama_timeout}s") from exc
        except httpx.RequestError as exc:
            raise ProviderError("ollama", f"Cannot reach Ollama at {self.settings.ollama_base_url}: {exc}") from exc

        if resp.status_code == 404:
            raise ProviderError("ollama", f"Ollama model '{model}' not found. Run: ollama pull {model}")
        if resp.status_code >= 400:
            raise ProviderError("ollama", f"Ollama error HTTP {resp.status_code}: {resp.text[:240]}")

        data = resp.json()
        content = data.get("message", {}).get("content", "")
        if not content:
            raise ProviderError("ollama", "Ollama returned an empty response")
        return str(content)

    async def _call_gemini(
        self,
        model: str,
        system_prompt: str,
        messages: list[dict[str, str]],
    ) -> str:
        """Call Google Gemini Free Tier generateContent REST endpoint."""
        api_key = self.settings.gemini_api_key.strip()
        if not api_key:
            raise ProviderError("gemini", "GEMINI_API_KEY is not configured in .env")

        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        contents = [
            {
                "role": "model" if msg["role"] == "assistant" else "user",
                "parts": [{"text": msg["content"]}],
            }
            for msg in messages
        ]
        payload: dict[str, Any] = {
            "system_instruction": {"parts": [{"text": system_prompt}]},
            "contents": contents,
            "generationConfig": {
                "temperature": 0.6,
                "responseMimeType": "application/json",
            },
        }
        try:
            async with httpx.AsyncClient(timeout=self.settings.ai_request_timeout_seconds) as client:
                resp = await client.post(url, params={"key": api_key}, json=payload)
        except httpx.TimeoutException as exc:
            raise ProviderError("gemini", "Gemini request timed out") from exc
        except httpx.RequestError as exc:
            raise ProviderError("gemini", f"Network error calling Gemini: {exc}") from exc

        if resp.status_code == 429:
            raise ProviderError("gemini", "Gemini free-tier quota or rate limit reached (HTTP 429)", is_quota_or_rate_limit=True)
        if resp.status_code in (401, 403):
            raise ProviderError("gemini", "Gemini API key rejected (HTTP 401/403)")
        if resp.status_code >= 400:
            raise ProviderError("gemini", f"Gemini error HTTP {resp.status_code}: {resp.text[:240]}")

        data = resp.json()
        candidates = data.get("candidates") or []
        if not candidates:
            raise ProviderError("gemini", "Gemini returned no candidates")
        parts = candidates[0].get("content", {}).get("parts") or []
        text = "".join(str(part.get("text", "")) for part in parts if isinstance(part, dict)).strip()
        if not text:
            raise ProviderError("gemini", "Gemini returned empty text")
        return text

    async def _call_huggingface(
        self,
        model: str,
        system_prompt: str,
        messages: list[dict[str, str]],
    ) -> str:
        """Call Hugging Face free Inference Providers chat completions endpoint."""
        token = self.settings.hf_api_token.strip()
        if not token:
            raise ProviderError("huggingface", "HF_API_TOKEN is not configured in .env")

        url = "https://router.huggingface.co/v1/chat/completions"
        hf_messages = [{"role": "system", "content": system_prompt}, *messages]
        payload: dict[str, Any] = {
            "model": model,
            "messages": hf_messages,
            "temperature": 0.6,
            "max_tokens": 700,
        }
        headers = {"Authorization": f"Bearer {token}"}
        try:
            async with httpx.AsyncClient(timeout=self.settings.ai_request_timeout_seconds) as client:
                resp = await client.post(url, headers=headers, json=payload)
        except httpx.TimeoutException as exc:
            raise ProviderError("huggingface", "Hugging Face inference timed out") from exc
        except httpx.RequestError as exc:
            raise ProviderError("huggingface", f"Network error calling Hugging Face: {exc}") from exc

        if resp.status_code == 429:
            raise ProviderError("huggingface", "Hugging Face rate limit reached (HTTP 429)", is_quota_or_rate_limit=True)
        if resp.status_code == 503:
            raise ProviderError("huggingface", f"Hugging Face model '{model}' is currently loading (HTTP 503)")
        if resp.status_code in (401, 403):
            raise ProviderError("huggingface", "Hugging Face token invalid or lacks Inference permission")
        if resp.status_code >= 400:
            raise ProviderError("huggingface", f"Hugging Face error HTTP {resp.status_code}: {resp.text[:240]}")

        data = resp.json()
        choices = data.get("choices") or []
        if not choices:
            raise ProviderError("huggingface", "Hugging Face returned no completion choices")
        content = choices[0].get("message", {}).get("content", "")
        if not content:
            raise ProviderError("huggingface", "Hugging Face returned empty message content")
        return str(content)

    def _default_model_for(self, provider: AllowedProvider) -> str:
        """Return configured default model name for a provider."""
        if provider == "ollama":
            return self.settings.ollama_model
        if provider == "gemini":
            return self.settings.gemini_model
        return self.settings.hf_model

    async def _invoke_single(
        self,
        provider: AllowedProvider,
        model: str,
        system_prompt: str,
        messages: list[dict[str, str]],
    ) -> str:
        """Dispatch to the specific free provider implementation."""
        if provider == "ollama":
            return await self._call_ollama(model, system_prompt, messages)
        if provider == "gemini":
            return await self._call_gemini(model, system_prompt, messages)
        if provider == "huggingface":
            return await self._call_huggingface(model, system_prompt, messages)
        raise ProviderError(provider, f"Unsupported provider: {provider}")

    async def generate_tutor_reply(
        self,
        *,
        level: EnglishLevel,
        topic: str,
        history: list[dict[str, str]],
        user_message: str,
        requested_provider: ProviderSelection = "auto",
        model_override: str | None = None,
        enable_fallback: bool = True,
        fallback_order: list[AllowedProvider] | None = None,
        grammar_only: bool = False,
    ) -> ProviderResult:
        """Run tutor prompt against free providers with automatic fallback."""
        system_prompt = (
            build_grammar_check_prompt(level)
            if grammar_only
            else build_tutor_system_prompt(level, topic)
        )
        messages = [*history[-10:], {"role": "user", "content": user_message}]
        sequence = self._resolve_provider_sequence(requested_provider, enable_fallback, fallback_order)

        attempts: list[dict[str, str]] = []
        for idx, provider in enumerate(sequence):
            model = (
                model_override.strip()
                if (idx == 0 and model_override and model_override.strip())
                else self._default_model_for(provider)
            )
            try:
                raw_text = await self._invoke_single(provider, model, system_prompt, messages)
                structured = parse_tutor_response(raw_text, user_sentence=user_message)
                attempts.append({"provider": provider, "model": model, "status": "success"})
                return ProviderResult(
                    structured=structured,
                    provider_used=provider,
                    model_used=model,
                    fallback_used=idx > 0,
                    attempts=attempts,
                )
            except ProviderError as exc:
                logger.warning("AI provider %s failed: %s", provider, exc.message)
                attempts.append(
                    {
                        "provider": provider,
                        "model": model,
                        "status": "failed",
                        "reason": exc.message,
                    }
                )
                continue

        raise AllProvidersFailedError(attempts)

    async def test_provider(self, provider: AllowedProvider, model_override: str | None = None) -> dict[str, Any]:
        """Run a lightweight connectivity check against one specific free provider."""
        model = model_override.strip() if model_override and model_override.strip() else self._default_model_for(provider)
        try:
            raw = await self._invoke_single(
                provider,
                model,
                "Reply with valid JSON: {\"ok\": true, \"greeting\": \"Hello!\"}",
                [{"role": "user", "content": "Say hello"}],
            )
            return {"ok": True, "provider": provider, "model": model, "sample": raw[:160]}
        except ProviderError as exc:
            return {"ok": False, "provider": provider, "model": model, "error": exc.message}
