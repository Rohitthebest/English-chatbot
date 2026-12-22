"""Learning progress dashboard analytics endpoint."""

from __future__ import annotations

from datetime import date, timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import desc, func
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import (
    ChallengeCompletion,
    Conversation,
    Message,
    PronunciationAttempt,
    VocabularyItem,
)
from app.schemas import ProgressDashboardResponse

router = APIRouter(prefix="/api", tags=["progress"])


def _compute_daily_streak(date_strings: list[str]) -> int:
    """Calculate consecutive active challenge days ending today or yesterday."""
    unique_dates = {date.fromisoformat(d) for d in date_strings if d}
    if not unique_dates:
        return 0
    today = date.today()
    cursor = today if today in unique_dates else (today - timedelta(days=1))
    if cursor not in unique_dates:
        return 0
    streak = 0
    while cursor in unique_dates:
        streak += 1
        cursor -= timedelta(days=1)
    return streak


@router.get("/progress", response_model=ProgressDashboardResponse)
def get_learning_progress(db: Session = Depends(get_db)) -> ProgressDashboardResponse:
    """Aggregate learning statistics from saved practice sessions."""
    total_conversations = db.query(func.count(Conversation.id)).scalar() or 0
    total_user_messages = (
        db.query(func.count(Message.id)).filter(Message.role == "user").scalar() or 0
    )
    voice_messages = (
        db.query(func.count(Message.id))
        .filter(Message.role == "user", Message.input_mode == "voice")
        .scalar()
        or 0
    )
    text_messages = max(0, int(total_user_messages) - int(voice_messages))

    avg_fluency = (
        db.query(func.avg(Message.fluency_score))
        .filter(Message.role == "assistant", Message.fluency_score.is_not(None))
        .scalar()
    )
    avg_pronunciation = db.query(func.avg(PronunciationAttempt.accuracy_score)).scalar()
    pron_count = db.query(func.count(PronunciationAttempt.id)).scalar() or 0

    vocab_total = db.query(func.count(VocabularyItem.id)).scalar() or 0
    vocab_mastered = (
        db.query(func.count(VocabularyItem.id))
        .filter(VocabularyItem.mastered.is_(True))
        .scalar()
        or 0
    )

    challenge_rows = db.query(ChallengeCompletion.challenge_date).all()
    challenges_completed_total = len(challenge_rows)
    streak_days = _compute_daily_streak([r[0] for r in challenge_rows])

    level_rows = (
        db.query(Conversation.level, func.count(Conversation.id))
        .group_by(Conversation.level)
        .all()
    )
    level_breakdown = {"beginner": 0, "intermediate": 0, "advanced": 0}
    for lvl, cnt in level_rows:
        if lvl in level_breakdown:
            level_breakdown[lvl] = int(cnt)

    recent_fluency_msgs = (
        db.query(Message)
        .filter(Message.role == "assistant", Message.fluency_score.is_not(None))
        .order_by(desc(Message.created_at))
        .limit(12)
        .all()
    )
    recent_fluency_trend = [
        {
            "id": m.id,
            "score": int(m.fluency_score or 0),
            "provider": m.provider_used or "tutor",
            "created_at": m.created_at.isoformat(),
        }
        for m in reversed(recent_fluency_msgs)
    ]

    recent_pron_rows = (
        db.query(PronunciationAttempt)
        .order_by(desc(PronunciationAttempt.created_at))
        .limit(8)
        .all()
    )
    recent_pron = [
        {
            "id": p.id,
            "target_phrase": p.target_phrase,
            "accuracy_score": round(float(p.accuracy_score), 1),
            "level": p.level,
            "created_at": p.created_at.isoformat(),
        }
        for p in recent_pron_rows
    ]

    return ProgressDashboardResponse(
        total_conversations=int(total_conversations),
        total_user_messages=int(total_user_messages),
        voice_messages_count=int(voice_messages),
        text_messages_count=int(text_messages),
        average_fluency_score=round(float(avg_fluency or 0.0), 1),
        average_pronunciation_score=round(float(avg_pronunciation or 0.0), 1),
        pronunciation_attempts_count=int(pron_count),
        vocabulary_total=int(vocab_total),
        vocabulary_mastered=int(vocab_mastered),
        challenges_completed_total=challenges_completed_total,
        daily_streak_days=streak_days,
        level_breakdown=level_breakdown,
        recent_fluency_trend=recent_fluency_trend,
        recent_pronunciation_attempts=recent_pron,
    )
