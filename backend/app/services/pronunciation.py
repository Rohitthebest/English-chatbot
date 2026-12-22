"""Pronunciation evaluation service using word alignment and phonetic similarity."""

from __future__ import annotations

import re
from difflib import SequenceMatcher

from app.config import EnglishLevel
from app.schemas import WordMatchResult

PRONUNCIATION_DRILLS: dict[EnglishLevel, list[dict[str, str]]] = {
    "beginner": [
        {
            "id": "beg-1",
            "phrase": "Hello, nice to meet you today.",
            "focus": "Clear vowel sounds in 'nice' and 'meet', and friendly rising/falling tone.",
        },
        {
            "id": "beg-2",
            "phrase": "Could I have a glass of water, please?",
            "focus": "Link 'Could I' smoothly and pronounce the 'th/v' contrast in 'of' clearly.",
        },
        {
            "id": "beg-3",
            "phrase": "I usually wake up at seven in the morning.",
            "focus": "Practice the 'zh' sound in 'usually' and link 'wake up'.",
        },
        {
            "id": "beg-4",
            "phrase": "Thank you very much for your help.",
            "focus": "Place your tongue gently between your teeth for 'th' in 'thank'.",
        },
    ],
    "intermediate": [
        {
            "id": "int-1",
            "phrase": "I am really looking forward to the weekend trip.",
            "focus": "Keep steady rhythm and stress 'really', 'forward', and 'weekend'.",
        },
        {
            "id": "int-2",
            "phrase": "Would you mind explaining that point one more time?",
            "focus": "Polite question intonation and clear '-ing' ending in 'explaining'.",
        },
        {
            "id": "int-3",
            "phrase": "Although it rained earlier, the weather became pleasant.",
            "focus": "Contrast voiced 'th' in 'although' and 'the' with soft 's' in 'pleasant'.",
        },
        {
            "id": "int-4",
            "phrase": "I decided to schedule a short meeting tomorrow morning.",
            "focus": "Stress the first syllable in 'schedule' and 'morning'.",
        },
    ],
    "advanced": [
        {
            "id": "adv-1",
            "phrase": "Thorough preparation significantly strengthens your confidence during interviews.",
            "focus": "Articulate 'thorough' (/ˈθɜːroʊ/), 'significantly', and 'strengths' cleanly.",
        },
        {
            "id": "adv-2",
            "phrase": "From my perspective, collaborating early prevents costly misunderstandings.",
            "focus": "Natural thought-group pause after 'perspective' and clear '-ing' endings.",
        },
        {
            "id": "adv-3",
            "phrase": "Nevertheless, we should carefully evaluate every practical alternative.",
            "focus": "Primary stress on 'less' in 'nevertheless' and 'val' in 'evaluate'.",
        },
    ],
}


def _normalize_words(text: str) -> list[tuple[str, str]]:
    """Return list of (display_word, normalized_alpha_word) pairs."""
    tokens = re.findall(r"[A-Za-z0-9']+", text)
    return [(tok, re.sub(r"[^a-z0-9]", "", tok.lower())) for tok in tokens if re.sub(r"[^a-z0-9]", "", tok.lower())]


def evaluate_pronunciation(target_phrase: str, spoken_text: str) -> tuple[float, list[WordMatchResult], str, str]:
    """Compare spoken transcript against target phrase using sequence alignment."""
    target_pairs = _normalize_words(target_phrase)
    spoken_pairs = _normalize_words(spoken_text)

    if not target_pairs:
        return 0.0, [], "No target words found.", "Enter an English sentence to practice."

    target_norms = [norm for _, norm in target_pairs]
    spoken_norms = [norm for _, norm in spoken_pairs]

    matcher = SequenceMatcher(None, target_norms, spoken_norms)
    word_results: list[WordMatchResult] = []
    score_sum = 0.0

    for tag, i1, i2, j1, j2 in matcher.get_opcodes():
        if tag == "equal":
            for offset in range(i2 - i1):
                word_results.append(
                    WordMatchResult(
                        target_word=target_pairs[i1 + offset][0],
                        spoken_word=spoken_pairs[j1 + offset][0],
                        status="matched",
                    )
                )
                score_sum += 1.0
        elif tag == "replace":
            span = max(i2 - i1, j2 - j1)
            for offset in range(i2 - i1):
                t_disp, t_norm = target_pairs[i1 + offset]
                s_idx = j1 + offset
                if s_idx < j2:
                    s_disp, s_norm = spoken_pairs[s_idx]
                    sim = SequenceMatcher(None, t_norm, s_norm).ratio()
                    if sim >= 0.65:
                        word_results.append(
                            WordMatchResult(target_word=t_disp, spoken_word=s_disp, status="close")
                        )
                        score_sum += 0.6
                    else:
                        word_results.append(
                            WordMatchResult(target_word=t_disp, spoken_word=s_disp, status="missed")
                        )
                else:
                    word_results.append(
                        WordMatchResult(target_word=t_disp, spoken_word=None, status="missed")
                    )
            _ = span
        elif tag == "delete":
            for idx in range(i1, i2):
                word_results.append(
                    WordMatchResult(target_word=target_pairs[idx][0], spoken_word=None, status="missed")
                )
        # 'insert' (extra spoken words) are not penalized heavily unless target words were missed

    accuracy = round((score_sum / len(target_pairs)) * 100.0, 1)
    missed = [w.target_word for w in word_results if w.status == "missed"]
    close = [w.target_word for w in word_results if w.status == "close"]

    if accuracy >= 90:
        summary = "Excellent clarity! Your pronunciation matched almost every word accurately."
        tip = "Try reading the same sentence once more at a natural conversational speed."
    elif accuracy >= 70:
        summary = "Good job! Most of your sentence was clear and easy to understand."
        focus_words = ", ".join((missed + close)[:3])
        tip = (
            f"Slow down slightly on: {focus_words}. Listen to the audio model again and repeat."
            if focus_words
            else "Keep a steady rhythm between stressed words."
        )
    else:
        summary = "Nice effort! Speaking slowly word by word will help recognition and clarity."
        focus_words = ", ".join((missed + close)[:4])
        tip = (
            f"Practice these words individually first: {focus_words}."
            if focus_words
            else "Listen at 0.8x speed and repeat each short phrase aloud."
        )

    return accuracy, word_results, summary, tip
