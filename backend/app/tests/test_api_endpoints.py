"""End-to-end API endpoint tests using isolated SQLite database and mocked free providers."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.dependencies import get_provider_manager
from app.schemas import GrammarFeedback, GrammarMistake, TutorStructuredReply, VocabularySuggestion
from app.services.ai_providers import ProviderResult


class FakeAIProviderManager:
    """Deterministic fake free-provider manager for API integration tests."""

    async def get_providers_status(self):
        return [
            {
                "name": "ollama",
                "display_name": "Ollama (Local Qwen / Llama / Gemma)",
                "is_free": True,
                "local": True,
                "configured": True,
                "available": True,
                "default_model": "qwen2.5:7b",
                "models": ["qwen2.5:7b", "llama3.2:3b"],
                "status_message": "Connected",
            }
        ]

    async def generate_tutor_reply(self, *, user_message: str, **_kwargs) -> ProviderResult:
        return ProviderResult(
            structured=TutorStructuredReply(
                reply="That sounds great! What do you usually cook at home?",
                grammar_correction=GrammarFeedback(
                    has_errors=True,
                    corrected_sentence="I went to the market yesterday.",
                    mistakes=[
                        GrammarMistake(
                            original="go yesterday",
                            correction="went yesterday",
                            explanation="Use past tense 'went' for finished actions in the past.",
                        )
                    ],
                    praise="Good vocabulary choice!",
                ),
                natural_alternatives=["Yesterday I stopped by the market."],
                vocabulary_suggestions=[
                    VocabularySuggestion(
                        word="groceries",
                        meaning="food and household items bought at a store",
                        example="I bought fresh groceries for dinner.",
                    )
                ],
                pronunciation_tip="Pronounce 'market' with stress on the first syllable: MAR-ket.",
                fluency_score=86,
            ),
            provider_used="ollama",
            model_used="qwen2.5:7b",
            fallback_used=False,
            attempts=[{"provider": "ollama", "model": "qwen2.5:7b", "status": "success"}],
        )


def test_full_learning_workflow(client: TestClient) -> None:
    client.app.dependency_overrides[get_provider_manager] = lambda: FakeAIProviderManager()  # type: ignore[attr-defined]

    # 1. Health & speech capability endpoints
    assert client.get("/api/health").json() == {"status": "ok"}
    speech_status = client.get("/api/speech/status")
    assert speech_status.status_code == 200
    assert "whisper_available" in speech_status.json()

    # 2. Create conversation & send a voice message
    conv_resp = client.post(
        "/api/conversations",
        json={"title": "New English Practice", "level": "beginner", "topic": "Shopping"},
    )
    assert conv_resp.status_code == 201
    conv_id = conv_resp.json()["id"]

    msg_resp = client.post(
        f"/api/conversations/{conv_id}/messages",
        json={"message": "I go to the market yesterday.", "input_mode": "voice", "provider": "auto"},
    )
    assert msg_resp.status_code == 200
    body = msg_resp.json()
    assert body["user_message"]["input_mode"] == "voice"
    assert body["assistant_message"]["provider_used"] == "ollama"
    assert body["assistant_message"]["grammar_correction"]["has_errors"] is True

    # 3. Standalone grammar check
    gram_resp = client.post(
        "/api/grammar/check",
        json={"sentence": "I go to the market yesterday.", "level": "beginner"},
    )
    assert gram_resp.status_code == 200
    assert gram_resp.json()["grammar_correction"]["corrected_sentence"] == "I went to the market yesterday."

    # 4. Pronunciation evaluation
    pron_resp = client.post(
        "/api/pronunciation/evaluate",
        json={
            "target_phrase": "Could I have a glass of water please",
            "spoken_text": "Could I have a glass of water please",
            "level": "beginner",
        },
    )
    assert pron_resp.status_code == 200
    assert pron_resp.json()["accuracy_score"] == 100.0

    # 5. Daily challenge completion
    daily = client.get("/api/challenges/daily?level=beginner").json()
    challenge_id = daily["featured"]["id"]
    comp = client.post(
        "/api/challenges/complete",
        json={"challenge_id": challenge_id, "level": "beginner", "conversation_id": conv_id},
    )
    assert comp.status_code == 200
    assert comp.json()["status"] == "completed"

    # 6. Vocabulary bank CRUD
    vocab = client.post(
        "/api/vocabulary",
        json={
            "word": "groceries",
            "meaning": "food bought at a supermarket",
            "example_sentence": "I bought fresh groceries.",
            "level": "beginner",
        },
    )
    assert vocab.status_code == 201
    vocab_id = vocab.json()["id"]
    toggled = client.patch(f"/api/vocabulary/{vocab_id}/toggle")
    assert toggled.status_code == 200
    assert toggled.json()["mastered"] is True

    # 7. Progress dashboard reflects everything persisted in SQLite
    progress = client.get("/api/progress").json()
    assert progress["total_conversations"] == 1
    assert progress["total_user_messages"] == 1
    assert progress["voice_messages_count"] == 1
    assert progress["average_fluency_score"] == 86.0
    assert progress["average_pronunciation_score"] == 100.0
    assert progress["vocabulary_total"] == 1
    assert progress["vocabulary_mastered"] == 1
    assert progress["daily_streak_days"] == 1

    # 8. Delete conversation
    del_resp = client.delete(f"/api/conversations/{conv_id}")
    assert del_resp.status_code == 204
