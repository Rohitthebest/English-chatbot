import { useEffect, useState } from 'react';
import { CheckCircle2, Mic, MicOff, RefreshCw, Volume2 } from 'lucide-react';
import { api } from '../api/client';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition';
import type {
  EnglishLevel,
  PronunciationDrill,
  PronunciationEvaluateResponse,
  SttEngine,
} from '../types';

interface PronunciationViewProps {
  level: EnglishLevel;
  sttEngine: SttEngine;
  whisperAvailable: boolean;
  onSpeakText: (text: string, customRate?: number) => void;
  onProgressChanged: () => void;
}

export function PronunciationView({
  level,
  sttEngine,
  whisperAvailable,
  onSpeakText,
  onProgressChanged,
}: PronunciationViewProps) {
  const [drills, setDrills] = useState<PronunciationDrill[]>([]);
  const [targetPhrase, setTargetPhrase] = useState('');
  const [focusNote, setFocusNote] = useState('');
  const [spokenText, setSpokenText] = useState('');
  const [evaluation, setEvaluation] = useState<PronunciationEvaluateResponse | null>(null);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getPronunciationDrills(level)
      .then((data) => {
        if (!active) return;
        const list = data[level] ?? [];
        setDrills(list);
        if (list.length > 0) {
          setTargetPhrase(list[0].phrase);
          setFocusNote(list[0].focus);
          setEvaluation(null);
          setSpokenText('');
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load drills');
      });
    return () => {
      active = false;
    };
  }, [level]);

  const handleEvaluate = async (textToCheck: string) => {
    const cleanTarget = targetPhrase.trim();
    const cleanSpoken = textToCheck.trim();
    if (!cleanTarget || !cleanSpoken) return;
    setIsEvaluating(true);
    setError(null);
    try {
      const result = await api.evaluatePronunciation({
        target_phrase: cleanTarget,
        spoken_text: cleanSpoken,
        level,
      });
      setEvaluation(result);
      onProgressChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Evaluation failed');
    } finally {
      setIsEvaluating(false);
    }
  };

  const {
    isListening,
    isTranscribing,
    interimTranscript,
    error: sttError,
    startListening,
  } = useSpeechRecognition({
    engine: sttEngine,
    whisperAvailable,
    onFinalTranscript: (recognized) => {
      setSpokenText(recognized);
      void handleEvaluate(recognized);
    },
  });

  return (
    <div className="scroller h-full p-5 sm:p-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <header>
          <h1 className="text-xl font-bold">Pronunciation Practice Lab</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Listen to the target sentence, speak it aloud, and check word-by-word pronunciation accuracy.
          </p>
        </header>

        <section aria-labelledby="drill-picker-heading" className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-sm">
          <h2 id="drill-picker-heading" className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Choose a {level} Practice Sentence
          </h2>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
            {drills.map((drill) => {
              const selected = drill.phrase === targetPhrase;
              return (
                <button
                  key={drill.id}
                  type="button"
                  onClick={() => {
                    setTargetPhrase(drill.phrase);
                    setFocusNote(drill.focus);
                    setEvaluation(null);
                    setSpokenText('');
                  }}
                  className={`rounded-xl border p-3 text-left transition ${
                    selected
                      ? 'border-blue-500 bg-blue-500/10'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-blue-400'
                  }`}
                >
                  <p className="text-sm font-medium">{drill.phrase}</p>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">{drill.focus}</p>
                </button>
              );
            })}
          </div>
        </section>

        <section aria-labelledby="active-phrase-heading" className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-sm">
          <h2 id="active-phrase-heading" className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Target Sentence (Editable)
          </h2>
          <label htmlFor="target-phrase-input" className="visually-hidden">
            Target phrase to pronounce
          </label>
          <textarea
            id="target-phrase-input"
            rows={2}
            value={targetPhrase}
            onChange={(e) => {
              setTargetPhrase(e.target.value);
              setFocusNote('');
            }}
            className="mt-2 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-base font-medium"
          />
          {focusNote && (
            <p className="mt-2 text-xs text-[var(--text-secondary)]">
              <strong>Focus:</strong> {focusNote}
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onSpeakText(targetPhrase)}
              disabled={!targetPhrase.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2 text-xs font-semibold hover:opacity-85"
            >
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              Listen (Normal)
            </button>
            <button
              type="button"
              onClick={() => onSpeakText(targetPhrase, 0.75)}
              disabled={!targetPhrase.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2 text-xs font-semibold hover:opacity-85"
            >
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              Listen Slowly (0.75x)
            </button>
            <button
              type="button"
              onClick={startListening}
              disabled={!targetPhrase.trim() || isTranscribing}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white shadow-sm ${
                isListening ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              {isListening ? 'Stop Recording' : 'Speak & Check'}
            </button>
          </div>

          {interimTranscript && (
            <p className="mt-3 text-xs italic text-blue-600 dark:text-blue-400">
              Listening: “{interimTranscript}”
            </p>
          )}

          <div className="mt-4">
            <label htmlFor="spoken-transcript-input" className="block text-xs font-medium text-[var(--text-secondary)]">
              Recognized Speech (or test manually)
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                id="spoken-transcript-input"
                type="text"
                value={spokenText}
                onChange={(e) => setSpokenText(e.target.value)}
                placeholder="Your spoken words appear here..."
                className="min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm"
              />
              <button
                type="button"
                disabled={!spokenText.trim() || isEvaluating}
                onClick={() => void handleEvaluate(spokenText)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Score
              </button>
            </div>
          </div>

          {(error || sttError) && (
            <p role="alert" className="mt-3 text-xs text-red-600 dark:text-red-400">
              {error || sttError}
            </p>
          )}
        </section>

        {evaluation && (
          <section aria-labelledby="pron-result-heading" className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="pron-result-heading" className="inline-flex items-center gap-2 text-base font-bold">
                <CheckCircle2 className="h-5 w-5 text-emerald-500" aria-hidden="true" />
                Pronunciation Score: {evaluation.accuracy_score}%
              </h2>
              <span className="rounded-full bg-[var(--bg-subtle)] px-3 py-1 text-xs font-medium">
                {evaluation.word_results.filter((w) => w.status === 'matched').length} /{' '}
                {evaluation.word_results.length} words clear
              </span>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {evaluation.word_results.map((word, idx) => {
                const badgeClass =
                  word.status === 'matched'
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : word.status === 'close'
                      ? 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : 'border-red-500/40 bg-red-500/15 text-red-700 dark:text-red-300';
                return (
                  <span key={idx} className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${badgeClass}`}>
                    {word.target_word}
                    {word.status !== 'matched' && word.spoken_word && (
                      <span className="ml-1 font-normal opacity-80">(heard: {word.spoken_word})</span>
                    )}
                  </span>
                );
              })}
            </div>

            <p className="mt-4 text-sm">{evaluation.feedback_summary}</p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              <strong>Coach Tip:</strong> {evaluation.tip}
            </p>
          </section>
        )}
      </div>
    </div>
  );
}
