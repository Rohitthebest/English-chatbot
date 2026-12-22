import type {
  AllowedProvider,
  ChatSendResponse,
  ConversationDetail,
  ConversationSummary,
  DailyChallengesResponse,
  EnglishLevel,
  GrammarFeedback,
  ProgressDashboard,
  PronunciationDrill,
  PronunciationEvaluateResponse,
  ProviderSelection,
  ProvidersStatusResponse,
  SpeechCapabilities,
  VocabularyItem,
  VocabularySuggestion,
} from '../types';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    headers: {
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const data = await response.json();
      if (typeof data?.detail === 'string') {
        message = data.detail;
      } else if (data?.detail?.message) {
        const attempts = Array.isArray(data.detail.attempts)
          ? data.detail.attempts
              .map((a: { provider: string; reason?: string }) => `${a.provider}: ${a.reason ?? 'failed'}`)
              .join(' | ')
          : '';
        message = attempts ? `${data.detail.message} (${attempts})` : data.detail.message;
      }
    } catch {
      // ignore json parse failure
    }
    throw new Error(message);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

export const api = {
  listConversations: () => request<ConversationSummary[]>('/api/conversations'),

  createConversation: (payload: {
    title: string;
    level: EnglishLevel;
    topic: string;
    challenge_id?: string | null;
    initial_prompt?: string | null;
  }) =>
    request<ConversationDetail>('/api/conversations', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getConversation: (id: number) => request<ConversationDetail>(`/api/conversations/${id}`),

  deleteConversation: (id: number) =>
    request<void>(`/api/conversations/${id}`, { method: 'DELETE' }),

  sendMessage: (
    conversationId: number,
    payload: {
      message: string;
      input_mode: 'text' | 'voice';
      provider: ProviderSelection;
      model_override?: string | null;
      enable_fallback: boolean;
    },
  ) =>
    request<ChatSendResponse>(`/api/conversations/${conversationId}/messages`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  checkGrammar: (payload: {
    sentence: string;
    level: EnglishLevel;
    provider: ProviderSelection;
    model_override?: string | null;
    enable_fallback: boolean;
  }) =>
    request<{
      grammar_correction: GrammarFeedback;
      natural_alternatives: string[];
      vocabulary_suggestions: VocabularySuggestion[];
      provider_used: string;
      model_used: string;
      fallback_used: boolean;
    }>('/api/grammar/check', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getProvidersStatus: () => request<ProvidersStatusResponse>('/api/providers/status'),

  testProvider: (provider: AllowedProvider, model?: string) => {
    const params = new URLSearchParams({ provider });
    if (model) params.set('model', model);
    return request<{ ok: boolean; provider: string; model: string; sample?: string; error?: string }>(
      `/api/providers/test?${params.toString()}`,
      { method: 'POST' },
    );
  },

  getSpeechStatus: () => request<SpeechCapabilities>('/api/speech/status'),

  transcribeWithWhisper: async (blob: Blob): Promise<{ text: string; engine: string }> => {
    const ext = blob.type.includes('ogg') ? 'ogg' : blob.type.includes('mp4') ? 'mp4' : 'webm';
    const form = new FormData();
    form.append('file', blob, `recording.${ext}`);
    return request<{ text: string; engine: string }>('/api/speech/transcribe', {
      method: 'POST',
      body: form,
    });
  },

  synthesizeWithPiper: async (text: string, speed: number): Promise<Blob> => {
    const response = await fetch('/api/speech/synthesize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, speed }),
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data?.detail ?? 'Piper TTS synthesis failed');
    }
    return await response.blob();
  },

  getPronunciationDrills: (level?: EnglishLevel) => {
    const query = level ? `?level=${level}` : '';
    return request<Record<string, PronunciationDrill[]>>(`/api/pronunciation/drills${query}`);
  },

  evaluatePronunciation: (payload: {
    target_phrase: string;
    spoken_text: string;
    level: EnglishLevel;
  }) =>
    request<PronunciationEvaluateResponse>('/api/pronunciation/evaluate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getDailyChallenges: (level?: EnglishLevel) => {
    const query = level ? `?level=${level}` : '';
    return request<DailyChallengesResponse>(`/api/challenges/daily${query}`);
  },

  completeChallenge: (payload: {
    challenge_id: string;
    level: EnglishLevel;
    conversation_id?: number | null;
  }) =>
    request<{ status: string; date: string; challenge_id: string }>('/api/challenges/complete', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listVocabulary: () => request<VocabularyItem[]>('/api/vocabulary'),

  addVocabulary: (payload: {
    word: string;
    meaning: string;
    example_sentence: string;
    level: EnglishLevel;
  }) =>
    request<VocabularyItem>('/api/vocabulary', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  toggleVocabulary: (id: number) =>
    request<VocabularyItem>(`/api/vocabulary/${id}/toggle`, { method: 'PATCH' }),

  deleteVocabulary: (id: number) =>
    request<void>(`/api/vocabulary/${id}`, { method: 'DELETE' }),

  getProgress: () => request<ProgressDashboard>('/api/progress'),
};
