import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MessageSquare, Send, Timer, X, Phone, Video, Users } from 'lucide-react';
import api from '../api/client';
import type { CallSession, CallType, Project, ProjectMessage } from '../types';

export interface ChatMember {
  id: number;
  name: string;
  email?: string | null;
  role?: string;
  last_seen_at?: string | null;
}

interface ChatDropdownProps {
  projects: Project[];
  currentUserId?: number | null;
  members?: ChatMember[];
}

const AVATAR_COLORS = [
  'bg-blue-500',
  'bg-violet-500',
  'bg-emerald-500',
  'bg-amber-500',
  'bg-rose-500',
  'bg-cyan-500',
  'bg-indigo-500',
];

const colorFor = (name: string) => {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) % 997;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
};

const initialsOf = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0].toUpperCase())
    .join('');

const firstNameOf = (name: string) => name.split(' ').filter(Boolean)[0] ?? name;

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const timeOf = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

const presenceOf = (lastSeenAt?: string | null) => {
  if (!lastSeenAt) {
    return { dot: 'bg-gray-400', label: 'Offline' };
  }

  const diff = Date.now() - new Date(lastSeenAt).getTime();
  if (diff <= 60_000) {
    return { dot: 'bg-emerald-500', label: 'Online' };
  }
  if (diff <= 5 * 60_000) {
    const minutes = Math.max(1, Math.floor(diff / 60_000));
    return { dot: 'bg-amber-400', label: `Last seen ${minutes} min ago` };
  }
  return { dot: 'bg-gray-400', label: 'Offline' };
};

export const ChatDropdown: React.FC<ChatDropdownProps> = ({
  projects,
  currentUserId,
  members = [],
}) => {
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(projects[0]?.id ?? null);
  const [messages, setMessages] = useState<ProjectMessage[]>([]);
  const [body, setBody] = useState('');
  const [mentioned, setMentioned] = useState<ChatMember[]>([]);
  const [activeCall, setActiveCall] = useState<CallSession | null>(null);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [liveMembers, setLiveMembers] = useState<ChatMember[] | null>(null);
  const [unreadProjects, setUnreadProjects] = useState<number[]>([]);
  const [, setPresenceTick] = useState(0);
  const seenRef = useRef<Record<number, number>>({});
  const threadRef = useRef<HTMLDivElement>(null);

  const selectedProject = projects.find((p) => p.id === selectedId) ?? null;
  const memberSource = liveMembers ?? members;

  const availableMembers = useMemo(() => {
    const map = new Map<number, ChatMember>();
    memberSource.forEach((member) => map.set(member.id, member));

    if (selectedProject?.user && !map.has(selectedProject.user.id)) {
      map.set(selectedProject.user.id, {
        id: selectedProject.user.id,
        name: selectedProject.user.name,
        email: selectedProject.user.email,
      });
    }

    (selectedProject?.tasks ?? []).forEach((task) => {
      if (task.assignee && !map.has(task.assignee.id)) {
        map.set(task.assignee.id, {
          id: task.assignee.id,
          name: task.assignee.name,
          email: task.assignee.email,
        });
      }
    });

    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [memberSource, selectedProject]);

  const loadMessages = useCallback(
    async (silent = false) => {
      if (!selectedId) return;
      if (!silent) setLoading(true);
      try {
        const { data } = await api.get<ProjectMessage[]>(`/projects/${selectedId}/messages`);
        setMessages(data);
        setError('');
      } catch (err: any) {
        if (!silent) setError(err.response?.data?.message || 'Failed to load messages.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [selectedId],
  );

  const markProjectSeen = useCallback(
    (projectId: number, messageId: number) => {
      if (currentUserId == null || messageId <= 0) return;

      const previous = seenRef.current[projectId] ?? 0;
      if (messageId <= previous) return;

      seenRef.current = { ...seenRef.current, [projectId]: messageId };
      try {
        localStorage.setItem(`chat_seen_${currentUserId}`, JSON.stringify(seenRef.current));
      } catch {
        // In-memory tracking still works without storage.
      }
    },
    [currentUserId],
  );

  // Keep a valid selection as the project list loads or changes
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
      loadMessages();
    }
  }, [open, selectedId, loadMessages]);

  // Light polling keeps the conversation live while the panel is open
  useEffect(() => {
    if (!open || !selectedId) return;
    const timer = window.setInterval(() => loadMessages(true), 5000);
    return () => window.clearInterval(timer);
  }, [open, selectedId, loadMessages]);

  // Watch for a group call running on the selected project
  useEffect(() => {
    if (!open || !selectedId) {
      setActiveCall(null);
      return;
    }

    let alive = true;
    const loadActiveCall = async () => {
      try {
        const { data } = await api.get<CallSession[]>('/calls/active');
        if (!alive) return;
        setActiveCall(
          data.find(
            (call) =>
              call.scope === 'group' &&
              call.project_id === selectedId &&
              call.status !== 'ended',
          ) ?? null,
        );
      } catch {
        // Calls are optional; chat should keep working if this request fails.
      }
    };

    loadActiveCall();
    const timer = window.setInterval(loadActiveCall, 5000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [open, selectedId]);

  // Poll the latest message per project so the chat icon can show unread activity
  useEffect(() => {
    if (currentUserId == null) return;

    const storageKey = `chat_seen_${currentUserId}`;
    try {
      const raw = localStorage.getItem(storageKey);
      seenRef.current = raw ? JSON.parse(raw) : {};
    } catch {
      seenRef.current = {};
    }

    let alive = true;
    const loadLatest = async () => {
      try {
        const { data } = await api.get<ProjectMessage[]>('/messages/latest');
        if (!alive) return;

        const unread = data
          .filter(
            (message) =>
              message.user_id !== currentUserId &&
              (seenRef.current[message.project_id] ?? 0) < message.id,
          )
          .map((message) => message.project_id);

        setUnreadProjects(Array.from(new Set(unread)));
      } catch {
        // The badge is optional; chat should keep working if this request fails.
      }
    };

    loadLatest();
    const timer = window.setInterval(loadLatest, 12_000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [currentUserId]);

  // Refresh member presence, and re-evaluate the online/away/offline colours
  useEffect(() => {
    if (currentUserId == null) return;

    let alive = true;
    const loadMembers = async () => {
      try {
        const { data } = await api.get<ChatMember[]>('/organization/members');
        if (alive) setLiveMembers(data);
      } catch {
        // Fall back to the members passed in by the dashboard.
      }
    };

    loadMembers();
    const timer = window.setInterval(loadMembers, 30_000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [currentUserId]);

  useEffect(() => {
    const timer = window.setInterval(() => setPresenceTick((tick) => tick + 1), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  // Messages in the open project are considered read
  useEffect(() => {
    if (!open || !selectedId) return;

    const projectMessages = messages.filter((message) => message.project_id === selectedId);
    if (projectMessages.length === 0) return;

    markProjectSeen(selectedId, Math.max(...projectMessages.map((message) => message.id)));
    setUnreadProjects((prev) =>
      prev.includes(selectedId) ? prev.filter((id) => id !== selectedId) : prev,
    );
  }, [open, selectedId, messages, markProjectSeen]);

  useEffect(() => {
    const el = threadRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  useEffect(() => {
    setMentioned([]);
  }, [selectedId]);

  const isMentioned = (member: ChatMember) => mentioned.some((m) => m.id === member.id);

  const toggleMention = (member: ChatMember) => {
    if (isMentioned(member)) {
      setMentioned((prev) => prev.filter((m) => m.id !== member.id));
      setBody((prev) =>
        prev.replace(new RegExp(`@${escapeRegExp(member.name)}\\s?`, 'g'), '').replace(/\s{2,}/g, ' '),
      );
      return;
    }

    setMentioned((prev) => [...prev, member]);
    setBody((prev) => {
      if (prev.includes(`@${member.name}`)) return prev;
      const separator = prev && !prev.endsWith(' ') ? ' ' : '';
      return `${prev}${separator}@${member.name} `;
    });
  };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = body.trim();
    if (!text || !selectedId || sending) return;

    setSending(true);
    setError('');
    try {
      const { data } = await api.post<ProjectMessage>(`/projects/${selectedId}/messages`, {
        body: text,
        mentioned_user_ids: mentioned.map((m) => m.id),
      });
      setMessages((prev) => [...prev, data]);
      setBody('');
      setMentioned([]);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Could not send your message.');
    } finally {
      setSending(false);
    }
  };

  const startGroupCall = (type: CallType) => {
    if (!selectedId) return;
    window.dispatchEvent(
      new CustomEvent('call:start', {
        detail: { projectId: selectedId, type, scope: 'group' },
      }),
    );
  };

  const startDirectCall = (member: ChatMember, type: CallType) => {
    if (!selectedId) return;
    window.dispatchEvent(
      new CustomEvent('call:start', {
        detail: {
          projectId: selectedId,
          type,
          scope: 'direct',
          targetUserId: member.id,
        },
      }),
    );
  };

  const joinGroupCall = () => {
    if (!activeCall) return;
    window.dispatchEvent(
      new CustomEvent('call:join', { detail: { callId: activeCall.id } }),
    );
  };

  const renderBody = (message: ProjectMessage) => {
    const names = (message.mentioned_users ?? []).map((user) => user.name);
    if (names.length === 0) return message.body;

    const pattern = new RegExp(`(@(?:${names.map(escapeRegExp).join('|')}))`, 'g');
    const parts = message.body.split(pattern);

    return parts.map((part, index) =>
      names.some((name) => part === `@${name}`) ? (
        <span key={index} className="font-semibold underline decoration-2 underline-offset-2">
          {part}
        </span>
      ) : (
        <React.Fragment key={index}>{part}</React.Fragment>
      ),
    );
  };

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="relative h-9 w-9 flex items-center justify-center rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-100 transition-colors"
        title={unreadProjects.length > 0 ? 'Project chat · new messages' : 'Project chat'}
      >
        <MessageSquare size={18} />
        {unreadProjects.length > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center border-2 border-white">
            {unreadProjects.length > 9 ? '9+' : unreadProjects.length}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="fixed left-4 right-4 top-16 sm:absolute sm:left-auto sm:right-0 sm:top-auto sm:mt-2 w-auto sm:w-[400px] max-w-[calc(100vw-2rem)] bg-white rounded-xl shadow-xl border border-gray-200 z-50 overflow-hidden flex flex-col max-h-[80vh]">
            <div className="px-4 py-3 border-b border-gray-100">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-semibold text-gray-900">Project Chat</h3>
                  <p className="text-[11px] text-gray-500">
                    Everyone on the project sees messages · tap an avatar to @mention
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {selectedProject && (
                    <>
                      <button
                        onClick={() => startGroupCall('audio')}
                        className="h-8 w-8 flex items-center justify-center rounded-md border border-gray-200 text-gray-500 hover:text-blue-600 hover:border-blue-300 transition-colors"
                        title="Start group audio call"
                      >
                        <Phone size={14} />
                      </button>
                      <button
                        onClick={() => startGroupCall('video')}
                        className="h-8 w-8 flex items-center justify-center rounded-md border border-gray-200 text-gray-500 hover:text-blue-600 hover:border-blue-300 transition-colors"
                        title="Start group video call"
                      >
                        <Video size={15} />
                      </button>
                    </>
                  )}
                  <button
                    onClick={() => setOpen(false)}
                    className="text-gray-400 hover:text-gray-600 ml-0.5"
                    title="Close chat"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>

              {projects.length > 0 ? (
                <select
                  value={selectedId ?? ''}
                  onChange={(e) => setSelectedId(Number(e.target.value))}
                  className="mt-2 w-full text-xs px-2 py-1.5 border border-gray-200 rounded-md bg-white text-gray-700 focus:outline-none focus:ring-1 focus:ring-blue-400"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              ) : (
                <p className="text-[11px] text-gray-500 mt-2">No project conversations available yet.</p>
              )}
            </div>

            {selectedProject && availableMembers.length > 0 && (
              <div className="px-3 pt-2 pb-1.5 border-b border-gray-100">
                <div className="flex items-center justify-between mb-1">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                    Team
                  </p>
                  <span className="text-[10px] text-gray-400 flex items-center gap-1">
                    <Users size={10} /> {availableMembers.length}
                  </span>
                </div>
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {availableMembers.map((member) => {
                    const presence = presenceOf(member.last_seen_at);
                    return (
                      <div key={member.id} className="shrink-0 w-[54px] flex flex-col items-center">
                        <button
                          onClick={() => toggleMention(member)}
                          title={`Mention ${member.name} · ${presence.label}`}
                          aria-label={`Mention ${member.name}, ${presence.label}`}
                          className={`relative h-9 w-9 rounded-full ${colorFor(member.name)} text-white text-[10px] font-bold flex items-center justify-center transition-all ${
                            isMentioned(member)
                              ? 'ring-2 ring-offset-2 ring-blue-500'
                              : 'hover:brightness-110'
                          }`}
                        >
                          {initialsOf(member.name)}
                          {isMentioned(member) && (
                            <span className="absolute -top-1 -right-1 h-3.5 w-3.5 rounded-full bg-white text-blue-600 text-[8px] flex items-center justify-center border border-blue-200">
                              @
                            </span>
                          )}
                          <span
                            className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white ${presence.dot}`}
                            title={presence.label}
                          />
                        </button>
                        <span className="text-[9px] text-gray-500 truncate w-full text-center mt-0.5">
                          {firstNameOf(member.name)}
                        </span>
                        <div className="flex items-center gap-0.5 mt-0.5">
                          <button
                            onClick={() => startDirectCall(member, 'audio')}
                            title={`Audio call ${member.name}`}
                            className="text-gray-400 hover:text-blue-600 transition-colors"
                          >
                            <Phone size={9} />
                          </button>
                          <button
                            onClick={() => startDirectCall(member, 'video')}
                            title={`Video call ${member.name}`}
                            className="text-gray-400 hover:text-blue-600 transition-colors"
                          >
                            <Video size={10} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {activeCall && (
              <div className="px-4 py-2 bg-emerald-50 border-b border-emerald-100 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                  <span className="text-[11px] text-emerald-800 truncate">
                    Group {activeCall.type} call in progress ·{' '}
                    {activeCall.participants.filter((p) => p.status === 'joined').length} in call
                  </span>
                </div>
                <button
                  onClick={joinGroupCall}
                  className="text-[11px] px-2.5 py-1 rounded-md bg-emerald-600 text-white font-semibold hover:bg-emerald-700 shrink-0"
                >
                  Join
                </button>
              </div>
            )}

            {error && (
              <div className="px-4 py-2 text-[11px] text-red-700 bg-red-50 border-b border-red-100">
                {error}
              </div>
            )}

            <div
              ref={threadRef}
              className="flex-1 min-h-[220px] overflow-y-auto px-4 py-3 space-y-3 bg-slate-50/50"
            >
              {loading ? (
                <p className="text-xs text-gray-400 text-center py-8">Loading conversation...</p>
              ) : !selectedProject ? (
                <p className="text-xs text-gray-400 text-center py-8">Select a project to start chatting.</p>
              ) : messages.length === 0 ? (
                <div className="text-center py-8">
                  <MessageSquare size={22} className="mx-auto text-gray-300" />
                  <p className="text-xs text-gray-500 mt-2">No messages yet in {selectedProject.name}.</p>
                  <p className="text-[11px] text-gray-400 mt-0.5">Say hello to your project team.</p>
                </div>
              ) : (
                messages.map((message) => {
                  const mine = currentUserId != null && message.user_id === currentUserId;
                  const mentionedMe =
                    currentUserId != null &&
                    (message.mentioned_users ?? []).some((user) => user.id === currentUserId);
                  const name = message.user?.name ?? 'Teammate';

                  return (
                    <div key={message.id} className={`flex items-end gap-2 ${mine ? 'flex-row-reverse' : ''}`}>
                      {!mine && (
                        <div className={`h-7 w-7 rounded-full ${colorFor(name)} text-white flex items-center justify-center text-[10px] font-bold shrink-0`}>
                          {initialsOf(name)}
                        </div>
                      )}
                      <div className={`max-w-[78%] ${mine ? 'items-end' : 'items-start'} flex flex-col`}>
                        {!mine && (
                          <span className="text-[10px] text-gray-500 mb-0.5 px-0.5">{name}</span>
                        )}
                        {mentionedMe && (
                          <span className="text-[9px] text-amber-600 font-semibold mb-0.5 px-0.5">
                            You were mentioned
                          </span>
                        )}
                        <div
                          className={`px-3 py-2 rounded-2xl text-xs whitespace-pre-line break-words ${
                            mine
                              ? 'bg-blue-600 text-white rounded-br-md'
                              : 'bg-white text-gray-800 border border-gray-200 rounded-bl-md'
                          } ${mentionedMe ? 'ring-2 ring-amber-300' : ''}`}
                        >
                          {renderBody(message)}
                        </div>
                        <span className="text-[9px] text-gray-400 mt-0.5 px-0.5">
                          {timeOf(message.created_at)}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <form onSubmit={send} className="p-3 border-t border-gray-100 bg-white">
              {mentioned.length > 0 && (
                <div className="flex flex-wrap gap-1 mb-2">
                  {mentioned.map((member) => (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => toggleMention(member)}
                      className="text-[10px] px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 flex items-center gap-1"
                      title={`Remove mention of ${member.name}`}
                    >
                      @{member.name} <X size={9} />
                    </button>
                  ))}
                </div>
              )}
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  disabled={!selectedId || sending}
                  placeholder={
                    selectedProject
                      ? `Message ${selectedProject.name} or @mention a teammate...`
                      : 'Select a project...'
                  }
                  maxLength={2000}
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-md text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:bg-gray-50"
                />
                <button
                  type="submit"
                  disabled={!selectedId || sending || !body.trim()}
                  className="h-9 w-9 flex items-center justify-center rounded-md bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 shrink-0"
                  title="Send message"
                >
                  {sending ? <Timer size={15} /> : <Send size={15} />}
                </button>
              </div>
            </form>
          </div>
        </>
      )}
    </div>
  );
};

export default ChatDropdown;
