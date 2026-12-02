import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bot, Send, Sparkles, Timer, Trash2, X } from 'lucide-react';
import api from '../api/client';
import type { AssistantMessage, Project } from '../types';

interface MePaddiProps {
  projects: Project[];
}

const SUGGESTIONS = [
  "What's the status of this project?",
  "What's overdue right now?",
  'What should we do next?',
  'Show me the blockers',
];

export const MePaddi: React.FC<MePaddiProps> = ({ projects }) => {
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(projects[0]?.id ?? null);
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [recommendations, setRecommendations] = useState<string[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const threadRef = useRef<HTMLDivElement>(null);

  const selectedProject = projects.find((p) => p.id === selectedId) ?? null;

  const loadConversation = useCallback(async () => {
    if (!selectedId) return;
    setLoading(true);
    try {
      const { data } = await api.get<AssistantMessage[]>(`/projects/${selectedId}/assistant/messages`);
      setMessages(data);
      setRecommendations([]);
      setError('');
    } catch (err: any) {
      setError(err.response?.data?.message || 'MePaddi could not load this conversation.');
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    if (projects.length === 0) {
      setSelectedId(null);
      return;
    }
    if (selectedId == null || !projects.some((p) => p.id === selectedId)) {
      setSelectedId(projects[0].id);
    }
  }, [projects, selectedId]);

  useEffect(() => {
    if (open && selectedId) {
      loadConversation();
    }
  }, [open, selectedId, loadConversation]);

  useEffect(() => {
    const el = threadRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, sending]);

  const sendMessage = async (raw: string) => {
    const text = raw.trim();
    if (!text || !selectedId || sending) return;

    const optimistic: AssistantMessage = {
      id: -Date.now(),
      project_id: selectedId,
      user_id: 0,
      role: 'user',
      body: text,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, optimistic]);
    setInput('');
    setError('');
    setSending(true);
    setRecommendations([]);

    try {
      const { data } = await api.post<{
        user_message: AssistantMessage;
        assistant_message: AssistantMessage;
        recommendations: string[];
      }>(`/projects/${selectedId}/assistant/messages`, { message: text });

      setMessages((prev) => [
        ...prev.filter((m) => m.id !== optimistic.id),
        data.user_message,
        data.assistant_message,
      ]);
      setRecommendations(data.recommendations ?? []);
    } catch (err: any) {
      setMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
      setError(err.response?.data?.message || 'MePaddi could not answer that right now.');
    } finally {
      setSending(false);
    }
  };

  const clearConversation = async () => {
    if (!selectedId) return;
    try {
      await api.delete(`/projects/${selectedId}/assistant/messages`);
      setMessages([]);
      setRecommendations([]);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Could not clear the conversation.');
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  };

  return (
    <>
      <button
        onClick={() => setOpen((v) => !v)}
        className="fixed bottom-6 right-6 z-40 h-14 w-14 rounded-full bg-slate-900 text-white shadow-lg shadow-slate-900/30 flex items-center justify-center hover:bg-slate-800 transition-colors"
        title="Ask MePaddi"
      >
        {open ? <X size={20} /> : <Sparkles size={22} className="text-blue-400" />}
      </button>

      {open && (
        <div className="fixed bottom-24 right-6 z-50 w-[390px] max-w-[calc(100vw-2rem)] bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden flex flex-col h-[560px] max-h-[calc(100vh-8rem)]">
          <div className="px-4 py-3 bg-slate-900 text-white flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-9 w-9 rounded-lg bg-blue-600 flex items-center justify-center shrink-0">
                <Bot size={18} />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold leading-tight">MePaddi</h3>
                <p className="text-[11px] text-slate-400">Project guide &amp; task coach</p>
              </div>
            </div>
            <button onClick={() => setOpen(false)} className="text-slate-400 hover:text-white shrink-0 mt-0.5" title="Close MePaddi">
              <X size={16} />
            </button>
          </div>

          <div className="px-3 py-2 border-b border-gray-100 bg-gray-50 flex items-center gap-2">
            {projects.length > 0 ? (
              <select
                value={selectedId ?? ''}
                onChange={(e) => setSelectedId(Number(e.target.value))}
                className="flex-1 text-xs px-2 py-1.5 border border-gray-200 rounded-md bg-white text-gray-700 focus:outline-none focus:ring-1 focus:ring-blue-400"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            ) : (
              <p className="flex-1 text-[11px] text-gray-500">No projects available yet.</p>
            )}
            {messages.length > 0 && (
              <button
                onClick={clearConversation}
                className="text-[10px] text-gray-500 hover:text-red-600 flex items-center gap-1 font-medium shrink-0"
                title="Clear conversation"
              >
                <Trash2 size={12} /> Clear
              </button>
            )}
          </div>

          {error && (
            <div className="px-4 py-2 text-[11px] text-red-700 bg-red-50 border-b border-red-100">
              {error}
            </div>
          )}

          <div ref={threadRef} className="flex-1 overflow-y-auto px-4 py-3 space-y-3 bg-slate-50/40">
            {loading ? (
              <p className="text-xs text-gray-400 text-center py-8">MePaddi is reading the project...</p>
            ) : !selectedProject ? (
              <p className="text-xs text-gray-400 text-center py-8">Create a project, then I can help you finish it.</p>
            ) : messages.length === 0 ? (
              <div className="py-4">
                <div className="flex items-start gap-2.5">
                  <div className="h-7 w-7 rounded-full bg-slate-900 text-blue-400 flex items-center justify-center shrink-0">
                    <Sparkles size={13} />
                  </div>
                  <div className="bg-white border border-gray-200 rounded-2xl rounded-tl-md px-3 py-2 text-xs text-gray-700">
                    Hi, I'm <span className="font-semibold">MePaddi</span>. I'll explain where{' '}
                    <span className="font-semibold">{selectedProject.name}</span> stands and recommend ways
                    to finish the open work. What would you like to know?
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {SUGGESTIONS.map((prompt) => (
                    <button
                      key={prompt}
                      onClick={() => sendMessage(prompt)}
                      className="text-[11px] px-2.5 py-1.5 rounded-full bg-white border border-gray-200 text-gray-600 hover:border-blue-300 hover:text-blue-700 transition-colors text-left"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((message) => {
                const isAssistant = message.role === 'assistant';
                return (
                  <div key={message.id} className={`flex items-start gap-2 ${isAssistant ? '' : 'flex-row-reverse'}`}>
                    {isAssistant && (
                      <div className="h-7 w-7 rounded-full bg-slate-900 text-blue-400 flex items-center justify-center shrink-0">
                        <Sparkles size={13} />
                      </div>
                    )}
                    <div
                      className={`max-w-[82%] px-3 py-2 rounded-2xl text-xs whitespace-pre-line break-words ${
                        isAssistant
                          ? 'bg-white text-gray-800 border border-gray-200 rounded-tl-md'
                          : 'bg-blue-600 text-white rounded-tr-md'
                      }`}
                    >
                      {message.body}
                    </div>
                  </div>
                );
              })
            )}

            {sending && (
              <div className="flex items-center gap-2 text-[11px] text-gray-400 pl-1">
                <Timer size={12} className="animate-pulse" /> MePaddi is thinking...
              </div>
            )}

            {!sending && recommendations.length > 0 && (
              <div className="bg-blue-50 border border-blue-100 rounded-xl p-2.5">
                <p className="text-[10px] font-bold uppercase tracking-wide text-blue-600 mb-1">
                  Suggested focus
                </p>
                <ul className="space-y-1">
                  {recommendations.slice(0, 3).map((rec) => (
                    <li key={rec} className="text-[11px] text-blue-900 flex gap-1.5">
                      <span className="text-blue-400">•</span>
                      <span>{rec}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <form onSubmit={submit} className="p-3 border-t border-gray-100 bg-white">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={!selectedId || sending}
                placeholder="Ask MePaddi about this project..."
                maxLength={1000}
                className="flex-1 px-3 py-2 border border-gray-300 rounded-md text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:bg-gray-50"
              />
              <button
                type="submit"
                disabled={!selectedId || sending || !input.trim()}
                className="h-9 w-9 flex items-center justify-center rounded-md bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-40 shrink-0"
                title="Send to MePaddi"
              >
                {sending ? <Timer size={15} /> : <Send size={15} />}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
};

export default MePaddi;
