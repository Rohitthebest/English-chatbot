"""Unit tests for pronunciation scoring and daily challenges."""

from __future__ import annotations

from datetime import date

from app.services.challenges import get_challenges_for_today
from app.services.pronunciation import evaluate_pronunciation


def test_pronunciation_exact_match() -> None:
    accuracy, words, summary, _tip = evaluate_pronunciation(
        "Hello, nice to meet you today.",
        "hello nice to meet you today",
    )
    assert accuracy == 100.0
    assert all(w.status == "matched" for w in words)
    assert "Excellent" in summary


def test_pronunciation_partial_and_missed_words() -> None:
    accuracy, words, _summary, tip = evaluate_pronunciation(
        "Could I have a glass of water please",
        "Could I have a glass water",
    )
    assert 60.0 <= accuracy < 90.0
    statuses = {w.target_word.lower(): w.status for w in words}
    assert statuses["could"] == "matched"
    assert statuses["please"] == "missed"
    assert tip


def test_daily_challenges_filter_by_level() -> None:
    items, featured = get_challenges_for_today(
        completed_ids_today={"daily-beg-coffee"},
        level="beginner",
        today=date(2026, 12, 12),
    )
    assert len(items) >= 3
    assert all(item.level == "beginner" for item in items)
    assert featured.level == "beginner"
