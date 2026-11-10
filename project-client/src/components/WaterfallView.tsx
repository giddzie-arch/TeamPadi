import React, { useMemo, useState } from 'react';
import { ArrowDown, Link2, Lock, Unlock, Trash2 } from 'lucide-react';
import api from '../api/client';
import type { Task } from '../types';
import { GuardrailDialog } from './GuardrailDialog';
import { AssigneeSelect } from './AssigneeSelect';
import { TaskTitle } from './TaskTitle';
import type { BoardProps } from './KanbanBoard';

const priorityStyles: Record<Task['priority'], string> = {
  high: 'bg-red-100 text-red-700',
  medium: 'bg-amber-100 text-amber-800',
  low: 'bg-gray-100 text-gray-600',
};

/**
 * Waterfall: order tasks into a sequential chain — roots first, then dependents.
 * Multiple roots run as parallel chains grouped by depth (topological-ish order).
 */
const orderForWaterfall = (tasks: Task[]): Task[] => {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const roots = tasks.filter((t) => !t.depends_on || !byId.has(t.depends_on));
  const ordered: Task[] = [...roots];
  const frontier = [...roots];

  while (frontier.length > 0) {
    const next = tasks.filter((t) => frontier.some((f) => f.id === t.depends_on) && !ordered.includes(t));
    if (next.length === 0) break;
    ordered.push(...next);
    frontier.splice(0, frontier.length, ...next);
  }

  // include orphans/cycles at the end just in case
  tasks.forEach((t) => {
    if (!ordered.includes(t)) ordered.push(t);
  });

  return ordered;
};

export const WaterfallView: React.FC<BoardProps> = ({
  tasks,
  members,
  canManage,
  currentUserId,
  onTasksChanged,
  onDelete,
  onReassign,
  onTaskCompleted,
}) => {
  /** Members move their own phases; owners/admins move anything */
  const isMine = (task: Task) =>
    canManage || (currentUserId != null && task.assignee?.id === currentUserId);

  const [error, setError] = useState('');
  const [guardrail, setGuardrail] = useState<{ task: Task; to: Task['status'] } | null>(null);

  const ordered = useMemo(() => orderForWaterfall(tasks), [tasks]);
  const byId = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);

  const isLocked = (task: Task): { locked: boolean; prerequisite?: Task } => {
    if (!task.depends_on) return { locked: false };
    const prereq = byId.get(task.depends_on);
    return { locked: Boolean(prereq && prereq.status !== 'done'), prerequisite: prereq };
  };

  const attemptStatus = async (task: Task, to: Task['status']) => {
    const { locked } = isLocked(task);
    if (locked && to !== 'todo') {
      setGuardrail({ task, to });
      return;
    }
    try {
      await api.patch<Task>(`/tasks/${task.id}`, { status: to });
      if (to === 'done') onTaskCompleted?.();
      onTasksChanged();
    } catch (err: any) {
      if (err.response?.data?.error_code === 'prerequisite_pending') {
        setGuardrail({ task, to });
      } else {
        setError(err.response?.data?.message || 'Failed to update phase.');
      }
    }
  };

  const pickPrerequisite = async (task: Task, value: string) => {
    try {
      await api.patch<Task>(`/tasks/${task.id}`, { depends_on: value ? Number(value) : null });
      onTasksChanged();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to set dependency.');
    }
  };

  if (tasks.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-dashed border-gray-300 p-10 text-center">
        <p className="text-sm text-gray-500">No phases defined yet.</p>
        <p className="text-xs text-gray-400 mt-1">Create tasks, then chain them with dependencies to form the delivery sequence.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="bg-red-50 text-red-700 p-2.5 rounded-md text-xs border border-red-200">{error}</div>
      )}

      <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 text-[11px] text-amber-800 flex items-center gap-2">
        <Link2 size={13} />
        Sequential delivery: a phase only unlocks when its prerequisite is fully complete.
      </div>

      <div className="space-y-0">
        {ordered.map((task, index) => {
          const { locked, prerequisite } = isLocked(task);

          return (
            <div key={task.id}>
              {index > 0 && (
                <div className="flex justify-start pl-8 py-1">
                  <ArrowDown size={14} className={task.status === 'done' ? 'text-green-500' : 'text-amber-400'} />
                </div>
              )}

              <div
                className={`bg-white rounded-xl border shadow-sm p-4 transition-all ${
                  task.status === 'done'
                    ? 'border-green-200 bg-green-50/40'
                    : locked
                    ? 'border-gray-200 opacity-80'
                    : 'border-amber-200 ring-1 ring-amber-100'
                }`}
              >
                <div className="flex flex-wrap items-center gap-3">
                  {/* Phase number */}
                  <span className={`h-8 w-8 rounded-lg flex items-center justify-center text-xs font-black shrink-0 ${
                    task.status === 'done'
                      ? 'bg-green-500 text-white'
                      : locked
                      ? 'bg-gray-100 text-gray-400'
                      : 'bg-amber-100 text-amber-700'
                  }`}>
                    {task.status === 'done' ? '✓' : index + 1}
                  </span>

                  {/* Title + dependency chip */}
                  <div className="min-w-0 flex-1">
                    <TaskTitle
                      task={task}
                      canManage={canManage}
                      onRenamed={() => onTasksChanged()}
                      className={`text-sm font-semibold truncate ${
                        task.status === 'done' ? 'text-gray-400' : 'text-gray-900'
                      }`}
                    />
                    <div className="flex flex-wrap items-center gap-2 mt-1">
                      <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${priorityStyles[task.priority]}`}>
                        {task.priority.toUpperCase()}
                      </span>
                      <span className="text-[10px] text-gray-400">
                        Start {new Date(task.created_at).toLocaleDateString()}
                        {task.due_date ? ` · End ${new Date(task.due_date).toLocaleDateString()}` : ''}
                      </span>
                      {task.assignee && canManage && onReassign ? (
                        <AssigneeSelect task={task} members={members} onReassign={onReassign} />
                      ) : (
                        task.assignee && (
                          <span className="text-[10px] text-gray-400" title={task.assignee.email}>{task.assignee.name}</span>
                        )
                      )}
                    </div>
                  </div>

                  {/* Locked badge */}
                  {locked ? (
                    <span className="text-[10px] px-2 py-1 rounded-full font-bold uppercase bg-gray-100 text-gray-500 flex items-center gap-1 border border-gray-200"
                      title={`Waiting on: ${prerequisite?.title ?? ''}`}>
                      <Lock size={10} /> Locked
                    </span>
                  ) : (
                    <span className="text-[10px] px-2 py-1 rounded-full font-bold uppercase bg-blue-50 text-blue-600 flex items-center gap-1 border border-blue-100">
                      <Unlock size={10} /> {task.status === 'done' ? 'Phase done' : 'Ready'}
                    </span>
                  )}

                  {/* Status control */}
                  <select
                    value={task.status}
                    disabled={!isMine(task)}
                    onChange={(e) => attemptStatus(task, e.target.value as Task['status'])}
                    className={`text-[11px] font-semibold rounded border px-2 py-1 disabled:opacity-60 ${
                      task.status === 'done'
                        ? 'bg-green-50 text-green-700 border-green-200'
                        : task.status === 'in_progress'
                        ? 'bg-blue-50 text-blue-700 border-blue-200'
                        : 'bg-gray-50 text-gray-600 border-gray-200'
                    } ${
                      locked ? 'opacity-60' : ''
                    }`}
                  >
                    <option value="todo">Queued</option>
                    <option value="in_progress">In progress</option>
                    <option value="done">Done</option>
                  </select>

                  {/* Dependency picker (owner) */}
                  {canManage && (
                    <select
                      value={task.depends_on ?? ''}
                      onChange={(e) => pickPrerequisite(task, e.target.value)}
                      title="Set prerequisite phase"
                      className="text-[10px] rounded border border-gray-200 px-2 py-1 bg-white text-gray-600 max-w-[150px]"
                    >
                      <option value="">No prerequisite</option>
                      {tasks
                        .filter((t) => t.id !== task.id)
                        .map((t) => (
                          <option key={t.id} value={t.id}>{t.title}</option>
                        ))}
                    </select>
                  )}

                  {canManage && onDelete && (
                    <button
                      onClick={() => onDelete(task.id)}
                      title="Delete task"
                      className="text-gray-300 hover:text-red-500 transition-colors"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <GuardrailDialog
        open={guardrail !== null}
        title="Prerequisite not finished"
        rule="Waterfall · Phase gating"
        explanation={
          guardrail
            ? `Waterfall runs in a strict sequence: "${guardrail.task.title}" has a prerequisite ("${byId.get(guardrail.task.depends_on ?? 0)?.title ?? 'previous phase'}") that is not complete yet. Advancing past an unfinished phase invalidates the plan and usually means rework later.`
            : ''
        }
        suggestion="Complete the prerequisite phase first. If this task no longer depends on it, an owner can change or clear the prerequisite with the dependency picker on the phase card."
        confirmLabel="Advance anyway (breaks the plan)"
        onConfirm={async () => {
          if (!guardrail) return;
          try {
            await api.patch<Task>(`/tasks/${guardrail.task.id}`, { status: guardrail.to });
            if (guardrail.to === 'done') onTaskCompleted?.();
            onTasksChanged();
          } catch (err: any) {
            setError(err.response?.data?.message || 'Failed to update phase.');
          }
        }}
        onClose={() => setGuardrail(null)}
      />
    </div>
  );
};

export default WaterfallView;
