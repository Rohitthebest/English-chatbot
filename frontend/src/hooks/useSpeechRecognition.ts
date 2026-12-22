import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/client';
import type { SttEngine } from '../types';

interface SpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultItem {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternative;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultItem;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export interface UseSpeechRecognitionOptions {
  engine: SttEngine;
  whisperAvailable: boolean;
  onFinalTranscript?: (text: string) => void;
}

export function useSpeechRecognition({
  engine,
  whisperAvailable,
  onFinalTranscript,
}: UseSpeechRecognitionOptions) {
  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);

  const webSpeechSupported = getSpeechRecognitionCtor() !== null;
  const mediaRecorderSupported = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const webSpeechNetworkFailedRef = useRef(false);
  const onFinalRef = useRef(onFinalTranscript);
  onFinalRef.current = onFinalTranscript;

  const stopTracks = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore if already stopped
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsListening(false);
  }, []);

  const startWhisperRecording = useCallback(async (noticePrefix?: string) => {
    if (!mediaRecorderSupported) {
      setError('Microphone recording is not supported in this browser.');
      return;
    }
    if (!whisperAvailable) {
      setError('Local Whisper is not enabled on the backend. Switch STT engine to Browser Web Speech API in Settings.');
      return;
    }

    setError(null);
    setInterimTranscript(
      noticePrefix
        ? `${noticePrefix} Recording locally with Whisper — click the mic button when done.`
        : 'Recording locally with Whisper — click the mic button when done.',
    );
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        stopTracks();
        setIsListening(false);
        setInterimTranscript('');
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size === 0) return;
        setIsTranscribing(true);
        try {
          const result = await api.transcribeWithWhisper(blob);
          const text = result.text.trim();
          if (text) {
            setTranscript(text);
            onFinalRef.current?.(text);
          } else {
            setError('Whisper could not detect speech. Please speak clearly and try again.');
          }
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Whisper transcription failed');
        } finally {
          setIsTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      setIsListening(true);
      recorder.start(250);
    } catch (err) {
      stopTracks();
      setIsListening(false);
      setInterimTranscript('');
      setError(err instanceof Error ? err.message : 'Microphone permission denied');
    }
  }, [mediaRecorderSupported, stopTracks, whisperAvailable]);

  const startWebSpeech = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor || webSpeechNetworkFailedRef.current) {
      if (whisperAvailable) {
        void startWhisperRecording(
          webSpeechNetworkFailedRef.current ? 'Using offline Whisper:' : undefined,
        );
      } else {
        setError('Browser Web Speech API is not supported here. Try Chrome/Edge or enable local Whisper.');
      }
      return;
    }

    setError(null);
    setInterimTranscript('');
    const recognition = new Ctor();
    recognition.lang = 'en-US';
    recognition.continuous = false;
    recognition.interimResults = true;

    let finalizedText = '';
    let fellBackToWhisper = false;

    recognition.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const piece = result[0]?.transcript ?? '';
        if (result.isFinal) {
          finalizedText += `${piece} `;
        } else {
          interim += piece;
        }
      }
      setInterimTranscript(interim.trim());
      if (finalizedText.trim()) {
        setTranscript(finalizedText.trim());
      }
    };

    recognition.onerror = (ev) => {
      if (ev.error === 'network' && whisperAvailable) {
        fellBackToWhisper = true;
        webSpeechNetworkFailedRef.current = true;
        recognitionRef.current = null;
        void startWhisperRecording('Browser speech service unavailable;');
        return;
      }
      if (ev.error === 'network') {
        setError(
          'Browser Web Speech API failed ("network"): your browser could not reach cloud speech servers. Use Chrome with internet or enable Local Whisper in .env.',
        );
      } else if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        setError('Microphone access was blocked. Allow microphone permission in your browser address bar.');
      } else if (ev.error === 'no-speech') {
        setError('No speech detected. Please speak clearly into your microphone and try again.');
      } else if (ev.error !== 'aborted') {
        setError(`Microphone error: ${ev.error}`);
      }
      setIsListening(false);
    };

    recognition.onend = () => {
      if (fellBackToWhisper) return;
      setIsListening(false);
      setInterimTranscript('');
      recognitionRef.current = null;
      const finalClean = finalizedText.trim();
      if (finalClean) {
        setTranscript(finalClean);
        onFinalRef.current?.(finalClean);
      }
    };

    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  }, [startWhisperRecording, whisperAvailable]);

  const startListening = useCallback(() => {
    if (isListening) {
      stopListening();
      return;
    }
    if (engine === 'whisper' && whisperAvailable) {
      void startWhisperRecording();
      return;
    }
    if (webSpeechSupported) {
      startWebSpeech();
      return;
    }
    if (whisperAvailable) {
      void startWhisperRecording();
      return;
    }
    setError('No speech-to-text engine is available in this browser. Use Chrome/Edge or enable local Whisper.');
  }, [engine, isListening, startWebSpeech, startWhisperRecording, stopListening, webSpeechSupported, whisperAvailable]);

  useEffect(() => {
    return () => {
      stopListening();
      stopTracks();
    };
  }, [stopListening, stopTracks]);

  return {
    isListening,
    isTranscribing,
    transcript,
    interimTranscript,
    error,
    webSpeechSupported,
    startListening,
    stopListening,
    clearTranscript: () => {
      setTranscript('');
      setInterimTranscript('');
    },
  };
}
