import React, { useState } from 'react';
import { CheckCircle2, Circle, ListTodo, AlertTriangle, ChevronRight } from 'lucide-react';
import type { Project, Task } from '../types';

interface MyTasksProps {
  projects: Project[];
  userId: number | null | undefined;
  loading?: boolean;
  onOpenProject?: (p: Project) => void;
  /** compact variant kept for API compatibility */
  compact?: boolean;
  /** stretch to fill the available column height (dashboard layout) */
  fill?: boolean;
  title?: string;
  emptyLabel?: string;
}

const statusStyles: Record<Task['status'], string> = {
  done: 'bg-green-50 text-green-700 border-green-200',
  in_progress: 'bg-blue-50 text-blue-700 border-blue-200',
  todo: 'bg-gray-50 text-gray-600 border-gray-200',
};

const priorityStyles: Record<Task['priority'], string> = {
  high: 'bg-red-100 text-red-700',
  medium: 'bg-amber-100 text-amber-800',
  low: 'bg-gray-100 text-gray-600',
};

type Filter = 'all' | 'todo' | 'in_progress' | 'done';

export const MyTasks: React.FC<MyTasksProps> = ({
  projects,
  userId,
  loading = false,
  onOpenProject,
  fill = false,
  title = 'My Tasks',
  emptyLabel = 'No tasks assigned to you yet.',
}) => {
  const [filter, setFilter] = useState<Filter>('all');

  const mine = projects.flatMap((p) =>
    (p.tasks ?? [])
      .filter((t) => userId != null && t.assignee?.id === userId)
      .map((t) => ({ task: t, project: p })),
  );

  const done = mine.filter((r) => r.task.status === 'done').length;
  const inProgress = mine.filter((r) => r.task.status === 'in_progress').length;
  const todo = mine.filter((r) => r.task.status === 'todo').length;
  const overdueNow = mine.filter(
    (r) => r.task.status !== 'done' && r.task.due_date && new Date(r.task.due_date) < new Date(),
  ).length;
  const pct = mine.length ? Math.round((done / mine.length) * 100) : 0;

  const visible = mine.filter((r) => (filter === 'all' ? true : r.task.status === filter));

  const filters: { key: Filter; label: string; count: number }[] = [
    { key: 'all', label: 'All', count: mine.length },
    { key: 'todo', label: 'To Do', count: todo },
    { key: 'in_progress', label: 'In Progress', count: inProgress },
    { key: 'done', label: 'Done', count: done },
  ];

  const statsRow = (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex items-center gap-5">
        {[
          { label: 'Assigned', value: mine.length, icon: <ListTodo size={14} />, color: 'text-gray-700' },
          { label: 'In Progress', value: inProgress, icon: <ChevronRight size={14} />, color: 'text-blue-600' },
          { label: 'Completed', value: done, icon: <CheckCircle2 size={14} />, color: 'text-green-600' },
          { label: 'Overdue', value: overdueNow, icon: <AlertTriangle size={14} />, color: 'text-red-500' },
        ].map((s) => (
          <div key={s.label} className="flex items-center gap-2">
            <span className={s.color}>{s.icon}</span>
            <div>
              <p className={`text-lg font-bold leading-none ${s.color}`}>{s.value}</p>
              <p className="text-[10px] uppercase tracking-wide text-gray-400 mt-0.5">{s.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Completion ring */}
      <div className="flex items-center gap-3">
        <div className="relative h-14 w-14">
          <svg viewBox="0 0 36 36" className="h-14 w-14 -rotate-90">
            <circle cx="18" cy="18" r="15.5" fill="none" stroke="#e5e7eb" strokeWidth="4" />
            <circle
              cx="18" cy="18" r="15.5" fill="none"
              stroke={pct === 100 ? '#22c55e' : '#2563eb'}
              strokeWidth="4"
              strokeDasharray={`${(pct / 100) * 97.4} 97.4`}
              strokeLinecap="round"
            />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center text-[11px] font-bold text-gray-700">
            {pct}%
          </span>
        </div>
        <p className="text-[11px] text-gray-500">completed</p>
      </div>
    </div>
  );

  const progressBar = (
    <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
      <div
        className={`h-full rounded-full transition-all ${
          pct === 100 ? 'bg-green-500' : 'bg-blue-600'
        }`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );

  const filterRow = (
    <div className="flex flex-wrap gap-1.5">
      {filters.map((f) => (
        <button
          key={f.key}
          onClick={() => setFilter(f.key)}
          className={`text-xs px-2.5 py-1 rounded-full font-medium transition-colors border ${
            filter === f.key
              ? 'bg-slate-900 text-white border-slate-900'
              : 'bg-white text-gray-600 border-gray-200 hover:border-gray-400'
          }`}
        >
          {f.label} ({f.count})
        </button>
      ))}
    </div>
  );

  const taskRows = (scrollable: boolean) => (
    <div
      className={`bg-white rounded-xl border border-gray-200 shadow-sm divide-y divide-gray-100 overflow-hidden ${
        scrollable ? 'flex-1 min-h-0 flex flex-col' : ''
      }`}
    >
      <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-100 text-[11px] font-semibold text-gray-500 uppercase tracking-wide flex items-center justify-between">
        <span>{title} ({visible.length})</span>
        <span className="text-[10px] normal-case text-gray-400">tap a project chip to open it</span>
      </div>

      <div className={scrollable ? 'flex-1 min-h-0 overflow-y-auto' : ''}>
        {visible.length === 0 ? (
          <div className="py-10 text-center text-sm text-gray-400">{emptyLabel}</div>
        ) : (
          visible.map(({ task, project }) => {
            const overdue = task.status !== 'done' && task.due_date && new Date(task.due_date) < new Date();
            return (
              <div key={`${project.id}-${task.id}`} className="px-4 py-2.5 flex items-center gap-2.5 hover:bg-gray-50/60 transition-colors">
                {task.status === 'done' ? (
                  <CheckCircle2 size={15} className="text-green-500 shrink-0" />
                ) : (
                  <Circle size={15} className="text-gray-300 shrink-0" />
                )}

                <span
                  className={`text-sm truncate ${
                    task.status === 'done' ? 'line-through text-gray-400' : 'text-gray-800 font-medium'
                  }`}
                  title={task.title}
                >
                  {task.title}
                </span>

                {/* The project this task belongs to, always identified */}
                <button
                  onClick={() => onOpenProject?.(project)}
                  title={`View ${project.name} overview`}
                  className="text-[10px] px-2 py-1 rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 font-medium truncate max-w-[130px] shrink-0 transition-colors"
                >
                  {project.name}
                </button>

                <span className={`text-[10px] px-2 py-0.5 rounded font-medium shrink-0 ${priorityStyles[task.priority]}`}>
                  {task.priority}
                </span>
                <span className={`text-[10px] px-2 py-0.5 rounded border font-semibold shrink-0 ${statusStyles[task.status]}`}>
                  {task.status === 'done' ? 'Done' : task.status.replace('_', ' ')}
                </span>

                {task.due_date && (
                  <span className={`text-[11px] shrink-0 flex items-center gap-1 ${overdue ? 'text-red-500 font-semibold' : 'text-gray-400'}`}>
                    {new Date(task.due_date).toLocaleDateString()}
                  </span>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm py-10 text-center text-sm text-gray-400">
        Loading your tasks...
      </div>
    );
  }

  if (fill) {
    // Stretched variant: one tall card covering the whole dashboard column
    return (
      <div className="h-full bg-white rounded-xl border border-gray-200 shadow-sm p-5 flex flex-col gap-3 min-h-0">
        <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide">{title}</p>
        {statsRow}
        {progressBar}
        {filterRow}
        {taskRows(true)}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Personal progress snapshot */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
        {statsRow}
        <div className="mt-4">{progressBar}</div>
      </div>

      {/* Filters */}
      {filterRow}

      {/* Task list */}
      {taskRows(false)}
    </div>
  );
};

export default MyTasks;
