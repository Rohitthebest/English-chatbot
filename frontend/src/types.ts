export type EnglishLevel = 'beginner' | 'intermediate' | 'advanced';
export type ProviderSelection = 'auto' | 'ollama' | 'gemini' | 'huggingface';
export type AllowedProvider = 'ollama' | 'gemini' | 'huggingface';
export type AppTab = 'chat' | 'pronunciation' | 'challenges' | 'vocabulary' | 'dashboard' | 'settings';
export type SttEngine = 'webspeech' | 'whisper';
export type TtsEngine = 'browser' | 'piper';

export interface GrammarMistake {
  original: string;
  correction: string;
  explanation: string;
}

export interface GrammarFeedback {
  has_errors: boolean;
  corrected_sentence: string;
  mistakes: GrammarMistake[];
  praise: string;
}

export interface VocabularySuggestion {
  word: string;
  meaning: string;
  example: string;
}

export interface ChatMessage {
  id: number;
  conversation_id: number;
  role: 'user' | 'assistant';
  content: string;
  input_mode: 'text' | 'voice' | string;
  grammar_correction: GrammarFeedback | null;
  natural_alternatives: string[];
  vocabulary_suggestions: VocabularySuggestion[];
  pronunciation_tip: string | null;
  fluency_score: number | null;
  provider_used: string | null;
  model_used: string | null;
  fallback_used: boolean;
  created_at: string;
}

export interface ConversationSummary {
  id: number;
  title: string;
  level: EnglishLevel;
  topic: string;
  challenge_id: string | null;
  message_count: number;
  created_at: string;
  updated_at: string;
}

export interface ConversationDetail {
  id: number;
  title: string;
  level: EnglishLevel;
  topic: string;
  challenge_id: string | null;
  created_at: string;
  updated_at: string;
  messages: ChatMessage[];
}

export interface ProviderAttempt {
  provider: string;
  model?: string;
  status: string;
  reason?: string;
}

export interface ChatSendResponse {
  user_message: ChatMessage;
  assistant_message: ChatMessage;
  provider_attempts: ProviderAttempt[];
}

export interface ProviderStatusItem {
  name: AllowedProvider;
  display_name: string;
  is_free: boolean;
  local: boolean;
  configured: boolean;
  available: boolean;
  default_model: string;
  models: string[];
  status_message: string;
}

export interface ProvidersStatusResponse {
  default_provider: ProviderSelection;
  fallback_order: AllowedProvider[];
  providers: ProviderStatusItem[];
}

export interface SpeechCapabilities {
  whisper_enabled: boolean;
  whisper_available: boolean;
  whisper_model_size: string;
  whisper_message: string;
  piper_available: boolean;
  piper_message: string;
}

export interface VocabularyItem {
  id: number;
  word: string;
  meaning: string;
  example_sentence: string;
  level: EnglishLevel;
  mastered: boolean;
  created_at: string;
}

export interface PronunciationDrill {
  id: string;
  phrase: string;
  focus: string;
}

export interface WordMatchResult {
  target_word: string;
  spoken_word: string | null;
  status: 'matched' | 'close' | 'missed';
}

export interface PronunciationEvaluateResponse {
  id: number;
  target_phrase: string;
  spoken_text: string;
  accuracy_score: number;
  level: EnglishLevel;
  word_results: WordMatchResult[];
  feedback_summary: string;
  tip: string;
  created_at: string;
}

export interface DailyChallengeItem {
  id: string;
  title: string;
  level: EnglishLevel;
  scenario: string;
  starter_question: string;
  key_phrases: string[];
  goal: string;
  completed_today: boolean;
}

export interface DailyChallengesResponse {
  date: string;
  featured: DailyChallengeItem;
  challenges: DailyChallengeItem[];
}

export interface ProgressDashboard {
  total_conversations: number;
  total_user_messages: number;
  voice_messages_count: number;
  text_messages_count: number;
  average_fluency_score: number;
  average_pronunciation_score: number;
  pronunciation_attempts_count: number;
  vocabulary_total: number;
  vocabulary_mastered: number;
  challenges_completed_total: number;
  daily_streak_days: number;
  level_breakdown: Record<string, number>;
  recent_fluency_trend: Array<{
    id: number;
    score: number;
    provider: string;
    created_at: string;
  }>;
  recent_pronunciation_attempts: Array<{
    id: number;
    target_phrase: string;
    accuracy_score: number;
    level: string;
    created_at: string;
  }>;
}

export interface TutorSettingsState {
  level: EnglishLevel;
  provider: ProviderSelection;
  modelOverride: string;
  enableFallback: boolean;
  sttEngine: SttEngine;
  ttsEngine: TtsEngine;
  ttsVoiceURI: string;
  ttsRate: number;
  autoSpeakResponses: boolean;
}
