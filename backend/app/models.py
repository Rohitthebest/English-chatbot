"""Database ORM models for conversations, messages, vocabulary, and progress."""

from __future__ import annotations

from datetime import UTC, datetime

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def _utcnow() -> datetime:
    """Return timezone-aware UTC timestamp."""
    return datetime.now(UTC)


class Conversation(Base):
    """A tutoring conversation session."""

    __tablename__ = "conversations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    title: Mapped[str] = mapped_column(String(200), default="New English Practice")
    level: Mapped[str] = mapped_column(String(32), default="beginner")
    topic: Mapped[str] = mapped_column(String(120), default="Daily Conversation")
    challenge_id: Mapped[str | None] = mapped_column(String(80), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow)

    messages: Mapped[list[Message]] = relationship(
        "Message",
        back_populates="conversation",
        cascade="all, delete-orphan",
        order_by="Message.created_at",
    )


class Message(Base):
    """A single user or AI tutor turn inside a conversation."""

    __tablename__ = "messages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    conversation_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("conversations.id", ondelete="CASCADE"),
        index=True,
    )
    role: Mapped[str] = mapped_column(String(20))  # "user" | "assistant"
    content: Mapped[str] = mapped_column(Text)
    input_mode: Mapped[str] = mapped_column(String(20), default="text")  # "text" | "voice"

    # Structured tutor metadata stored as JSON strings for assistant turns
    grammar_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    alternatives_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    vocabulary_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    pronunciation_tip: Mapped[str | None] = mapped_column(Text, nullable=True)
    fluency_score: Mapped[int | None] = mapped_column(Integer, nullable=True)

    provider_used: Mapped[str | None] = mapped_column(String(40), nullable=True)
    model_used: Mapped[str | None] = mapped_column(String(120), nullable=True)
    fallback_used: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    conversation: Mapped[Conversation] = relationship("Conversation", back_populates="messages")


class VocabularyItem(Base):
    """Saved vocabulary words suggested by the tutor or added during study."""

    __tablename__ = "vocabulary_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    word: Mapped[str] = mapped_column(String(120), index=True)
    meaning: Mapped[str] = mapped_column(Text)
    example_sentence: Mapped[str] = mapped_column(Text, default="")
    level: Mapped[str] = mapped_column(String(32), default="beginner")
    mastered: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)


class PronunciationAttempt(Base):
    """Recorded pronunciation practice attempt and word-accuracy evaluation."""

    __tablename__ = "pronunciation_attempts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    target_phrase: Mapped[str] = mapped_column(Text)
    spoken_text: Mapped[str] = mapped_column(Text)
    accuracy_score: Mapped[float] = mapped_column(Float)
    level: Mapped[str] = mapped_column(String(32), default="beginner")
    word_feedback_json: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)


class ChallengeCompletion(Base):
    """Tracks completed daily speaking challenges for streak and progress stats."""

    __tablename__ = "challenge_completions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    challenge_id: Mapped[str] = mapped_column(String(80), index=True)
    challenge_date: Mapped[str] = mapped_column(String(20), index=True)  # YYYY-MM-DD
    level: Mapped[str] = mapped_column(String(32), default="beginner")
    conversation_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    completed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
