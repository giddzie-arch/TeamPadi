import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CheckSquare,
  FolderKanban,
  History,
  MessageSquare,
  Phone,
  RefreshCw,
  Search,
  Settings,
  Users,
} from 'lucide-react';
import api from '../api/client';
import type { ActivityLog } from '../types';

interface PaginatedLogs {
  data: ActivityLog[];
  current_page: number;
  last_page: number;
  total: number;
}

const iconFor = (action: string) => {
  if (action.startsWith('project.')) return FolderKanban;
  if (action.startsWith('task.')) return CheckSquare;
  if (action.startsWith('message.')) return MessageSquare;
  if (action.startsWith('call.')) return Phone;
  if (action.startsWith('member.') || action.startsWith('invitation.')) return Users;
  if (action.startsWith('organization.') || action.startsWith('auth.')) return Settings;
  return Activity;
};

const relativeTime = (iso: string) => {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} day${days === 1 ? '' : 's'} ago`;
  return new Date(iso).toLocaleDateString();
};

export const ActivityLogView: React.FC = () => {
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);

  const load = useCallback(async (targetPage = page, term = query) => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get<PaginatedLogs>('/activity-logs', {
        params: { page: targetPage, search: term || undefined },
      });
      setLogs(data.data ?? []);
      setPage(data.current_page ?? targetPage);
      setLastPage(data.last_page ?? 1);
      setTotal(data.total ?? 0);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Could not load the activity log.');
    } finally {
      setLoading(false);
    }
  }, [page, query]);

  useEffect(() => {
    load(1, '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setQuery(search);
    load(1, search);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2">
            <History size={18} className="text-blue-600" />
            Activity Log
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            A complete trail of changes across your organization. Visible to the owner only.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <form onSubmit={submitSearch} className="relative flex-1 sm:flex-none">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search activity..."
              className="w-full sm:w-56 pl-8 pr-3 py-2 border border-gray-300 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </form>
          <button
            onClick={() => load(page, query)}
            disabled={loading}
            className="h-9 w-9 flex items-center justify-center rounded-lg border border-gray-300 text-gray-500 hover:bg-gray-100 disabled:opacity-50"
            title="Refresh activity"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 text-red-700 p-3 rounded-md text-sm border border-red-200">
          {error}
        </div>
      )}

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-4 sm:px-5 py-3 border-b border-gray-100 flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">
            {total} recorded {total === 1 ? 'action' : 'actions'}
          </p>
          {lastPage > 1 && (
            <p className="text-[11px] text-gray-400">
              Page {page} of {lastPage}
            </p>
          )}
        </div>

        {loading ? (
          <div className="py-16 text-center text-sm text-gray-500">Loading activity...</div>
        ) : logs.length === 0 ? (
          <div className="py-16 text-center">
            <History size={24} className="mx-auto text-gray-300" />
            <p className="text-sm text-gray-600 font-medium mt-2">No activity yet</p>
            <p className="text-xs text-gray-400 mt-0.5">
              Creating projects, updating tasks and inviting teammates will show up here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {logs.map((log) => {
              const Icon = iconFor(log.action);
              const metaEntries = Object.entries(log.meta ?? {}).filter(
                ([key]) => !['project_id', 'user_id', 'assigned_to', 'sprint_id', 'depends_on'].includes(key),
              );

              return (
                <div key={log.id} className="px-4 sm:px-5 py-3.5 flex items-start gap-3">
                  <div className="h-8 w-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0 mt-0.5">
                    <Icon size={15} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <p className="text-sm font-medium text-gray-900">{log.description}</p>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 font-medium">
                        {log.action}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-500 mt-0.5">
                      {log.user?.name ?? 'System'}
                      {log.subject_id ? ` · #${log.subject_id}` : ''}
                      {' · '}
                      <span title={new Date(log.created_at).toLocaleString()}>
                        {relativeTime(log.created_at)}
                      </span>
                    </p>
                    {metaEntries.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {metaEntries.slice(0, 4).map(([key, value]) => (
                          <span
                            key={key}
                            className="text-[10px] px-1.5 py-0.5 rounded bg-gray-50 border border-gray-100 text-gray-500 max-w-full truncate"
                          >
                            {key}: {String(value)}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <span className="text-[10px] text-gray-400 shrink-0 hidden sm:block">
                    {new Date(log.created_at).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {lastPage > 1 && (
          <div className="px-4 sm:px-5 py-3 border-t border-gray-100 flex items-center justify-between">
            <button
              onClick={() => load(page - 1, query)}
              disabled={page <= 1 || loading}
              className="text-xs px-3 py-1.5 rounded-md border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              onClick={() => load(page + 1, query)}
              disabled={page >= lastPage || loading}
              className="text-xs px-3 py-1.5 rounded-md border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default ActivityLogView;
