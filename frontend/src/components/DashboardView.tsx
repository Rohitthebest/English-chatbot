import { useEffect, useState } from 'react';
import { Award, BookOpen, Flame, MessageSquare, Mic, RefreshCw } from 'lucide-react';
import { api } from '../api/client';
import type { ProgressDashboard } from '../types';

interface DashboardViewProps {
  refreshToken: number;
}

export function DashboardView({ refreshToken }: DashboardViewProps) {
  const [data, setData] = useState<ProgressDashboard | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadProgress = async () => {
    try {
      setError(null);
      const res = await api.getProgress();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load progress');
    }
  };

  useEffect(() => {
    void loadProgress();
  }, [refreshToken]);

  return (
    <div className="scroller h-full p-5 sm:p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold">Learning Progress Dashboard</h1>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Track your speaking fluency, pronunciation accuracy, vocabulary growth, and daily streaks.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadProgress()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold hover:bg-[var(--bg-subtle)]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </button>
        </header>

        {error && (
          <p role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-500">
            {error}
          </p>
        )}

        {data && (
          <>
            <section aria-label="Key learning metrics" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-sm">
                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                  <span>Daily Challenge Streak</span>
                  <Flame className="h-4 w-4 text-orange-500" aria-hidden="true" />
                </div>
                <p className="mt-2 text-2xl font-bold">{data.daily_streak_days} day(s)</p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  {data.challenges_completed_total} total challenges done
                </p>
              </div>

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-sm">
                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                  <span>Messages Practiced</span>
                  <MessageSquare className="h-4 w-4 text-blue-500" aria-hidden="true" />
                </div>
                <p className="mt-2 text-2xl font-bold">{data.total_user_messages}</p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  {data.voice_messages_count} spoken · {data.text_messages_count} typed
                </p>
              </div>

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-sm">
                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                  <span>Avg Fluency &amp; Pronunciation</span>
                  <Mic className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                </div>
                <p className="mt-2 text-2xl font-bold">{data.average_fluency_score}/100</p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Pronunciation avg: {data.average_pronunciation_score}% ({data.pronunciation_attempts_count} drills)
                </p>
              </div>

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-sm">
                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                  <span>Vocabulary Mastered</span>
                  <BookOpen className="h-4 w-4 text-purple-500" aria-hidden="true" />
                </div>
                <p className="mt-2 text-2xl font-bold">
                  {data.vocabulary_mastered} / {data.vocabulary_total}
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  {data.total_conversations} total practice sessions
                </p>
              </div>
            </section>

            <div className="grid gap-6 lg:grid-cols-2">
              <section aria-labelledby="fluency-trend-heading" className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-sm">
                <h2 id="fluency-trend-heading" className="flex items-center gap-2 text-sm font-bold">
                  <Award className="h-4 w-4 text-blue-500" aria-hidden="true" />
                  Recent Fluency Scores
                </h2>
                {data.recent_fluency_trend.length === 0 ? (
                  <p className="mt-4 text-xs text-[var(--text-secondary)]">
                    Chat with the AI tutor to build your fluency score history.
                  </p>
                ) : (
                  <div className="mt-4 flex h-36 items-end gap-2">
                    {data.recent_fluency_trend.map((pt) => (
                      <div key={pt.id} className="flex flex-1 flex-col items-center gap-1">
                        <span className="text-[10px] font-semibold">{pt.score}</span>
                        <div
                          className="w-full max-w-8 rounded-t-md bg-blue-600/80"
                          style={{ height: `${Math.max(12, pt.score)}%` }}
                          title={`Fluency ${pt.score}/100 (${pt.provider})`}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section aria-labelledby="level-breakdown-heading" className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-sm">
                <h2 id="level-breakdown-heading" className="text-sm font-bold">
                  Recent Pronunciation Drills
                </h2>
                {data.recent_pronunciation_attempts.length === 0 ? (
                  <p className="mt-4 text-xs text-[var(--text-secondary)]">
                    Complete a drill in Pronunciation Lab to see results here.
                  </p>
                ) : (
                  <table className="mt-3 w-full text-left text-xs">
                    <caption className="visually-hidden">Recent pronunciation scores</caption>
                    <thead>
                      <tr className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                        <th scope="col" className="pb-2 font-semibold">Phrase</th>
                        <th scope="col" className="pb-2 font-semibold">Level</th>
                        <th scope="col" className="pb-2 text-right font-semibold">Accuracy</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {data.recent_pronunciation_attempts.map((row) => (
                        <tr key={row.id}>
                          <td className="max-w-52 truncate py-2 pr-2">{row.target_phrase}</td>
                          <td className="py-2 capitalize">{row.level}</td>
                          <td className="py-2 text-right font-semibold">{row.accuracy_score}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
