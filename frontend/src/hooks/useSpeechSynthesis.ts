import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/client';
import type { TtsEngine } from '../types';

export interface UseSpeechSynthesisOptions {
  engine: TtsEngine;
  piperAvailable: boolean;
  voiceURI: string;
  rate: number;
}

export function useSpeechSynthesis({
  engine,
  piperAvailable,
  voiceURI,
  rate,
}: UseSpeechSynthesisOptions) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [ttsError, setTtsError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const browserTtsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    if (!browserTtsSupported) return;
    const loadVoices = () => {
      const available = window.speechSynthesis.getVoices();
      const sorted = [...available].sort((a, b) => {
        const aEn = a.lang.toLowerCase().startsWith('en') ? 0 : 1;
        const bEn = b.lang.toLowerCase().startsWith('en') ? 0 : 1;
        if (aEn !== bEn) return aEn - bEn;
        return a.name.localeCompare(b.name);
      });
      setVoices(sorted);
    };
    loadVoices();
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', loadVoices);
    };
  }, [browserTtsSupported]);

  const stop = useCallback(() => {
    if (browserTtsSupported) {
      window.speechSynthesis.cancel();
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setIsSpeaking(false);
  }, [browserTtsSupported]);

  const speakWithBrowser = useCallback(
    (text: string, customRate?: number, onDone?: () => void) => {
      if (!browserTtsSupported) {
        setTtsError('Browser SpeechSynthesis is not supported.');
        onDone?.();
        return;
      }
      stop();
      setTtsError(null);
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-US';
      utterance.rate = customRate ?? rate;
      if (voiceURI) {
        const chosen = voices.find((v) => v.voiceURI === voiceURI);
        if (chosen) utterance.voice = chosen;
      } else {
        const defaultEn = voices.find((v) => v.lang.toLowerCase().startsWith('en'));
        if (defaultEn) utterance.voice = defaultEn;
      }

      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => {
        setIsSpeaking(false);
        onDone?.();
      };
      utterance.onerror = () => {
        setIsSpeaking(false);
        onDone?.();
      };
      setIsSpeaking(true);
      window.speechSynthesis.speak(utterance);
    },
    [browserTtsSupported, rate, stop, voiceURI, voices],
  );

  const speak = useCallback(
    async (text: string, customRate?: number, onDone?: () => void) => {
      const clean = text.trim();
      if (!clean) return;
      const effectiveRate = customRate ?? rate;

      if (engine === 'piper' && piperAvailable) {
        stop();
        setTtsError(null);
        try {
          setIsSpeaking(true);
          const blob = await api.synthesizeWithPiper(clean, effectiveRate);
          const url = URL.createObjectURL(blob);
          objectUrlRef.current = url;
          const audio = new Audio(url);
          audioRef.current = audio;
          audio.onended = () => {
            stop();
            onDone?.();
          };
          audio.onerror = () => {
            stop();
            setTtsError('Could not play Piper audio. Falling back to browser voice.');
            speakWithBrowser(clean, effectiveRate, onDone);
          };
          await audio.play();
          return;
        } catch (err) {
          setIsSpeaking(false);
          setTtsError(err instanceof Error ? err.message : 'Piper TTS failed');
        }
      }

      speakWithBrowser(clean, effectiveRate, onDone);
    },
    [engine, piperAvailable, rate, speakWithBrowser, stop],
  );

  useEffect(() => stop, [stop]);

  return {
    voices,
    isSpeaking,
    ttsError,
    browserTtsSupported,
    speak,
    stop,
  };
}
