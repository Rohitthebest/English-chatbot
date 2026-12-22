import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookmarkPlus,
  CheckCircle2,
  Lightbulb,
  Mic,
  MicOff,
  PhoneCall,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition';
import type {
  ChatMessage,
  ConversationDetail,
  EnglishLevel,
  ProviderAttempt,
  ProviderSelection,
  SttEngine,
  VocabularySuggestion,
} from '../types';

interface ChatViewProps {
  conversation: ConversationDetail | null;
  level: EnglishLevel;
  provider: ProviderSelection;
  sttEngine: SttEngine;
  whisperAvailable: boolean;
  isSending: boolean;
  isSpeaking: boolean;
  lastAttempts: ProviderAttempt[];
  errorMessage: string | null;
  onSendMessage: (text: string, inputMode: 'text' | 'voice') => Promise<ChatMessage | null>;
  onOpenVoiceModal: () => void;
  onSpeakText: (text: string) => void;
  onStopSpeaking: () => void;
  onSaveVocabulary: (item: VocabularySuggestion) => Promise<void>;
  onStartTopicChat: (topic: string) => void;
}

const QUICK_TOPICS = [
  'Daily Routine & Hobbies',
  'Ordering Food & Travel',
  'Job Interview Practice',
  'Small Talk at Work',
  'Movies, Books & Music',
];

export function ChatView({
  conversation,
  level,
  provider,
  sttEngine,
  whisperAvailable,
  isSending,
  isSpeaking,
  lastAttempts,
  errorMessage,
  onSendMessage,
  onOpenVoiceModal,
  onSpeakText,
  onStopSpeaking,
  onSaveVocabulary,
  onStartTopicChat,
}: ChatViewProps) {
  const [draft, setDraft] = useState('');
  const [inputMode, setInputMode] = useState<'text' | 'voice'>('text');
  const [savedWords, setSavedWords] = useState<Set<string>>(new Set());
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const {
    isListening,
    isTranscribing,
    interimTranscript,
    error: sttError,
    startListening,
    stopListening,
  } = useSpeechRecognition({
    engine: sttEngine,
    whisperAvailable,
    onFinalTranscript: (spoken) => {
      setInputMode('voice');
      setDraft((prev) => (prev ? `${prev} ${spoken}` : spoken));
    },
  });

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [conversation?.messages.length, isSending]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean || isSending) return;
    if (isListening) stopListening();
    const mode = inputMode;
    setDraft('');
    setInputMode('text');
    await onSendMessage(clean, mode);
  };

  const handleSaveWord = async (vocab: VocabularySuggestion) => {
    await onSaveVocabulary(vocab);
    setSavedWords((prev) => new Set(prev).add(vocab.word.toLowerCase()));
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-3.5">
        <div>
          <h1 className="text-base font-bold">
            {conversation ? conversation.title : 'AI English Speaking Partner'}
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Level: <span className="font-semibold capitalize">{conversation?.level ?? level}</span> ·
            Topic: <span className="font-medium">{conversation?.topic ?? 'Daily Conversation'}</span> ·
            Provider: <span className="font-medium uppercase">{provider}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isSpeaking && (
            <button
              type="button"
              onClick={onStopSpeaking}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium hover:opacity-85"
            >
              <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
              Stop Voice
            </button>
          )}
          <button
            type="button"
            onClick={onOpenVoiceModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700"
          >
            <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
            Voice Call Mode
          </button>
        </div>
      </header>

      {/* Topic quick starters */}
      <div className="flex items-center gap-2 overflow-x-auto border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-5 py-2">
        <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Topics:
        </span>
        {QUICK_TOPICS.map((topic) => (
          <button
            key={topic}
            type="button"
            onClick={() => onStartTopicChat(topic)}
            className="shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 text-xs font-medium hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400"
          >
            {topic}
          </button>
        ))}
      </div>

      {/* Messages area */}
      <div className="scroller min-h-0 flex-1 space-y-5 px-4 py-5 sm:px-6">
        {!conversation ? (
          <div className="mx-auto max-w-xl rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center shadow-sm">
            <Sparkles className="mx-auto h-8 w-8 text-blue-600" aria-hidden="true" />
            <h2 className="mt-3 text-lg font-bold">Ready to practice English!</h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Type a message or click the microphone below. Your AI tutor will reply simply, correct
              grammar mistakes, and suggest natural sentences.
            </p>
          </div>
        ) : (
          conversation.messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-2xl rounded-2xl px-4 py-3 shadow-sm ${
                    isUser
                      ? 'bg-blue-600 text-white'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                  }`}
                >
                  <div className="mb-1 flex items-center justify-between gap-3 text-[11px] opacity-80">
                    <span className="font-semibold">
                      {isUser ? (msg.input_mode === 'voice' ? 'You (Spoken)' : 'You') : 'Alex (AI Tutor)'}
                    </span>
                    <div className="flex items-center gap-2">
                      {!isUser && msg.provider_used && (
                        <span className="rounded bg-black/10 px-1.5 py-0.5 text-[10px] font-medium dark:bg-white/10">
                          {msg.provider_used}
                          {msg.fallback_used ? ' (fallback)' : ''}
                        </span>
                      )}
                      {!isUser && (
                        <button
                          type="button"
                          onClick={() => onSpeakText(msg.content)}
                          aria-label="Listen to tutor message"
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-black/10 dark:hover:bg-white/10"
                        >
                          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Listen
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="whitespace-pre-wrap text-sm leading-relaxed">{msg.content}</p>
                </div>

                {/* Structured Grammar, Alternatives, Vocabulary & Tip cards */}
                {!isUser && (msg.grammar_correction || msg.natural_alternatives.length > 0 || msg.vocabulary_suggestions.length > 0 || msg.pronunciation_tip) && (
                  <div className="mt-2 w-full max-w-2xl space-y-2">
                    {msg.grammar_correction && (
                      <div
                        className={`rounded-xl border p-3 text-xs ${
                          msg.grammar_correction.has_errors
                            ? 'border-amber-500/40 bg-amber-500/10'
                            : 'border-emerald-500/40 bg-emerald-500/10'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 font-semibold">
                          <span className="inline-flex items-center gap-1.5">
                            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                            {msg.grammar_correction.has_errors ? 'Grammar Correction' : 'Great Grammar!'}
                          </span>
                          {msg.fluency_score !== null && (
                            <span className="rounded-full bg-[var(--bg-surface)] px-2 py-0.5 text-[11px]">
                              Fluency: {msg.fluency_score}/100
                            </span>
                          )}
                        </div>

                        {msg.grammar_correction.has_errors && msg.grammar_correction.corrected_sentence && (
                          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--bg-surface)] px-2.5 py-1.5">
                            <span>
                              Corrected: <strong>{msg.grammar_correction.corrected_sentence}</strong>
                            </span>
                            <button
                              type="button"
                              onClick={() => onSpeakText(msg.grammar_correction!.corrected_sentence)}
                              className="inline-flex items-center gap-1 text-blue-600 hover:underline dark:text-blue-400"
                            >
                              <Volume2 className="h-3 w-3" aria-hidden="true" />
                              Hear
                            </button>
                          </div>
                        )}

                        {msg.grammar_correction.mistakes.length > 0 && (
                          <ul className="mt-2 space-y-1">
                            {msg.grammar_correction.mistakes.map((m, idx) => (
                              <li key={idx} className="leading-snug">
                                <span className="line-through opacity-75">{m.original}</span>{' '}
                                → <strong>{m.correction}</strong>: {m.explanation}
                              </li>
                            ))}
                          </ul>
                        )}

                        {msg.grammar_correction.praise && (
                          <p className="mt-1.5 opacity-90">{msg.grammar_correction.praise}</p>
                        )}
                      </div>
                    )}

                    {msg.natural_alternatives.length > 0 && (
                      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs">
                        <p className="font-semibold text-blue-600 dark:text-blue-400">
                          Natural Ways to Say It
                        </p>
                        <ul className="mt-1.5 space-y-1">
                          {msg.natural_alternatives.map((alt, idx) => (
                            <li key={idx} className="flex items-center justify-between gap-2">
                              <span>“{alt}”</span>
                              <button
                                type="button"
                                aria-label={`Speak natural alternative: ${alt}`}
                                onClick={() => onSpeakText(alt)}
                                className="shrink-0 rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                              >
                                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {msg.vocabulary_suggestions.length > 0 && (
                      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs">
                        <p className="font-semibold text-purple-600 dark:text-purple-400">
                          Vocabulary Suggestions
                        </p>
                        <ul className="mt-1.5 space-y-2">
                          {msg.vocabulary_suggestions.map((vocab, idx) => {
                            const isSaved = savedWords.has(vocab.word.toLowerCase());
                            return (
                              <li key={idx} className="flex items-start justify-between gap-2 rounded-lg bg-[var(--bg-subtle)] p-2">
                                <div>
                                  <p>
                                    <strong>{vocab.word}</strong> — {vocab.meaning}
                                  </p>
                                  {vocab.example && (
                                    <p className="mt-0.5 italic text-[var(--text-secondary)]">
                                      Example: “{vocab.example}”
                                    </p>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  disabled={isSaved}
                                  onClick={() => void handleSaveWord(vocab)}
                                  className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-medium hover:opacity-85 disabled:opacity-60"
                                >
                                  <BookmarkPlus className="h-3 w-3" aria-hidden="true" />
                                  {isSaved ? 'Saved' : 'Save'}
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}

                    {msg.pronunciation_tip && (
                      <div className="flex items-start gap-2 rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-2.5 text-xs">
                        <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" aria-hidden="true" />
                        <p>
                          <strong>Speaking Tip:</strong> {msg.pronunciation_tip}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}

        {isSending && (
          <div className="flex items-start">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-xs text-[var(--text-secondary)]">
              Alex is preparing your response &amp; grammar feedback...
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Errors / fallback notices */}
      {(errorMessage || sttError || lastAttempts.some((a) => a.status === 'failed')) && (
        <div className="space-y-1 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-2 text-xs">
          {lastAttempts.some((a) => a.status === 'failed') && !errorMessage && (
            <p className="text-amber-600 dark:text-amber-400">
              Automatic fallback used:{' '}
              {lastAttempts
                .filter((a) => a.status === 'failed')
                .map((a) => `${a.provider} (${a.reason})`)
                .join(', ')}
            </p>
          )}
          {(errorMessage || sttError) && (
            <p role="alert" className="flex items-center gap-1.5 text-red-600 dark:text-red-400">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMessage || sttError}</span>
            </p>
          )}
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 sm:px-6"
      >
        {interimTranscript && (
          <p className="mb-2 text-xs italic text-blue-600 dark:text-blue-400" role="status" aria-live="polite">
            Recognizing speech: “{interimTranscript}”
          </p>
        )}
        <div className="flex items-end gap-2">
          <button
            type="button"
            onClick={startListening}
            disabled={isTranscribing}
            aria-pressed={isListening}
            aria-label={isListening ? 'Stop microphone recording' : 'Speak into microphone'}
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition ${
              isListening
                ? 'bg-red-600 text-white hover:bg-red-700'
                : 'border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:opacity-85'
            }`}
          >
            {isListening ? (
              <MicOff className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Mic className="h-5 w-5" aria-hidden="true" />
            )}
          </button>

          <div className="min-w-0 flex-1">
            <label htmlFor="chat-input" className="visually-hidden">
              Type your English message
            </label>
            <textarea
              id="chat-input"
              rows={2}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSubmit(e);
                }
              }}
              placeholder={
                isTranscribing
                  ? 'Transcribing audio...'
                  : 'Write or speak in English (Press Enter to send)...'
              }
              className="w-full resize-none rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm placeholder:text-[var(--text-secondary)]"
            />
          </div>

          <button
            type="submit"
            disabled={!draft.trim() || isSending}
            aria-label="Send message"
            className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </div>
      </form>
    </div>
  );
}
