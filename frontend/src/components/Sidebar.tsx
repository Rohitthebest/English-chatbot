import {
  Award,
  BarChart3,
  BookOpen,
  MessageSquare,
  Mic,
  Plus,
  Settings,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { AppTab, ConversationSummary, EnglishLevel } from '../types';

interface SidebarProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  level: EnglishLevel;
  onChangeLevel: (level: EnglishLevel) => void;
  conversations: ConversationSummary[];
  activeConversationId: number | null;
  onSelectConversation: (id: number) => void;
  onNewConversation: () => void;
  onDeleteConversation: (id: number) => void;
}

const NAV_ITEMS: Array<{ id: AppTab; label: string; icon: typeof MessageSquare }> = [
  { id: 'chat', label: 'AI Tutor Chat', icon: MessageSquare },
  { id: 'pronunciation', label: 'Pronunciation Lab', icon: Mic },
  { id: 'challenges', label: 'Daily Challenges', icon: Sparkles },
  { id: 'vocabulary', label: 'Vocabulary Bank', icon: BookOpen },
  { id: 'dashboard', label: 'Progress Dashboard', icon: BarChart3 },
  { id: 'settings', label: 'AI & Speech Settings', icon: Settings },
];

const LEVELS: Array<{ id: EnglishLevel; label: string; hint: string }> = [
  { id: 'beginner', label: 'Beginner', hint: 'A1–A2' },
  { id: 'intermediate', label: 'Intermediate', hint: 'B1–B2' },
  { id: 'advanced', label: 'Advanced', hint: 'C1–C2' },
];

export function Sidebar({
  activeTab,
  onSelectTab,
  level,
  onChangeLevel,
  conversations,
  activeConversationId,
  onSelectConversation,
  onNewConversation,
  onDeleteConversation,
}: SidebarProps) {
  return (
    <aside
      aria-label="Tutor Navigation and History"
      className="flex h-full w-full flex-col border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] md:w-76 md:shrink-0 md:border-r md:border-b-0"
    >
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
            <Award className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-bold tracking-tight">FluentFree</p>
            <p className="text-xs text-[var(--text-secondary)]">100% Free AI English Tutor</p>
          </div>
        </div>
      </div>

      <div className="border-b border-[var(--border-subtle)] px-4 py-3">
        <label htmlFor="level-select" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Proficiency Level
        </label>
        <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Proficiency Level">
          {LEVELS.map((item) => {
            const active = level === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => onChangeLevel(item.id)}
                className={`rounded-lg px-2 py-1.5 text-center text-xs font-medium transition ${
                  active
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:opacity-85'
                }`}
              >
                <span className="block">{item.label}</span>
                <span className={`block text-[10px] ${active ? 'text-blue-100' : 'text-[var(--text-secondary)]'}`}>
                  {item.hint}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <nav aria-label="Primary" className="border-b border-[var(--border-subtle)] px-2.5 py-2.5">
        <ul className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => onSelectTab(item.id)}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium transition ${
                    active
                      ? 'bg-blue-600/12 text-blue-600 dark:text-blue-400'
                      : 'text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="flex min-h-0 flex-1 flex-col px-3 py-3">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Conversation History
          </h2>
          <button
            type="button"
            onClick={onNewConversation}
            className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2 py-1 text-xs font-medium text-white hover:bg-blue-700"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            New Chat
          </button>
        </div>

        <div className="scroller min-h-0 flex-1 space-y-1 pr-1">
          {conversations.length === 0 ? (
            <p className="rounded-lg bg-[var(--bg-subtle)] p-3 text-xs text-[var(--text-secondary)]">
              No saved chats yet. Start a new English practice session!
            </p>
          ) : (
            <ul className="space-y-1">
              {conversations.map((conv) => {
                const selected = conv.id === activeConversationId && activeTab === 'chat';
                return (
                  <li key={conv.id} className="group flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onSelectConversation(conv.id)}
                      className={`min-w-0 flex-1 rounded-lg px-2.5 py-2 text-left transition ${
                        selected
                          ? 'bg-[var(--bg-subtle)] font-semibold ring-1 ring-blue-500/40'
                          : 'hover:bg-[var(--bg-subtle)]'
                      }`}
                    >
                      <p className="truncate text-xs font-medium">{conv.title}</p>
                      <p className="mt-0.5 truncate text-[11px] text-[var(--text-secondary)]">
                        {conv.level} · {conv.topic} · {conv.message_count} msgs
                      </p>
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete conversation ${conv.title}`}
                      onClick={() => onDeleteConversation(conv.id)}
                      className="rounded-md p-1.5 text-[var(--text-secondary)] opacity-75 hover:bg-red-500/15 hover:text-red-500 group-hover:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </aside>
  );
}
