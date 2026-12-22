import { useState } from 'react';
import { CheckCircle2, Cpu, RefreshCw, ShieldCheck, Volume2, XCircle } from 'lucide-react';
import { api } from '../api/client';
import type {
  AllowedProvider,
  ProvidersStatusResponse,
  SpeechCapabilities,
  TutorSettingsState,
} from '../types';

interface SettingsPanelProps {
  settings: TutorSettingsState;
  onUpdateSettings: (patch: Partial<TutorSettingsState>) => void;
  providersStatus: ProvidersStatusResponse | null;
  speechCaps: SpeechCapabilities | null;
  voices: SpeechSynthesisVoice[];
  onRefreshStatus: () => Promise<void>;
  onSpeakSample: (text: string) => void;
}

export function SettingsPanel({
  settings,
  onUpdateSettings,
  providersStatus,
  speechCaps,
  voices,
  onRefreshStatus,
  onSpeakSample,
}: SettingsPanelProps) {
  const [testingProvider, setTestingProvider] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<string | null>(null);

  const handleTest = async (provider: AllowedProvider) => {
    setTestingProvider(provider);
    setTestResult(null);
    try {
      const model =
        settings.provider === provider && settings.modelOverride.trim()
          ? settings.modelOverride.trim()
          : undefined;
      const res = await api.testProvider(provider, model);
      if (res.ok) {
        setTestResult(`${provider} (${res.model}) responded successfully!`);
      } else {
        setTestResult(`${provider} failed: ${res.error ?? 'Unknown error'}`);
      }
    } catch (err) {
      setTestResult(err instanceof Error ? err.message : 'Test failed');
    } finally {
      setTestingProvider(null);
    }
  };

  const selectedProviderMeta = providersStatus?.providers.find((p) => p.name === settings.provider);

  return (
    <div className="scroller h-full p-5 sm:p-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold">Free AI Models &amp; Speech Settings</h1>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Switch between free &amp; local AI providers, configure fallback, and customize voice speed.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void onRefreshStatus()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold hover:bg-[var(--bg-subtle)]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Re-check Providers
          </button>
        </header>

        <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4 text-xs">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          <div>
            <p className="font-semibold">100% Free Providers &amp; Backend-Only Credentials</p>
            <p className="mt-0.5 text-[var(--text-secondary)]">
              API keys live strictly in the backend <code>.env</code> file and are never sent to browser code.
              No paid OpenAI or Anthropic APIs are used or called.
            </p>
          </div>
        </div>

        {/* AI Provider Selection */}
        <section aria-labelledby="ai-routing-heading" className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-sm">
          <h2 id="ai-routing-heading" className="flex items-center gap-2 text-base font-bold">
            <Cpu className="h-4 w-4 text-blue-500" aria-hidden="true" />
            AI Provider &amp; Automatic Fallback
          </h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="provider-select" className="block text-xs font-semibold text-[var(--text-secondary)]">
                Preferred Provider
              </label>
              <select
                id="provider-select"
                value={settings.provider}
                onChange={(e) =>
                  onUpdateSettings({
                    provider: e.target.value as TutorSettingsState['provider'],
                    modelOverride: '',
                  })
                }
                className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm"
              >
                <option value="auto">Auto (Fallback Order: {providersStatus?.fallback_order.join(' → ') ?? 'ollama → gemini → huggingface'})</option>
                <option value="ollama">Ollama (Local Qwen / Llama / Gemma)</option>
                <option value="gemini">Google Gemini (Free Tier)</option>
                <option value="huggingface">Hugging Face (Free Inference)</option>
              </select>
            </div>

            <div>
              <label htmlFor="model-override" className="block text-xs font-semibold text-[var(--text-secondary)]">
                Model Selection (optional override)
              </label>
              <select
                id="model-override"
                disabled={settings.provider === 'auto'}
                value={settings.modelOverride}
                onChange={(e) => onUpdateSettings({ modelOverride: e.target.value })}
                className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm disabled:opacity-50"
              >
                <option value="">
                  Default ({selectedProviderMeta?.default_model ?? 'configured in .env'})
                </option>
                {selectedProviderMeta?.models.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="mt-4 inline-flex cursor-pointer items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={settings.enableFallback}
              onChange={(e) => onUpdateSettings({ enableFallback: e.target.checked })}
              className="h-4 w-4 rounded"
            />
            <span>Automatically fall back to another configured free provider on quota/rate-limit or offline errors</span>
          </label>

          {/* Provider status cards */}
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {providersStatus?.providers.map((p) => (
              <div
                key={p.name}
                className="flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 text-xs"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold">{p.display_name}</span>
                    {p.available ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" aria-label="Available" />
                    ) : (
                      <XCircle className="h-4 w-4 shrink-0 text-amber-500" aria-label="Unavailable" />
                    )}
                  </div>
                  <p className="mt-1 text-[var(--text-secondary)]">{p.status_message}</p>
                  <p className="mt-1.5 font-mono text-[11px] opacity-80">Model: {p.default_model}</p>
                </div>

                <button
                  type="button"
                  disabled={testingProvider === p.name}
                  onClick={() => void handleTest(p.name)}
                  className="mt-3 rounded-lg bg-[var(--bg-subtle)] px-2.5 py-1.5 font-semibold hover:opacity-85 disabled:opacity-50"
                >
                  {testingProvider === p.name ? 'Testing...' : 'Test Connection'}
                </button>
              </div>
            ))}
          </div>

          {testResult && (
            <p className="mt-3 rounded-lg bg-[var(--bg-subtle)] p-2.5 text-xs font-medium" role="status">
              {testResult}
            </p>
          )}
        </section>

        {/* Speech Settings */}
        <section aria-labelledby="speech-settings-heading" className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-sm">
          <h2 id="speech-settings-heading" className="flex items-center gap-2 text-base font-bold">
            <Volume2 className="h-4 w-4 text-blue-500" aria-hidden="true" />
            Speech-to-Text &amp; Text-to-Speech Controls
          </h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="stt-engine-select" className="block text-xs font-semibold text-[var(--text-secondary)]">
                Speech-to-Text Engine
              </label>
              <select
                id="stt-engine-select"
                value={settings.sttEngine}
                onChange={(e) => onUpdateSettings({ sttEngine: e.target.value as TutorSettingsState['sttEngine'] })}
                className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm"
              >
                <option value="webspeech">Browser Web Speech API (Instant, Free)</option>
                <option value="whisper" disabled={!speechCaps?.whisper_available}>
                  Local Whisper ({speechCaps?.whisper_available ? 'Ready' : 'Not enabled in .env'})
                </option>
              </select>
              {speechCaps && (
                <p className="mt-1 text-[11px] text-[var(--text-secondary)]">{speechCaps.whisper_message}</p>
              )}
            </div>

            <div>
              <label htmlFor="tts-engine-select" className="block text-xs font-semibold text-[var(--text-secondary)]">
                Text-to-Speech Engine
              </label>
              <select
                id="tts-engine-select"
                value={settings.ttsEngine}
                onChange={(e) => onUpdateSettings({ ttsEngine: e.target.value as TutorSettingsState['ttsEngine'] })}
                className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm"
              >
                <option value="browser">Browser SpeechSynthesis (Built-in, Free)</option>
                <option value="piper" disabled={!speechCaps?.piper_available}>
                  Local Piper TTS ({speechCaps?.piper_available ? 'Ready' : 'Not configured in .env'})
                </option>
              </select>
              {speechCaps && (
                <p className="mt-1 text-[11px] text-[var(--text-secondary)]">{speechCaps.piper_message}</p>
              )}
            </div>

            <div>
              <label htmlFor="tts-voice-select" className="block text-xs font-semibold text-[var(--text-secondary)]">
                Browser Voice
              </label>
              <select
                id="tts-voice-select"
                value={settings.ttsVoiceURI}
                onChange={(e) => onUpdateSettings({ ttsVoiceURI: e.target.value })}
                className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm"
              >
                <option value="">Default English Voice</option>
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="tts-rate-range" className="block text-xs font-semibold text-[var(--text-secondary)]">
                Speaking Speed: {settings.ttsRate.toFixed(2)}x
              </label>
              <input
                id="tts-rate-range"
                type="range"
                min={0.6}
                max={1.5}
                step={0.05}
                value={settings.ttsRate}
                onChange={(e) => onUpdateSettings({ ttsRate: Number(e.target.value) })}
                className="mt-2.5 w-full"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={settings.autoSpeakResponses}
                onChange={(e) => onUpdateSettings({ autoSpeakResponses: e.target.checked })}
                className="h-4 w-4 rounded"
              />
              <span>Automatically read AI tutor replies aloud in chat</span>
            </label>

            <button
              type="button"
              onClick={() => onSpeakSample('Hello! I am Alex, your free English speaking tutor. How are you today?')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              Test Tutor Voice
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
