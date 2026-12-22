import { useEffect, useState } from 'react';
import { CheckCircle2, Play, Sparkles, Volume2 } from 'lucide-react';
import { api } from '../api/client';
import type { DailyChallengeItem, EnglishLevel } from '../types';

interface ChallengesViewProps {
  level: EnglishLevel;
  onStartChallengeChat: (challenge: DailyChallengeItem) => void;
  onSpeakText: (text: string) => void;
  onProgressChanged: () => void;
}

export function ChallengesView({
  level,
  onStartChallengeChat,
  onSpeakText,
  onProgressChanged,
}: ChallengesViewProps) {
  const [featured, setFeatured] = useState<DailyChallengeItem | null>(null);
  const [challenges, setChallenges] = useState<DailyChallengeItem[]>([]);
  const [todayDate, setTodayDate] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loadChallenges = async () => {
    try {
      const data = await api.getDailyChallenges(level);
      setTodayDate(data.date);
      setFeatured(data.featured);
      setChallenges(data.challenges);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load daily challenges');
    }
  };

  useEffect(() => {
    void loadChallenges();
  }, [level]);

  const handleMarkComplete = async (challenge: DailyChallengeItem) => {
    await api.completeChallenge({ challenge_id: challenge.id, level: challenge.level });
    await loadChallenges();
    onProgressChanged();
  };

  return (
    <div className="scroller h-full p-5 sm:p-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <header>
          <h1 className="text-xl font-bold">Daily English Speaking Challenges</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Practical everyday speaking scenarios for <strong>{level}</strong> learners ({todayDate || 'Today'}).
          </p>
        </header>

        {error && (
          <p role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-500">
            {error}
          </p>
        )}

        {featured && (
          <section
            aria-labelledby="featured-challenge-title"
            className="rounded-2xl border-2 border-blue-500/40 bg-[var(--bg-surface)] p-6 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-600/15 px-3 py-1 text-xs font-semibold text-blue-600 dark:text-blue-400">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Today’s Featured Challenge
              </span>
              {featured.completed_today && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Completed Today
                </span>
              )}
            </div>

            <h2 id="featured-challenge-title" className="mt-3 text-lg font-bold">
              {featured.title}
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">{featured.scenario}</p>
            <p className="mt-2 text-xs">
              <strong>Goal:</strong> {featured.goal}
            </p>

            <div className="mt-3 rounded-xl bg-[var(--bg-subtle)] p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">Tutor Starter Prompt:</span>
                <button
                  type="button"
                  onClick={() => onSpeakText(featured.starter_question)}
                  className="inline-flex items-center gap-1 text-blue-600 hover:underline dark:text-blue-400"
                >
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Hear Prompt
                </button>
              </div>
              <p className="mt-1 text-sm italic">“{featured.starter_question}”</p>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {featured.key_phrases.map((phrase) => (
                <span
                  key={phrase}
                  className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs"
                >
                  {phrase}
                </span>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onStartChallengeChat(featured)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Practice This Challenge
              </button>
              {!featured.completed_today && (
                <button
                  type="button"
                  onClick={() => void handleMarkComplete(featured)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-2 text-xs font-semibold hover:opacity-85"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Mark Done
                </button>
              )}
            </div>
          </section>
        )}

        <section aria-labelledby="all-challenges-heading">
          <h2 id="all-challenges-heading" className="mb-3 text-sm font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            All {level} Scenarios
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {challenges.map((ch) => (
              <article
                key={ch.id}
                className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-sm"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold">{ch.title}</h3>
                    {ch.completed_today && (
                      <CheckCircle2 className="h-4 w-4 text-emerald-500" aria-label="Completed today" />
                    )}
                  </div>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">{ch.scenario}</p>
                  <p className="mt-2 text-xs">
                    <strong>Goal:</strong> {ch.goal}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onStartChallengeChat(ch)}
                    className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <Play className="h-3 w-3" aria-hidden="true" />
                    Start Roleplay
                  </button>
                  {!ch.completed_today && (
                    <button
                      type="button"
                      onClick={() => void handleMarkComplete(ch)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium hover:opacity-85"
                    >
                      Mark Done
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
