import React, { useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Timer,
} from 'lucide-react';
import api from '../api/client';
import type { OverdueReminder } from '../types';

interface ReminderAlertsProps {
  reminders: OverdueReminder[];
  onOpenProject: (projectId: number) => void;
  /** called after a reminder is cleared so the dashboard can refresh */
  onChanged: () => void;
}

const COLLAPSE_KEY = 'reminders_collapsed';

export const ReminderAlerts: React.FC<ReminderAlertsProps> = ({
  reminders,
  onOpenProject,
  onChanged,
}) => {
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === '1';
    } catch {
      return false;
    }
  });

  if (reminders.length === 0) return null;

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0');
      } catch {
        // Storage may be unavailable; the toggle still works for this session.
      }
      return next;
    });
  };

  const withoutSprint = reminders.filter((r) => !r.is_sprint);
  const withSprint = reminders.filter((r) => r.is_sprint);

  const markDone = async (reminder: OverdueReminder) => {
    setBusyId(reminder.id);
    setError('');
    try {
      await api.patch(`/tasks/${reminder.id}`, { status: 'done' });
      onChanged();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Could not clear this reminder.');
    } finally {
      setBusyId(null);
    }
  };

  const row = (reminder: OverdueReminder, strong: boolean) => (
    <div
      key={reminder.id}
      className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2.5 ${
        strong ? 'bg-red-50/40' : 'bg-white/60'
      }`}
    >
      <AlertTriangle
        size={14}
        className={strong ? 'text-red-500 shrink-0' : 'text-amber-500 shrink-0'}
      />
      <span className="text-sm font-medium text-gray-800 truncate max-w-[280px]" title={reminder.title}>
        {reminder.title}
      </span>

      <button
        onClick={() => onOpenProject(reminder.project_id)}
        className="text-[10px] px-2 py-1 rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 font-medium truncate max-w-[140px] shrink-0 transition-colors"
        title={`Open ${reminder.project.name}`}
      >
        {reminder.project.name}
      </button>

      <span className={`text-[10px] px-2 py-0.5 rounded font-semibold shrink-0 ${
        reminder.priority === 'high'
          ? 'bg-red-100 text-red-700'
          : reminder.priority === 'medium'
          ? 'bg-amber-100 text-amber-800'
          : 'bg-gray-100 text-gray-600'
      }`}>
        {reminder.priority}
      </span>

      <span className={`text-[11px] font-semibold shrink-0 flex items-center gap-1 ${
        strong ? 'text-red-600' : 'text-amber-700'
      }`}>
        <CalendarClock size={11} />
        {reminder.days_overdue === 0
          ? 'Due today'
          : `${reminder.days_overdue} day${reminder.days_overdue === 1 ? '' : 's'} overdue`}
      </span>

      <span className="text-[10px] text-gray-400 shrink-0">
        was due {new Date(reminder.due_date).toLocaleDateString()}
      </span>

      <div className="ml-auto flex items-center gap-2 shrink-0">
        <button
          onClick={() => onOpenProject(reminder.project_id)}
          className="text-[10px] text-slate-500 hover:text-slate-800 flex items-center gap-0.5 font-medium"
        >
          Open <ArrowUpRight size={11} />
        </button>
        <button
          onClick={() => markDone(reminder)}
          disabled={busyId === reminder.id}
          className="text-[10px] px-2 py-1 rounded-md bg-green-600 text-white font-semibold hover:bg-green-700 disabled:opacity-50 flex items-center gap-1 transition-colors"
        >
          {busyId === reminder.id ? <Timer size={11} /> : <CheckCircle2 size={11} />}
          {busyId === reminder.id ? 'Clearing' : 'Mark done'}
        </button>
      </div>
    </div>
  );

  return (
    <div className="bg-white rounded-xl border border-red-200 shadow-sm overflow-hidden">
      <div className="px-4 py-3 bg-red-50 border-b border-red-100 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-red-100 flex items-center justify-center">
            <AlertTriangle size={16} className="text-red-600" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-red-900">
              {reminders.length} overdue {reminders.length === 1 ? 'reminder' : 'reminders'}
            </h2>
            <p className="text-[11px] text-red-600">
              {collapsed
                ? 'Collapsed — expand to review overdue work.'
                : 'These stay here until completed · collapse to keep them out of the way.'}
            </p>
          </div>
        </div>
        <button
          onClick={toggleCollapsed}
          className="h-7 w-7 -mr-1 flex items-center justify-center rounded-md text-red-400 hover:text-red-700 hover:bg-red-100 transition-colors shrink-0"
          title={collapsed ? 'Expand reminders' : 'Collapse reminders'}
          aria-label={collapsed ? 'Expand reminders' : 'Collapse reminders'}
          aria-expanded={!collapsed}
        >
          {collapsed ? <ChevronDown size={17} /> : <ChevronUp size={17} />}
        </button>
      </div>

      {!collapsed && (
        <>
          {error && (
            <div className="px-4 py-2 text-[11px] text-red-700 bg-red-50 border-b border-red-100">
              {error}
            </div>
          )}

          {withoutSprint.length > 0 && (
            <div>
              <p className="px-4 pt-2.5 pb-1 text-[10px] font-bold uppercase tracking-wide text-red-500">
                Needs attention now · no sprint will roll this over
              </p>
              <div className="divide-y divide-red-100/70">
                {withoutSprint.map((r) => row(r, true))}
              </div>
            </div>
          )}

          {withSprint.length > 0 && (
            <div className={withoutSprint.length > 0 ? 'border-t border-amber-100' : ''}>
              <p className="px-4 pt-2.5 pb-1 text-[10px] font-bold uppercase tracking-wide text-amber-600">
                Sprint tasks overdue
              </p>
              <div className="divide-y divide-amber-100/70">
                {withSprint.map((r) => row(r, false))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default ReminderAlerts;
