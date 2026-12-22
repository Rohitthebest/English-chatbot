"""Pronunciation drills, daily speaking challenges, and vocabulary bank endpoints."""

from __future__ import annotations

import json
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.config import EnglishLevel
from app.database import get_db
from app.models import ChallengeCompletion, PronunciationAttempt, VocabularyItem
from app.schemas import (
    ChallengeCompleteRequest,
    DailyChallengeItem,
    PronunciationEvaluateRequest,
    PronunciationEvaluateResponse,
    VocabularyCreate,
    VocabularyOut,
)
from app.services.challenges import get_challenges_for_today
from app.services.pronunciation import PRONUNCIATION_DRILLS, evaluate_pronunciation

router = APIRouter(prefix="/api", tags=["practice"])


@router.get("/pronunciation/drills")
def get_pronunciation_drills(
    level: EnglishLevel | None = Query(default=None),
) -> dict[str, list[dict[str, str]]]:
    """Return curated pronunciation practice sentences grouped by level."""
    if level:
        return {level: PRONUNCIATION_DRILLS.get(level, [])}
    return {k: v for k, v in PRONUNCIATION_DRILLS.items()}


@router.post("/pronunciation/evaluate", response_model=PronunciationEvaluateResponse)
def evaluate_pronunciation_attempt(
    payload: PronunciationEvaluateRequest,
    db: Session = Depends(get_db),
) -> PronunciationEvaluateResponse:
    """Score spoken transcript against target phrase and save attempt."""
    accuracy, word_results, summary, tip = evaluate_pronunciation(
        payload.target_phrase, payload.spoken_text
    )

    attempt = PronunciationAttempt(
        target_phrase=payload.target_phrase.strip(),
        spoken_text=payload.spoken_text.strip(),
        accuracy_score=accuracy,
        level=payload.level,
        word_feedback_json=json.dumps([w.model_dump() for w in word_results]),
    )
    db.add(attempt)
    db.commit()
    db.refresh(attempt)

    return PronunciationEvaluateResponse(
        id=attempt.id,
        target_phrase=attempt.target_phrase,
        spoken_text=attempt.spoken_text,
        accuracy_score=attempt.accuracy_score,
        level=attempt.level,
        word_results=word_results,
        feedback_summary=summary,
        tip=tip,
        created_at=attempt.created_at,
    )


@router.get("/challenges/daily")
def get_daily_challenges(
    level: EnglishLevel | None = Query(default=None),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    """Return today's featured daily challenge plus all practice challenges."""
    today_str = date.today().isoformat()
    completed_today_rows = (
        db.query(ChallengeCompletion.challenge_id)
        .filter(ChallengeCompletion.challenge_date == today_str)
        .all()
    )
    completed_ids = {row[0] for row in completed_today_rows}
    all_items, featured = get_challenges_for_today(completed_ids, level=level)
    return {
        "date": today_str,
        "featured": featured.model_dump(),
        "challenges": [item.model_dump() for item in all_items],
    }


@router.post("/challenges/complete")
def complete_daily_challenge(
    payload: ChallengeCompleteRequest,
    db: Session = Depends(get_db),
) -> dict[str, object]:
    """Record completion of a daily speaking challenge for today."""
    today_str = date.today().isoformat()
    existing = (
        db.query(ChallengeCompletion)
        .filter(
            ChallengeCompletion.challenge_id == payload.challenge_id,
            ChallengeCompletion.challenge_date == today_str,
        )
        .first()
    )
    if existing:
        return {"status": "already_completed", "date": today_str, "challenge_id": payload.challenge_id}

    completion = ChallengeCompletion(
        challenge_id=payload.challenge_id,
        challenge_date=today_str,
        level=payload.level,
        conversation_id=payload.conversation_id,
    )
    db.add(completion)
    db.commit()
    return {"status": "completed", "date": today_str, "challenge_id": payload.challenge_id}


@router.get("/vocabulary", response_model=list[VocabularyOut])
def list_vocabulary(db: Session = Depends(get_db)) -> list[VocabularyOut]:
    """List saved vocabulary words ordered newest first."""
    items = db.query(VocabularyItem).order_by(desc(VocabularyItem.created_at)).all()
    return [
        VocabularyOut(
            id=item.id,
            word=item.word,
            meaning=item.meaning,
            example_sentence=item.example_sentence,
            level=item.level,
            mastered=item.mastered,
            created_at=item.created_at,
        )
        for item in items
    ]


@router.post("/vocabulary", response_model=VocabularyOut, status_code=status.HTTP_201_CREATED)
def add_vocabulary(payload: VocabularyCreate, db: Session = Depends(get_db)) -> VocabularyOut:
    """Save a vocabulary word (deduplicates case-insensitively)."""
    clean_word = payload.word.strip()
    existing = (
        db.query(VocabularyItem)
        .filter(VocabularyItem.word.ilike(clean_word))
        .first()
    )
    if existing:
        existing.meaning = payload.meaning.strip() or existing.meaning
        if payload.example_sentence.strip():
            existing.example_sentence = payload.example_sentence.strip()
        db.commit()
        db.refresh(existing)
        return VocabularyOut(
            id=existing.id,
            word=existing.word,
            meaning=existing.meaning,
            example_sentence=existing.example_sentence,
            level=existing.level,
            mastered=existing.mastered,
            created_at=existing.created_at,
        )

    item = VocabularyItem(
        word=clean_word,
        meaning=payload.meaning.strip(),
        example_sentence=payload.example_sentence.strip(),
        level=payload.level,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return VocabularyOut(
        id=item.id,
        word=item.word,
        meaning=item.meaning,
        example_sentence=item.example_sentence,
        level=item.level,
        mastered=item.mastered,
        created_at=item.created_at,
    )


@router.patch("/vocabulary/{item_id}/toggle", response_model=VocabularyOut)
def toggle_vocabulary_mastered(item_id: int, db: Session = Depends(get_db)) -> VocabularyOut:
    """Toggle mastered status for a vocabulary item."""
    item = db.get(VocabularyItem, item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Vocabulary item not found")
    item.mastered = not item.mastered
    db.commit()
    db.refresh(item)
    return VocabularyOut(
        id=item.id,
        word=item.word,
        meaning=item.meaning,
        example_sentence=item.example_sentence,
        level=item.level,
        mastered=item.mastered,
        created_at=item.created_at,
    )


@router.delete("/vocabulary/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_vocabulary(item_id: int, db: Session = Depends(get_db)) -> None:
    """Delete a saved vocabulary item."""
    item = db.get(VocabularyItem, item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Vocabulary item not found")
    db.delete(item)
    db.commit()
