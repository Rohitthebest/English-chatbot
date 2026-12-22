"""English Tutor system prompts and resilient JSON response parser."""

from __future__ import annotations

import json
import re
from typing import Any

from app.config import EnglishLevel
from app.schemas import (
    GrammarFeedback,
    GrammarMistake,
    TutorStructuredReply,
    VocabularySuggestion,
)

LEVEL_GUIDANCE: dict[EnglishLevel, str] = {
    "beginner": (
        "The learner is a BEGINNER (A1-A2). Use very simple, short sentences and common everyday words. "
        "Keep explanations brief and encouraging. Correct only the most important 1-2 grammar mistakes."
    ),
    "intermediate": (
        "The learner is INTERMEDIATE (B1-B2). Use clear, natural conversational English with everyday idioms. "
        "Explain grammar mistakes clearly and suggest smoother, more natural phrasing."
    ),
    "advanced": (
        "The learner is ADVANCED (C1-C2). Use rich, natural English. Point out subtle grammar, preposition, "
        "article, tone, or word-choice improvements, and offer polished native-level alternatives."
    ),
}


def build_tutor_system_prompt(level: EnglishLevel, topic: str) -> str:
    """Build the system instruction for the English-speaking tutor."""
    guidance = LEVEL_GUIDANCE.get(level, LEVEL_GUIDANCE["beginner"])
    return f"""You are Alex, a warm, patient, friendly AI English-speaking tutor.

Learner Level: {level.upper()}
{guidance}
Current Practice Topic: {topic}

Strict Tutoring Rules:
1. Reply in natural, clear English suited to the learner's level.
2. Keep your conversational reply concise (2-4 sentences) and ALWAYS ask ONLY ONE clear follow-up question at the end to encourage the learner to keep speaking.
3. Gently check the learner's latest message for grammar, spelling, or phrasing mistakes. Explain each mistake in very simple language.
4. If the learner's sentence was already correct, set has_errors to false and include short praise.
5. Provide 1-2 natural alternative sentences showing how a friendly native speaker would say the same idea.
6. Suggest 1-2 useful vocabulary words or phrases related to this conversation, with simple meanings and short example sentences.
7. Add one short, practical pronunciation tip when helpful (e.g., word stress, linking, or a tricky sound).
8. Estimate a supportive fluency_score between 55 and 100 based on clarity and grammar.

Respond ONLY with valid JSON matching this exact schema (no markdown fences, no extra text):
{{
  "reply": "Your friendly response ending with ONE question?",
  "grammar_correction": {{
    "has_errors": true,
    "corrected_sentence": "The corrected version of what the user said.",
    "mistakes": [
      {{
        "original": "wrong phrase",
        "correction": "right phrase",
        "explanation": "Simple 1-sentence reason why."
      }}
    ],
    "praise": "Short encouraging note."
  }},
  "natural_alternatives": [
    "Natural way 1 to say it",
    "Natural way 2 to say it"
  ],
  "vocabulary_suggestions": [
    {{
      "word": "useful word",
      "meaning": "simple definition",
      "example": "Short example sentence using the word."
    }}
  ],
  "pronunciation_tip": "Helpful tip about stress or sound.",
  "fluency_score": 82
}}"""


def build_grammar_check_prompt(level: EnglishLevel) -> str:
    """Build a focused prompt for standalone instant grammar checking."""
    guidance = LEVEL_GUIDANCE.get(level, LEVEL_GUIDANCE["beginner"])
    return f"""You are a friendly English grammar coach.
{guidance}

Analyze the user's English sentence. Correct any grammar, spelling, tense, article, or preposition mistakes.
Explain every mistake in simple English, give 2 natural alternative sentences, and suggest 1-2 helpful vocabulary words.

Respond ONLY with valid JSON matching this schema:
{{
  "reply": "One short encouraging summary sentence.",
  "grammar_correction": {{
    "has_errors": true,
    "corrected_sentence": "Corrected sentence here.",
    "mistakes": [
      {{
        "original": "mistake",
        "correction": "fix",
        "explanation": "Simple explanation."
      }}
    ],
    "praise": "What the learner did well."
  }},
  "natural_alternatives": ["Alternative 1", "Alternative 2"],
  "vocabulary_suggestions": [
    {{
      "word": "word",
      "meaning": "simple meaning",
      "example": "Example sentence."
    }}
  ],
  "pronunciation_tip": "",
  "fluency_score": 85
}}"""


def _extract_json_candidate(raw_text: str) -> dict[str, Any] | None:
    """Extract a JSON object from model output, tolerating markdown code fences."""
    cleaned = raw_text.strip()
    if not cleaned:
        return None

    # Strip ```json ... ``` wrappers if present
    fence_match = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", cleaned, flags=re.DOTALL | re.IGNORECASE)
    if fence_match:
        cleaned = fence_match.group(1).strip()

    try:
        parsed = json.loads(cleaned)
        if isinstance(parsed, dict):
            return parsed
    except json.JSONDecodeError:
        pass

    # Fallback: find outermost { ... }
    first_brace = cleaned.find("{")
    last_brace = cleaned.rfind("}")
    if first_brace != -1 and last_brace > first_brace:
        snippet = cleaned[first_brace : last_brace + 1]
        try:
            parsed = json.loads(snippet)
            if isinstance(parsed, dict):
                return parsed
        except json.JSONDecodeError:
            return None
    return None


def parse_tutor_response(raw_text: str, user_sentence: str = "") -> TutorStructuredReply:
    """Parse AI output into TutorStructuredReply, falling back gracefully on plain text."""
    data = _extract_json_candidate(raw_text)
    if not data:
        text_reply = raw_text.strip() or "That's a great try! Could you tell me a little more about that?"
        return TutorStructuredReply(
            reply=text_reply,
            grammar_correction=GrammarFeedback(
                has_errors=False,
                corrected_sentence=user_sentence,
                mistakes=[],
                praise="Good effort! Keep practicing speaking in full sentences.",
            ),
            natural_alternatives=[],
            vocabulary_suggestions=[],
            pronunciation_tip="",
            fluency_score=82,
        )

    raw_grammar = data.get("grammar_correction")
    if not isinstance(raw_grammar, dict):
        raw_grammar = {}

    mistakes: list[GrammarMistake] = []
    raw_mistakes = raw_grammar.get("mistakes")
    if isinstance(raw_mistakes, list):
        for item in raw_mistakes[:5]:
            if isinstance(item, dict) and (item.get("original") or item.get("correction")):
                mistakes.append(
                    GrammarMistake(
                        original=str(item.get("original", "")),
                        correction=str(item.get("correction", "")),
                        explanation=str(item.get("explanation", "Use this form for natural English.")),
                    )
                )

    has_errors = bool(raw_grammar.get("has_errors", len(mistakes) > 0))
    corrected_sentence = str(raw_grammar.get("corrected_sentence") or user_sentence).strip()
    praise = str(raw_grammar.get("praise") or ("Great job! Your sentence sounds natural." if not has_errors else "Nice try! Here is a small improvement."))

    alternatives: list[str] = []
    raw_alts = data.get("natural_alternatives")
    if isinstance(raw_alts, list):
        alternatives = [str(a).strip() for a in raw_alts if str(a).strip()][:3]

    vocab: list[VocabularySuggestion] = []
    raw_vocab = data.get("vocabulary_suggestions")
    if isinstance(raw_vocab, list):
        for item in raw_vocab[:3]:
            if isinstance(item, dict) and item.get("word"):
                vocab.append(
                    VocabularySuggestion(
                        word=str(item["word"]).strip(),
                        meaning=str(item.get("meaning", "")).strip(),
                        example=str(item.get("example", "")).strip(),
                    )
                )

    raw_score = data.get("fluency_score", 85)
    try:
        fluency_score = max(0, min(100, int(raw_score)))
    except (TypeError, ValueError):
        fluency_score = 85

    reply = str(data.get("reply") or "").strip()
    if not reply:
        reply = "Nice job practicing today! What would you like to talk about next?"

    return TutorStructuredReply(
        reply=reply,
        grammar_correction=GrammarFeedback(
            has_errors=has_errors,
            corrected_sentence=corrected_sentence,
            mistakes=mistakes,
            praise=praise,
        ),
        natural_alternatives=alternatives,
        vocabulary_suggestions=vocab,
        pronunciation_tip=str(data.get("pronunciation_tip") or "").strip(),
        fluency_score=fluency_score,
    )
