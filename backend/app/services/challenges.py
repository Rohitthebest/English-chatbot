"""Curated daily English speaking challenges across Beginner, Intermediate, and Advanced levels."""

from __future__ import annotations

from datetime import date

from app.config import EnglishLevel
from app.schemas import DailyChallengeItem

CHALLENGES: list[dict[str, object]] = [
    # Beginner
    {
        "id": "daily-beg-coffee",
        "title": "Ordering at a Café",
        "level": "beginner",
        "scenario": "You are at a friendly neighborhood coffee shop ordering a drink and a snack.",
        "starter_question": "Welcome to Sunny Café! What would you like to drink today?",
        "key_phrases": ["Could I have...", "I'd like a...", "For here or to go", "Thank you so much"],
        "goal": "Order one drink, ask for a size, and say whether it is for here or to go.",
    },
    {
        "id": "daily-beg-morning",
        "title": "Your Morning Routine",
        "level": "beginner",
        "scenario": "Tell your English tutor about what you usually do after waking up.",
        "starter_question": "Good morning! What is the first thing you usually do after you wake up?",
        "key_phrases": ["I usually...", "First, I...", "After that...", "At around 8 o'clock"],
        "goal": "Describe at least 3 daily habits using simple present tense.",
    },
    {
        "id": "daily-beg-directions",
        "title": "Asking for Directions",
        "level": "beginner",
        "scenario": "You are visiting a new city and looking for the train station.",
        "starter_question": "Hi there! You look a little lost. Where are you trying to go?",
        "key_phrases": ["Excuse me, where is...", "Go straight ahead", "Turn left at...", "How far is it?"],
        "goal": "Ask politely how to get to the train station and thank the person.",
    },
    # Intermediate
    {
        "id": "daily-int-weekend",
        "title": "Sharing Weekend Plans",
        "level": "intermediate",
        "scenario": "Chat with a coworker on Friday afternoon about weekend plans and hobbies.",
        "starter_question": "It's finally Friday! Do you have anything fun planned for this weekend?",
        "key_phrases": ["I'm planning to...", "If the weather is nice...", "I've been meaning to...", "How about you?"],
        "goal": "Explain your plans, give a reason why, and ask one follow-up question.",
    },
    {
        "id": "daily-int-support",
        "title": "Solving a Delivery Delay",
        "level": "intermediate",
        "scenario": "Your online order arrived two days late and one item is missing.",
        "starter_question": "Hello, customer support speaking. How can I help you with your order today?",
        "key_phrases": ["I ordered ... two days ago", "Unfortunately, one item is missing", "Could you check...", "I would appreciate..."],
        "goal": "Explain the issue politely and clearly request a replacement or refund.",
    },
    {
        "id": "daily-int-movie",
        "title": "Recommending a Movie or Book",
        "level": "intermediate",
        "scenario": "Recommend a story you enjoyed recently without giving away the ending.",
        "starter_question": "I need something good to watch tonight. What movie or show did you enjoy recently?",
        "key_phrases": ["It's about...", "What I liked most was...", "The main character...", "I'd definitely recommend it because..."],
        "goal": "Summarize the plot in 3-4 sentences and explain why someone should watch it.",
    },
    # Advanced
    {
        "id": "daily-adv-interview",
        "title": "Job Interview: Overcoming a Challenge",
        "level": "advanced",
        "scenario": "Answer a behavioral interview question using clear structure (Situation, Action, Result).",
        "starter_question": "Tell me about a challenging problem you solved recently and what you learned from it.",
        "key_phrases": ["The biggest challenge was...", "To address this, I...", "As a result...", "Looking back, I realized..."],
        "goal": "Deliver a structured, confident 4-6 sentence story with measurable impact.",
    },
    {
        "id": "daily-adv-disagree",
        "title": "Polite Disagreement in a Meeting",
        "level": "advanced",
        "scenario": "Your teammate suggests launching a feature without user testing. Express a different view diplomatically.",
        "starter_question": "I think we should skip user testing this week and ship straight to everyone. What do you think?",
        "key_phrases": ["I see where you're coming from, however...", "Have we considered...", "A practical compromise might be...", "From a user's perspective..."],
        "goal": "Acknowledge the teammate's point, share a risk clearly, and propose an alternative.",
    },
    {
        "id": "daily-adv-tech",
        "title": "Explaining a Complex Topic Simply",
        "level": "advanced",
        "scenario": "Explain how AI or your favorite hobby works to a curious 12-year-old.",
        "starter_question": "I keep hearing about your favorite subject, but I don't really get it. Can you explain it simply?",
        "key_phrases": ["Think of it like...", "In simple terms...", "The key difference is...", "For example..."],
        "goal": "Use an analogy and avoid jargon while keeping the explanation engaging.",
    },
]


def get_challenges_for_today(
    completed_ids_today: set[str],
    level: EnglishLevel | None = None,
    today: date | None = None,
) -> tuple[list[DailyChallengeItem], DailyChallengeItem]:
    """Return all curated challenges and pick today's featured daily challenge."""
    current_date = today or date.today()
    items = [
        DailyChallengeItem(
            id=str(c["id"]),
            title=str(c["title"]),
            level=c["level"],  # type: ignore[arg-type]
            scenario=str(c["scenario"]),
            starter_question=str(c["starter_question"]),
            key_phrases=list(c["key_phrases"]),  # type: ignore[arg-type]
            goal=str(c["goal"]),
            completed_today=str(c["id"]) in completed_ids_today,
        )
        for c in CHALLENGES
        if level is None or c["level"] == level
    ]
    if not items:
        items = get_challenges_for_today(completed_ids_today, level=None, today=current_date)[0]

    index = current_date.toordinal() % len(items)
    return items, items[index]
