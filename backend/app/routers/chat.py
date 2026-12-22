"""Conversation history, chat turns, and standalone grammar checking endpoints."""

from __future__ import annotations

import json
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import desc, func
from sqlalchemy.orm import Session

from app.config import EnglishLevel
from app.database import get_db
from app.dependencies import get_provider_manager
from app.models import Conversation, Message
from app.schemas import (
    ChatSendRequest,
    ChatSendResponse,
    ConversationCreate,
    ConversationDetail,
    ConversationSummary,
    GrammarCheckRequest,
    GrammarCheckResponse,
    GrammarFeedback,
    MessageOut,
    VocabularySuggestion,
)
from app.services.ai_providers import AIProviderManager, AllProvidersFailedError

router = APIRouter(prefix="/api", tags=["chat"])


def _serialize_message(msg: Message) -> MessageOut:
    """Convert ORM Message into Pydantic MessageOut."""
    grammar = None
    if msg.grammar_json:
        try:
            grammar = GrammarFeedback.model_validate_json(msg.grammar_json)
        except Exception:
            grammar = None

    alternatives: list[str] = []
    if msg.alternatives_json:
        try:
            parsed_alts = json.loads(msg.alternatives_json)
            if isinstance(parsed_alts, list):
                alternatives = [str(item) for item in parsed_alts]
        except Exception:
            alternatives = []

    vocabulary: list[VocabularySuggestion] = []
    if msg.vocabulary_json:
        try:
            parsed_vocab = json.loads(msg.vocabulary_json)
            if isinstance(parsed_vocab, list):
                vocabulary = [VocabularySuggestion.model_validate(item) for item in parsed_vocab]
        except Exception:
            vocabulary = []

    role = "assistant" if msg.role == "assistant" else "user"
    return MessageOut(
        id=msg.id,
        conversation_id=msg.conversation_id,
        role=role,
        content=msg.content,
        input_mode=msg.input_mode,
        grammar_correction=grammar,
        natural_alternatives=alternatives,
        vocabulary_suggestions=vocabulary,
        pronunciation_tip=msg.pronunciation_tip,
        fluency_score=msg.fluency_score,
        provider_used=msg.provider_used,
        model_used=msg.model_used,
        fallback_used=msg.fallback_used,
        created_at=msg.created_at,
    )


def _default_welcome_message(level: str, topic: str) -> str:
    """Create a friendly starter question when a conversation starts without a custom prompt."""
    if level == "beginner":
        return (
            f"Hello! I'm Alex, your English tutor. Today let's practice {topic} using simple English. "
            "How is your day going so far?"
        )
    if level == "intermediate":
        return (
            f"Hi! Great to see you for some {topic} practice. I'll help with grammar, natural phrasing, "
            "and vocabulary as we chat. What's on your mind today?"
        )
    return (
        f"Welcome back! Let's sharpen your fluency around {topic} today. Feel free to share detailed "
        "thoughts—what's something interesting you've been working on or thinking about lately?"
    )


@router.get("/conversations", response_model=list[ConversationSummary])
def list_conversations(db: Session = Depends(get_db)) -> list[ConversationSummary]:
    """List saved conversations ordered by most recently updated."""
    rows = (
        db.query(Conversation, func.count(Message.id).label("msg_count"))
        .outerjoin(Message, Conversation.id == Message.conversation_id)
        .group_by(Conversation.id)
        .order_by(desc(Conversation.updated_at))
        .all()
    )
    return [
        ConversationSummary(
            id=conv.id,
            title=conv.title,
            level=conv.level,
            topic=conv.topic,
            challenge_id=conv.challenge_id,
            message_count=int(msg_count),
            created_at=conv.created_at,
            updated_at=conv.updated_at,
        )
        for conv, msg_count in rows
    ]


@router.post("/conversations", response_model=ConversationDetail, status_code=status.HTTP_201_CREATED)
def create_conversation(payload: ConversationCreate, db: Session = Depends(get_db)) -> ConversationDetail:
    """Create a new English practice conversation with an initial tutor greeting."""
    conv = Conversation(
        title=payload.title.strip(),
        level=payload.level,
        topic=payload.topic.strip(),
        challenge_id=payload.challenge_id,
    )
    db.add(conv)
    db.flush()

    starter_text = (payload.initial_prompt or "").strip() or _default_welcome_message(
        payload.level, payload.topic.strip()
    )
    welcome_msg = Message(
        conversation_id=conv.id,
        role="assistant",
        content=starter_text,
        input_mode="text",
    )
    db.add(welcome_msg)
    db.commit()
    db.refresh(conv)

    return ConversationDetail(
        id=conv.id,
        title=conv.title,
        level=conv.level,
        topic=conv.topic,
        challenge_id=conv.challenge_id,
        created_at=conv.created_at,
        updated_at=conv.updated_at,
        messages=[_serialize_message(m) for m in conv.messages],
    )


@router.get("/conversations/{conversation_id}", response_model=ConversationDetail)
def get_conversation(conversation_id: int, db: Session = Depends(get_db)) -> ConversationDetail:
    """Fetch a conversation and its full message history."""
    conv = db.get(Conversation, conversation_id)
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return ConversationDetail(
        id=conv.id,
        title=conv.title,
        level=conv.level,
        topic=conv.topic,
        challenge_id=conv.challenge_id,
        created_at=conv.created_at,
        updated_at=conv.updated_at,
        messages=[_serialize_message(m) for m in conv.messages],
    )


@router.delete("/conversations/{conversation_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_conversation(conversation_id: int, db: Session = Depends(get_db)) -> None:
    """Delete a conversation and all its messages."""
    conv = db.get(Conversation, conversation_id)
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    db.delete(conv)
    db.commit()


@router.post("/conversations/{conversation_id}/messages", response_model=ChatSendResponse)
async def send_chat_message(
    conversation_id: int,
    payload: ChatSendRequest,
    db: Session = Depends(get_db),
    manager: AIProviderManager = Depends(get_provider_manager),
) -> ChatSendResponse:
    """Send a learner message, run free AI tutor with fallback, and persist both turns."""
    conv = db.get(Conversation, conversation_id)
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")

    history = [
        {"role": "assistant" if m.role == "assistant" else "user", "content": m.content}
        for m in conv.messages
    ]

    user_text = payload.message.strip()
    if not user_text:
        raise HTTPException(status_code=422, detail="Message cannot be empty")

    try:
        result = await manager.generate_tutor_reply(
            level=conv.level if conv.level in ("beginner", "intermediate", "advanced") else "beginner",  # type: ignore[arg-type]
            topic=conv.topic,
            history=history,
            user_message=user_text,
            requested_provider=payload.provider,
            model_override=payload.model_override,
            enable_fallback=payload.enable_fallback,
            fallback_order=payload.fallback_order,
        )
    except AllProvidersFailedError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "message": "No configured free AI provider could respond right now.",
                "attempts": exc.attempts,
            },
        ) from exc

    user_msg = Message(
        conversation_id=conv.id,
        role="user",
        content=user_text,
        input_mode=payload.input_mode,
    )
    db.add(user_msg)

    structured = result.structured
    assistant_msg = Message(
        conversation_id=conv.id,
        role="assistant",
        content=structured.reply,
        input_mode="text",
        grammar_json=structured.grammar_correction.model_dump_json(),
        alternatives_json=json.dumps(structured.natural_alternatives),
        vocabulary_json=json.dumps([v.model_dump() for v in structured.vocabulary_suggestions]),
        pronunciation_tip=structured.pronunciation_tip or None,
        fluency_score=structured.fluency_score,
        provider_used=result.provider_used,
        model_used=result.model_used,
        fallback_used=result.fallback_used,
    )
    db.add(assistant_msg)
    conv.updated_at = datetime.now(UTC)

    # Auto-title new default conversations from the user's first message
    if conv.title == "New English Practice" and len(history) <= 1:
        snippet = user_text[:48].strip()
        if len(user_text) > 48:
            snippet += "..."
        conv.title = snippet

    db.commit()
    db.refresh(user_msg)
    db.refresh(assistant_msg)

    return ChatSendResponse(
        user_message=_serialize_message(user_msg),
        assistant_message=_serialize_message(assistant_msg),
        provider_attempts=result.attempts,
    )


@router.post("/grammar/check", response_model=GrammarCheckResponse)
async def check_grammar(
    payload: GrammarCheckRequest,
    manager: AIProviderManager = Depends(get_provider_manager),
) -> GrammarCheckResponse:
    """Instant standalone grammar correction & natural phrasing suggestions."""
    level: EnglishLevel = payload.level
    try:
        result = await manager.generate_tutor_reply(
            level=level,
            topic="Grammar Correction",
            history=[],
            user_message=payload.sentence.strip(),
            requested_provider=payload.provider,
            model_override=payload.model_override,
            enable_fallback=payload.enable_fallback,
            grammar_only=True,
        )
    except AllProvidersFailedError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "message": "No configured free AI provider could check grammar right now.",
                "attempts": exc.attempts,
            },
        ) from exc

    return GrammarCheckResponse(
        grammar_correction=result.structured.grammar_correction,
        natural_alternatives=result.structured.natural_alternatives,
        vocabulary_suggestions=result.structured.vocabulary_suggestions,
        provider_used=result.provider_used,
        model_used=result.model_used,
        fallback_used=result.fallback_used,
    )
