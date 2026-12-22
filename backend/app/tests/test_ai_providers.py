"""Unit tests for free AI provider routing, quota fallback, and structured parsing."""

from __future__ import annotations

import json

import pytest

from app.config import Settings
from app.services.ai_providers import AIProviderManager, AllProvidersFailedError, ProviderError
from app.services.tutor_prompt import parse_tutor_response


def test_parse_tutor_response_handles_fenced_json() -> None:
    raw = """```json
    {
      "reply": "Nice job! What did you eat for breakfast?",
      "grammar_correction": {
        "has_errors": true,
        "corrected_sentence": "I went to the park yesterday.",
        "mistakes": [
          {
            "original": "goed",
            "correction": "went",
            "explanation": "'Go' is irregular, so past tense is 'went'."
          }
        ],
        "praise": "Great sentence structure!"
      },
      "natural_alternatives": ["I visited the park yesterday."],
      "vocabulary_suggestions": [
        {"word": "stroll", "meaning": "a slow relaxing walk", "example": "I took a stroll in the park."}
      ],
      "pronunciation_tip": "Stress the first syllable in 'yesterday'.",
      "fluency_score": 84
    }
    ```"""
    parsed = parse_tutor_response(raw, "I goed to the park yesterday.")
    assert parsed.reply == "Nice job! What did you eat for breakfast?"
    assert parsed.grammar_correction.has_errors is True
    assert parsed.grammar_correction.mistakes[0].correction == "went"
    assert parsed.natural_alternatives == ["I visited the park yesterday."]
    assert parsed.vocabulary_suggestions[0].word == "stroll"
    assert parsed.fluency_score == 84


def test_parse_tutor_response_plain_text_fallback() -> None:
    parsed = parse_tutor_response("Hello! Tell me about your favorite food?", "I like pizza")
    assert "favorite food" in parsed.reply
    assert parsed.grammar_correction.has_errors is False
    assert parsed.grammar_correction.corrected_sentence == "I like pizza"


@pytest.mark.asyncio
async def test_automatic_fallback_on_quota_limit(monkeypatch: pytest.MonkeyPatch) -> None:
    settings = Settings(
        gemini_api_key="fake-gemini-key",
        hf_api_token="fake-hf-token",
        provider_fallback_order="gemini,huggingface,ollama",
    )
    manager = AIProviderManager(settings=settings)

    async def fake_invoke(provider: str, model: str, system_prompt: str, messages: list[dict[str, str]]) -> str:
        if provider == "gemini":
            raise ProviderError("gemini", "Quota exceeded (HTTP 429)", is_quota_or_rate_limit=True)
        if provider == "huggingface":
            return json.dumps(
                {
                    "reply": "Awesome! What hobbies do you enjoy?",
                    "grammar_correction": {
                        "has_errors": False,
                        "corrected_sentence": "I enjoy reading.",
                        "mistakes": [],
                        "praise": "Clear and natural!",
                    },
                    "natural_alternatives": ["I love reading books."],
                    "vocabulary_suggestions": [],
                    "pronunciation_tip": "",
                    "fluency_score": 92,
                }
            )
        raise ProviderError(provider, "offline")

    monkeypatch.setattr(manager, "_invoke_single", fake_invoke)

    result = await manager.generate_tutor_reply(
        level="beginner",
        topic="Hobbies",
        history=[],
        user_message="I enjoy reading.",
        requested_provider="gemini",
        enable_fallback=True,
    )

    assert result.provider_used == "huggingface"
    assert result.fallback_used is True
    assert len(result.attempts) == 2
    assert result.attempts[0]["status"] == "failed"
    assert result.attempts[1]["status"] == "success"


@pytest.mark.asyncio
async def test_no_fallback_when_disabled_raises_error(monkeypatch: pytest.MonkeyPatch) -> None:
    settings = Settings(gemini_api_key="fake", hf_api_token="fake")
    manager = AIProviderManager(settings=settings)

    async def fake_invoke(provider: str, model: str, system_prompt: str, messages: list[dict[str, str]]) -> str:
        raise ProviderError(provider, "Service unavailable")

    monkeypatch.setattr(manager, "_invoke_single", fake_invoke)

    with pytest.raises(AllProvidersFailedError) as exc_info:
        await manager.generate_tutor_reply(
            level="intermediate",
            topic="Travel",
            history=[],
            user_message="I want travel.",
            requested_provider="gemini",
            enable_fallback=False,
        )

    assert len(exc_info.value.attempts) == 1
    assert exc_info.value.attempts[0]["provider"] == "gemini"


@pytest.mark.asyncio
async def test_provider_status_never_exposes_secret_keys(monkeypatch: pytest.MonkeyPatch) -> None:
    secret_gemini = "AIzaSySecretDemoValue12345"
    secret_hf = "hf_SecretDemoToken67890"
    settings = Settings(gemini_api_key=secret_gemini, hf_api_token=secret_hf)
    manager = AIProviderManager(settings=settings)

    async def fake_ollama() -> tuple[bool, list[str], str]:
        return False, ["qwen2.5:7b"], "Not running"

    monkeypatch.setattr(manager, "list_ollama_models", fake_ollama)

    statuses = await manager.get_providers_status()
    serialized = json.dumps([s.model_dump() for s in statuses])
    assert secret_gemini not in serialized
    assert secret_hf not in serialized
    assert all(s.is_free for s in statuses)
