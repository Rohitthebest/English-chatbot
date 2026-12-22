import { useEffect, useState } from 'react';
import { BookOpen, CheckCircle2, Plus, Trash2, Volume2 } from 'lucide-react';
import { api } from '../api/client';
import type { EnglishLevel, VocabularyItem } from '../types';

interface VocabularyViewProps {
  level: EnglishLevel;
  onSpeakText: (text: string) => void;
  onProgressChanged: () => void;
}

export function VocabularyView({ level, onSpeakText, onProgressChanged }: VocabularyViewProps) {
  const [items, setItems] = useState<VocabularyItem[]>([]);
  const [word, setWord] = useState('');
  const [meaning, setMeaning] = useState('');
  const [example, setExample] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loadVocab = async () => {
    try {
      const list = await api.listVocabulary();
      setItems(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load vocabulary');
    }
  };

  useEffect(() => {
    void loadVocab();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!word.trim() || !meaning.trim()) return;
    setError(null);
    try {
      await api.addVocabulary({
        word: word.trim(),
        meaning: meaning.trim(),
        example_sentence: example.trim(),
        level,
      });
      setWord('');
      setMeaning('');
      setExample('');
      await loadVocab();
      onProgressChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save word');
    }
  };

  const handleToggle = async (id: number) => {
    await api.toggleVocabulary(id);
    await loadVocab();
    onProgressChanged();
  };

  const handleDelete = async (id: number) => {
    await api.deleteVocabulary(id);
    await loadVocab();
    onProgressChanged();
  };

  return (
    <div className="scroller h-full p-5 sm:p-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <header>
          <h1 className="text-xl font-bold">Personal Vocabulary Bank</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Save new words from your AI tutor chats, listen to their pronunciation, and track mastery.
          </p>
        </header>

        <form
          onSubmit={(e) => void handleAdd(e)}
          className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-sm"
        >
          <h2 className="text-sm font-bold">Add a New Word or Phrase</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="vocab-word" className="block text-xs font-medium text-[var(--text-secondary)]">
                Word / Phrase
              </label>
              <input
                id="vocab-word"
                required
                value={word}
                onChange={(e) => setWord(e.target.value)}
                placeholder="e.g., commute"
                className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="vocab-meaning" className="block text-xs font-medium text-[var(--text-secondary)]">
                Simple Meaning
              </label>
              <input
                id="vocab-meaning"
                required
                value={meaning}
                onChange={(e) => setMeaning(e.target.value)}
                placeholder="e.g., travel regularly to work or school"
                className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="mt-3">
            <label htmlFor="vocab-example" className="block text-xs font-medium text-[var(--text-secondary)]">
              Example Sentence (optional)
            </label>
            <input
              id="vocab-example"
              value={example}
              onChange={(e) => setExample(e.target.value)}
              placeholder="e.g., My morning commute takes twenty minutes."
              className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Save to Word Bank
          </button>
          {error && <p className="mt-2 text-xs text-red-500">{error}</p>}
        </form>

        <section aria-labelledby="saved-words-heading">
          <h2 id="saved-words-heading" className="mb-3 text-sm font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Saved Words ({items.length})
          </h2>
          {items.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center text-sm text-[var(--text-secondary)]">
              <BookOpen className="mx-auto mb-2 h-7 w-7 opacity-60" aria-hidden="true" />
              No words saved yet. Click “Save” on any vocabulary suggestion in chat!
            </div>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-sm"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-base font-bold">{item.word}</p>
                        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{item.meaning}</p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Pronounce ${item.word}`}
                        onClick={() => onSpeakText(item.example_sentence ? `${item.word}. ${item.example_sentence}` : item.word)}
                        className="rounded-lg bg-[var(--bg-subtle)] p-2 hover:opacity-80"
                      >
                        <Volume2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                    {item.example_sentence && (
                      <p className="mt-2 rounded-lg bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs italic">
                        “{item.example_sentence}”
                      </p>
                    )}
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-[var(--border-subtle)] pt-2.5 text-xs">
                    <button
                      type="button"
                      onClick={() => void handleToggle(item.id)}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold ${
                        item.mastered
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {item.mastered ? 'Mastered' : 'Learning'}
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${item.word}`}
                      onClick={() => void handleDelete(item.id)}
                      className="rounded p-1 text-[var(--text-secondary)] hover:bg-red-500/15 hover:text-red-500"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
