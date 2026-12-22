import { useCallback, useEffect, useState } from 'react';
import { api } from './api/client';
import { ChallengesView } from './components/ChallengesView';
import { ChatView } from './components/ChatView';
import { DashboardView } from './components/DashboardView';
import { PronunciationView } from './components/PronunciationView';
import { SettingsPanel } from './components/SettingsPanel';
import { Sidebar } from './components/Sidebar';
import { VocabularyView } from './components/VocabularyView';
import { VoiceModeModal } from './components/VoiceModeModal';
import { useSpeechSynthesis } from './hooks/useSpeechSynthesis';
import type {
  AppTab,
  ChatMessage,
  ConversationDetail,
  ConversationSummary,
  DailyChallengeItem,
  EnglishLevel,
  ProviderAttempt,
  ProvidersStatusResponse,
  SpeechCapabilities,
  TutorSettingsState,
  VocabularySuggestion,
} from './types';

const STORAGE_KEY = 'fluentfree_settings_v1';

const DEFAULT_SETTINGS: TutorSettingsState = {
  level: 'beginner',
  provider: 'auto',
  modelOverride: '',
  enableFallback: true,
  sttEngine: 'webspeech',
  ttsEngine: 'browser',
  ttsVoiceURI: '',
  ttsRate: 1.0,
  autoSpeakResponses: true,
};

function loadInitialSettings(): TutorSettingsState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function App() {
  const [settings, setSettings] = useState<TutorSettingsState>(loadInitialSettings);
  const [activeTab, setActiveTab] = useState<AppTab>('chat');
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConversation, setActiveConversation] = useState<ConversationDetail | null>(null);
  const [providersStatus, setProvidersStatus] = useState<ProvidersStatusResponse | null>(null);
  const [speechCaps, setSpeechCaps] = useState<SpeechCapabilities | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [lastAttempts, setLastAttempts] = useState<ProviderAttempt[]>([]);
  const [chatError, setChatError] = useState<string | null>(null);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [progressRefreshToken, setProgressRefreshToken] = useState(0);

  const { voices, isSpeaking, speak, stop } = useSpeechSynthesis({
    engine: settings.ttsEngine,
    piperAvailable: Boolean(speechCaps?.piper_available),
    voiceURI: settings.ttsVoiceURI,
    rate: settings.ttsRate,
  });

  const updateSettings = useCallback((patch: Partial<TutorSettingsState>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);

  const refreshSystemStatus = useCallback(async () => {
    const [prov, sp] = await Promise.all([api.getProvidersStatus(), api.getSpeechStatus()]);
    setProvidersStatus(prov);
    setSpeechCaps(sp);
  }, []);

  const refreshConversations = useCallback(async () => {
    const list = await api.listConversations();
    setConversations(list);
    return list;
  }, []);

  const createAndOpenConversation = useCallback(
    async (opts?: {
      title?: string;
      topic?: string;
      level?: EnglishLevel;
      challenge_id?: string | null;
      initial_prompt?: string | null;
    }) => {
      const created = await api.createConversation({
        title: opts?.title ?? 'New English Practice',
        topic: opts?.topic ?? 'Daily Conversation',
        level: opts?.level ?? settings.level,
        challenge_id: opts?.challenge_id ?? null,
        initial_prompt: opts?.initial_prompt ?? null,
      });
      setActiveConversation(created);
      setActiveTab('chat');
      setChatError(null);
      await refreshConversations();
      return created;
    },
    [refreshConversations, settings.level],
  );

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await refreshSystemStatus();
        const list = await refreshConversations();
        if (!active) return;
        if (list.length > 0) {
          const first = await api.getConversation(list[0].id);
          if (active) setActiveConversation(first);
        } else {
          await createAndOpenConversation();
        }
      } catch (err) {
        if (active) {
          setChatError(err instanceof Error ? err.message : 'Unable to connect to backend API');
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleSelectConversation = async (id: number) => {
    const detail = await api.getConversation(id);
    setActiveConversation(detail);
    setActiveTab('chat');
    setChatError(null);
  };

  const handleDeleteConversation = async (id: number) => {
    await api.deleteConversation(id);
    const list = await refreshConversations();
    if (activeConversation?.id === id) {
      if (list.length > 0) {
        setActiveConversation(await api.getConversation(list[0].id));
      } else {
        setActiveConversation(null);
      }
    }
    setProgressRefreshToken((n) => n + 1);
  };

  const handleSendMessage = async (
    text: string,
    inputMode: 'text' | 'voice',
  ): Promise<ChatMessage | null> => {
    setChatError(null);
    setIsSending(true);
    try {
      let targetConv = activeConversation;
      if (!targetConv) {
        targetConv = await createAndOpenConversation();
      }
      const res = await api.sendMessage(targetConv.id, {
        message: text,
        input_mode: inputMode,
        provider: settings.provider,
        model_override: settings.modelOverride.trim() || null,
        enable_fallback: settings.enableFallback,
      });
      setLastAttempts(res.provider_attempts);
      const updated = await api.getConversation(targetConv.id);
      setActiveConversation(updated);
      await refreshConversations();
      setProgressRefreshToken((n) => n + 1);

      if (settings.autoSpeakResponses && !voiceModalOpen) {
        void speak(res.assistant_message.content);
      }
      return res.assistant_message;
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Failed to send message');
      return null;
    } finally {
      setIsSending(false);
    }
  };

  const handleSaveVocabulary = async (vocab: VocabularySuggestion) => {
    await api.addVocabulary({
      word: vocab.word,
      meaning: vocab.meaning,
      example_sentence: vocab.example,
      level: activeConversation?.level ?? settings.level,
    });
    setProgressRefreshToken((n) => n + 1);
  };

  const handleStartChallengeChat = async (challenge: DailyChallengeItem) => {
    const conv = await createAndOpenConversation({
      title: `Challenge: ${challenge.title}`,
      topic: challenge.title,
      level: challenge.level,
      challenge_id: challenge.id,
      initial_prompt: challenge.starter_question,
    });
    await api.completeChallenge({
      challenge_id: challenge.id,
      level: challenge.level,
      conversation_id: conv.id,
    });
    setProgressRefreshToken((n) => n + 1);
    if (settings.autoSpeakResponses) {
      void speak(challenge.starter_question);
    }
  };

  const lastTutorMessage =
    activeConversation?.messages
      .slice()
      .reverse()
      .find((m) => m.role === 'assistant') ?? null;

  return (
    <div className="app-shell flex flex-col md:flex-row">
      <a href="#main-content" className="skip-link visually-hidden rounded bg-blue-600 px-3 py-2 text-xs text-white">
        Skip to main content
      </a>

      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        level={settings.level}
        onChangeLevel={(lvl) => updateSettings({ level: lvl })}
        conversations={conversations}
        activeConversationId={activeConversation?.id ?? null}
        onSelectConversation={(id) => void handleSelectConversation(id)}
        onNewConversation={() => void createAndOpenConversation()}
        onDeleteConversation={(id) => void handleDeleteConversation(id)}
      />

      <main id="main-content" tabIndex={-1} className="min-h-0 min-w-0 flex-1">
        {activeTab === 'chat' && (
          <ChatView
            conversation={activeConversation}
            level={settings.level}
            provider={settings.provider}
            sttEngine={settings.sttEngine}
            whisperAvailable={Boolean(speechCaps?.whisper_available)}
            isSending={isSending}
            isSpeaking={isSpeaking}
            lastAttempts={lastAttempts}
            errorMessage={chatError}
            onSendMessage={handleSendMessage}
            onOpenVoiceModal={() => setVoiceModalOpen(true)}
            onSpeakText={(txt) => void speak(txt)}
            onStopSpeaking={stop}
            onSaveVocabulary={handleSaveVocabulary}
            onStartTopicChat={(topic) =>
              void createAndOpenConversation({
                title: topic,
                topic,
                level: settings.level,
              })
            }
          />
        )}

        {activeTab === 'pronunciation' && (
          <PronunciationView
            level={settings.level}
            sttEngine={settings.sttEngine}
            whisperAvailable={Boolean(speechCaps?.whisper_available)}
            onSpeakText={(txt, rate) => void speak(txt, rate)}
            onProgressChanged={() => setProgressRefreshToken((n) => n + 1)}
          />
        )}

        {activeTab === 'challenges' && (
          <ChallengesView
            level={settings.level}
            onStartChallengeChat={(ch) => void handleStartChallengeChat(ch)}
            onSpeakText={(txt) => void speak(txt)}
            onProgressChanged={() => setProgressRefreshToken((n) => n + 1)}
          />
        )}

        {activeTab === 'vocabulary' && (
          <VocabularyView
            level={settings.level}
            onSpeakText={(txt) => void speak(txt)}
            onProgressChanged={() => setProgressRefreshToken((n) => n + 1)}
          />
        )}

        {activeTab === 'dashboard' && <DashboardView refreshToken={progressRefreshToken} />}

        {activeTab === 'settings' && (
          <SettingsPanel
            settings={settings}
            onUpdateSettings={updateSettings}
            providersStatus={providersStatus}
            speechCaps={speechCaps}
            voices={voices}
            onRefreshStatus={refreshSystemStatus}
            onSpeakSample={(txt) => void speak(txt)}
          />
        )}
      </main>

      <VoiceModeModal
        open={voiceModalOpen}
        onClose={() => setVoiceModalOpen(false)}
        sttEngine={settings.sttEngine}
        whisperAvailable={Boolean(speechCaps?.whisper_available)}
        isSending={isSending}
        isSpeaking={isSpeaking}
        lastTutorMessage={lastTutorMessage}
        onSendVoiceMessage={async (text) => {
          const msg = await handleSendMessage(text, 'voice');
          return msg?.content ?? null;
        }}
        onSpeakText={(txt, onDone) => void speak(txt, undefined, onDone)}
        onStopSpeaking={stop}
      />
    </div>
  );
}
export default App;
