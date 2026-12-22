"""Pydantic schemas for API requests and responses."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.config import EnglishLevel, ProviderSelection


class GrammarMistake(BaseModel):
    """A single grammar or phrasing issue with a simple explanation."""

    original: str
    correction: str
    explanation: str


class GrammarFeedback(BaseModel):
    """Grammar correction summary for a learner's message."""

    has_errors: bool = False
    corrected_sentence: str = ""
    mistakes: list[GrammarMistake] = Field(default_factory=list)
    praise: str = ""


class VocabularySuggestion(BaseModel):
    """A helpful word or phrase suggestion from the tutor."""

    word: str
    meaning: str
    example: str = ""


class TutorStructuredReply(BaseModel):
    """Structured output returned by the English Tutor AI."""

    reply: str
    grammar_correction: GrammarFeedback = Field(default_factory=GrammarFeedback)
    natural_alternatives: list[str] = Field(default_factory=list)
    vocabulary_suggestions: list[VocabularySuggestion] = Field(default_factory=list)
    pronunciation_tip: str = ""
    fluency_score: int = Field(default=85, ge=0, le=100)


class ConversationCreate(BaseModel):
    """Request to start a new English practice conversation."""

    title: str = Field(default="New English Practice", min_length=1, max_length=200)
    level: EnglishLevel = "beginner"
    topic: str = Field(default="Daily Conversation", min_length=1, max_length=120)
    challenge_id: str | None = None
    initial_prompt: str | None = None


class ConversationSummary(BaseModel):
    """Conversation item returned in history lists."""

    id: int
    title: str
    level: str
    topic: str
    challenge_id: str | None
    message_count: int = 0
    created_at: datetime
    updated_at: datetime


class MessageOut(BaseModel):
    """Serialized chat message including tutor feedback if assistant."""

    id: int
    conversation_id: int
    role: Literal["user", "assistant"]
    content: str
    input_mode: str = "text"
    grammar_correction: GrammarFeedback | None = None
    natural_alternatives: list[str] = Field(default_factory=list)
    vocabulary_suggestions: list[VocabularySuggestion] = Field(default_factory=list)
    pronunciation_tip: str | None = None
    fluency_score: int | None = None
    provider_used: str | None = None
    model_used: str | None = None
    fallback_used: bool = False
    created_at: datetime


class ConversationDetail(BaseModel):
    """Full conversation with ordered message history."""

    id: int
    title: str
    level: str
    topic: str
    challenge_id: str | None
    created_at: datetime
    updated_at: datetime
    messages: list[MessageOut] = Field(default_factory=list)


class ChatSendRequest(BaseModel):
    """Send a learner message and receive a tutor reply + grammar analysis."""

    message: str = Field(..., min_length=1, max_length=4000)
    input_mode: Literal["text", "voice"] = "text"
    provider: ProviderSelection = "auto"
    model_override: str | None = None
    enable_fallback: bool = True
    fallback_order: list[Literal["gemini", "ollama", "huggingface"]] | None = None


class ChatSendResponse(BaseModel):
    """Response containing both saved user and AI tutor messages plus routing metadata."""

    user_message: MessageOut
    assistant_message: MessageOut
    provider_attempts: list[dict[str, str]] = Field(default_factory=list)


class GrammarCheckRequest(BaseModel):
    """Standalone instant grammar check request."""

    sentence: str = Field(..., min_length=1, max_length=2000)
    level: EnglishLevel = "beginner"
    provider: ProviderSelection = "auto"
    model_override: str | None = None
    enable_fallback: bool = True


class GrammarCheckResponse(BaseModel):
    """Standalone grammar correction response."""

    grammar_correction: GrammarFeedback
    natural_alternatives: list[str] = Field(default_factory=list)
    vocabulary_suggestions: list[VocabularySuggestion] = Field(default_factory=list)
    provider_used: str
    model_used: str
    fallback_used: bool = False


class ProviderStatusItem(BaseModel):
    """Availability and health summary for one free AI provider."""

    name: Literal["gemini", "ollama", "huggingface"]
    display_name: str
    is_free: bool = True
    local: bool = False
    configured: bool
    available: bool
    default_model: str
    models: list[str] = Field(default_factory=list)
    status_message: str


class ProvidersStatusResponse(BaseModel):
    """Overview of all configured free AI providers."""

    default_provider: ProviderSelection
    fallback_order: list[str]
    providers: list[ProviderStatusItem]


class VocabularyCreate(BaseModel):
    """Save a vocabulary item into the learner's word bank."""

    word: str = Field(..., min_length=1, max_length=120)
    meaning: str = Field(..., min_length=1, max_length=1000)
    example_sentence: str = Field(default="", max_length=1000)
    level: EnglishLevel = "beginner"


class VocabularyOut(BaseModel):
    """Saved vocabulary word."""

    id: int
    word: str
    meaning: str
    example_sentence: str
    level: str
    mastered: bool
    created_at: datetime


class PronunciationEvaluateRequest(BaseModel):
    """Evaluate spoken words against a target English sentence."""

    target_phrase: str = Field(..., min_length=1, max_length=1000)
    spoken_text: str = Field(..., min_length=1, max_length=1000)
    level: EnglishLevel = "beginner"


class WordMatchResult(BaseModel):
    """Comparison result for an individual word in pronunciation practice."""

    target_word: str
    spoken_word: str | None = None
    status: Literal["matched", "close", "missed"]


class PronunciationEvaluateResponse(BaseModel):
    """Pronunciation scoring result saved to progress history."""

    id: int
    target_phrase: str
    spoken_text: str
    accuracy_score: float
    level: str
    word_results: list[WordMatchResult]
    feedback_summary: str
    tip: str
    created_at: datetime


class DailyChallengeItem(BaseModel):
    """A structured daily English speaking challenge."""

    id: str
    title: str
    level: EnglishLevel
    scenario: str
    starter_question: str
    key_phrases: list[str]
    goal: str
    completed_today: bool = False


class ChallengeCompleteRequest(BaseModel):
    """Mark a daily challenge as completed."""

    challenge_id: str
    level: EnglishLevel = "beginner"
    conversation_id: int | None = None


class SpeechSynthesizeRequest(BaseModel):
    """Request local Piper TTS synthesis."""

    text: str = Field(..., min_length=1, max_length=2000)
    speed: float = Field(default=1.0, ge=0.5, le=2.0)


class SpeechCapabilitiesResponse(BaseModel):
    """Availability of backend local speech engines (Whisper & Piper)."""

    whisper_enabled: bool
    whisper_available: bool
    whisper_model_size: str
    whisper_message: str
    piper_available: bool
    piper_message: str


class ProgressDashboardResponse(BaseModel):
    """Aggregated learning progress metrics from SQLite/PostgreSQL."""

    total_conversations: int
    total_user_messages: int
    voice_messages_count: int
    text_messages_count: int
    average_fluency_score: float
    average_pronunciation_score: float
    pronunciation_attempts_count: int
    vocabulary_total: int
    vocabulary_mastered: int
    challenges_completed_total: int
    daily_streak_days: int
    level_breakdown: dict[str, int]
    recent_fluency_trend: list[dict[str, object]]
    recent_pronunciation_attempts: list[dict[str, object]]
