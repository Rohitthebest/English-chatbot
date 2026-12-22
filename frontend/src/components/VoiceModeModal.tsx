import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, PhoneOff, Volume2, VolumeX } from 'lucide-react';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition';
import type { ChatMessage, SttEngine } from '../types';

interface VoiceModeModalProps {
  open: boolean;
  onClose: () => void;
  sttEngine: SttEngine;
  whisperAvailable: boolean;
  isSending: boolean;
  isSpeaking: boolean;
  lastTutorMessage: ChatMessage | null;
  onSendVoiceMessage: (text: string) => Promise<string | null>;
  onSpeakText: (text: string, onDone?: () => void) => void;
  onStopSpeaking: () => void;
}

export function VoiceModeModal({
  open,
  onClose,
  sttEngine,
  whisperAvailable,
  isSending,
  isSpeaking,
  lastTutorMessage,
  onSendVoiceMessage,
  onSpeakText,
  onStopSpeaking,
}: VoiceModeModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [handsFreeLoop, setHandsFreeLoop] = useState(true);
  const [lastHeard, setLastHeard] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const handleRecognized = async (spokenText: string) => {
    setLastHeard(spokenText);
    setVoiceError(null);
    try {
      const reply = await onSendVoiceMessage(spokenText);
      if (reply) {
        onSpeakText(reply, () => {
          if (handsFreeLoop && dialogRef.current?.open) {
            startListening();
          }
        });
      }
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : 'Failed to reach AI tutor');
    }
  };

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
    onFinalTranscript: (text) => {
      void handleRecognized(text);
    },
  });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      stopListening();
      onStopSpeaking();
      dialog.close();
    }
  }, [open, onStopSpeaking, stopListening]);

  const handleClose = () => {
    stopListening();
    onStopSpeaking();
    onClose();
  };

  const statusLabel = isTranscribing
    ? 'Transcribing with Whisper...'
    : isSending
      ? 'Tutor is thinking...'
      : isSpeaking
        ? 'Tutor is speaking...'
        : isListening
          ? 'Listening — speak English now!'
          : 'Tap the microphone to speak';

  return (
    <dialog
      ref={dialogRef}
      onCancel={(e) => {
        e.preventDefault();
        handleClose();
      }}
      aria-labelledby="voice-modal-title"
      className="m-auto w-full max-w-lg rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-[var(--text-primary)] shadow-2xl"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 id="voice-modal-title" className="text-lg font-bold">
            Live Voice Conversation
          </h1>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Speak naturally in English. Your tutor replies aloud and corrects mistakes.
          </p>
        </div>
        <button
          type="button"
          onClick={handleClose}
          className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
        >
          <PhoneOff className="h-3.5 w-3.5" aria-hidden="true" />
          End Call
        </button>
      </div>

      <div className="my-6 flex flex-col items-center text-center">
        <button
          type="button"
          disabled={isSending || isTranscribing}
          onClick={() => {
            if (isSpeaking) onStopSpeaking();
            startListening();
          }}
          aria-pressed={isListening}
          aria-label={isListening ? 'Stop listening' : 'Start speaking'}
          className={`flex h-24 w-24 items-center justify-center rounded-full text-white shadow-lg transition ${
            isListening
              ? 'animate-pulse bg-red-600 hover:bg-red-700'
              : 'bg-blue-600 hover:bg-blue-700 disabled:opacity-50'
          }`}
        >
          {isListening ? (
            <MicOff className="h-10 w-10" aria-hidden="true" />
          ) : (
            <Mic className="h-10 w-10" aria-hidden="true" />
          )}
        </button>

        <p className="mt-4 text-sm font-semibold" role="status" aria-live="polite">
          {statusLabel}
        </p>

        {interimTranscript && (
          <p className="mt-2 rounded-lg bg-[var(--bg-subtle)] px-3 py-1.5 text-xs italic text-[var(--text-secondary)]">
            “{interimTranscript}”
          </p>
        )}

        {lastHeard && !interimTranscript && (
          <p className="mt-2 text-xs text-[var(--text-secondary)]">
            You said: <span className="font-medium text-[var(--text-primary)]">“{lastHeard}”</span>
          </p>
        )}
      </div>

      {(sttError || voiceError) && (
        <div role="alert" className="mb-4 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-400">
          {sttError || voiceError}
        </div>
      )}

      {lastTutorMessage && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-blue-600 dark:text-blue-400">
              Latest Tutor Reply
            </span>
            <button
              type="button"
              onClick={() => (isSpeaking ? onStopSpeaking() : onSpeakText(lastTutorMessage.content))}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium hover:bg-[var(--bg-surface)]"
            >
              {isSpeaking ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              {isSpeaking ? 'Stop' : 'Replay'}
            </button>
          </div>
          <p className="mt-1.5 text-sm leading-relaxed">{lastTutorMessage.content}</p>
          {lastTutorMessage.grammar_correction?.has_errors && (
            <p className="mt-2 border-t border-[var(--border-subtle)] pt-2 text-xs text-amber-700 dark:text-amber-300">
              Better phrasing: <strong>{lastTutorMessage.grammar_correction.corrected_sentence}</strong>
            </p>
          )}
        </div>
      )}

      <div className="mt-4 flex items-center justify-between text-xs text-[var(--text-secondary)]">
        <label className="inline-flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={handsFreeLoop}
            onChange={(e) => setHandsFreeLoop(e.target.checked)}
            className="h-4 w-4 rounded"
          />
          <span>Auto-listen after tutor finishes speaking</span>
        </label>
        <span>Engine: {sttEngine === 'whisper' && whisperAvailable ? 'Whisper' : 'Web Speech'}</span>
      </div>
    </dialog>
  );
}
