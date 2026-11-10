import React, { useState } from 'react';
import { MoveHorizontal, Flame, Trash2, CheckCircle2 } from 'lucide-react';
import api from '../api/client';
import type { Task } from '../types';
import { DEFAULT_WIP_LIMIT } from '../lib/methodologies';
import { GuardrailDialog } from './GuardrailDialog';
import { AssigneeSelect } from './AssigneeSelect';
import { TaskTitle } from './TaskTitle';

export interface BoardMember {
  id: number;
  name: string;
  email: string;
}

export interface BoardProps {
  projectId: number;
  tasks: Task[];
  members: BoardMember[];
  canManage: boolean;
  currentUserId?: number | null;
  onTasksChanged: () => void;
  /** owner/admin task deletion from the board cards */
  onDelete?: (taskId: number) => void;
  /** reassignment (with reason-modal flow, owned by the project workspace) */
  onReassign?: (taskId: number, member: BoardMember | null) => void;
  /** fired when any task reaches status done (drives the confetti celebration) */
  onTaskCompleted?: () => void;
}

const COLUMNS: { key: Task['status']; title: string; accent: string }[] = [
  { key: 'todo', title: 'To Do', accent: 'text-gray-500' },
  { key: 'in_progress', title: 'In Progress', accent: 'text-blue-600' },
  { key: 'done', title: 'Done', accent: 'text-green-600' },
];

const priorityStyles: Record<Task['priority'], string> = {
  high: 'bg-red-100 text-red-700',
  medium: 'bg-amber-100 text-amber-800',
  low: 'bg-gray-100 text-gray-600',
};

export const KanbanBoard: React.FC<BoardProps> = ({
  tasks,
  members,
  canManage,
  currentUserId,
  onTasksChanged,
  onDelete,
  onReassign,
  onTaskCompleted,
}) => {
  /** Members can move their own cards; owners/admins move anything */
  const isMine = (task: Task) =>
    canManage || (currentUserId != null && task.assignee?.id === currentUserId);

  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [dragOverCol, setDragOverCol] = useState<Task['status'] | null>(null);
  const [error, setError] = useState('');
  const [guardrail, setGuardrail] = useState<{
    taskId: number;
    to: Task['status'];
  } | null>(null);

  const inProgress = tasks.filter((t) => t.status === 'in_progress').length;
  const wipPct = Math.min(100, Math.round((inProgress / DEFAULT_WIP_LIMIT) * 100));
  const wipState = inProgress >= DEFAULT_WIP_LIMIT ? 'violation' : inProgress >= DEFAULT_WIP_LIMIT - 1 ? 'warning' : 'ok';

  const applyMove = async (taskId: number, to: Task['status']) => {
    try {
      const { data } = await api.patch<Task>(`/tasks/${taskId}`, { status: to });
      if (to === 'done') onTaskCompleted?.();
      onTasksChanged();
      return data;
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to move the card.');
      return null;
    }
  };

  const handleDrop = async (to: Task['status']) => {
    const taskId = draggingId;
    setDraggingId(null);
    setDragOverCol(null);
    if (!taskId) return;

    const task = tasks.find((t) => t.id === taskId);
    if (!task || task.status === to) return;

    // WIP guardrail: pulling work beyond the limit violates continuous-flow
    if (to === 'in_progress' && wipState === 'violation') {
      setGuardrail({ taskId, to: 'in_progress' });
      return;
    }

    await applyMove(taskId, to);
  };

  if (tasks.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-dashed border-gray-300 p-10 text-center">
        <p className="text-sm text-gray-500">The Kanban board is empty.</p>
        <p className="text-xs text-gray-400 mt-1">Add tasks to start pulling cards across the flow.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {error && (
        <div className="bg-red-50 text-red-700 p-2.5 rounded-md text-xs border border-red-200">{error}</div>
      )}

      {/* WIP indicator */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
        <div className="flex items-center justify-between gap-3 mb-2">
          <p className="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
            <MoveHorizontal size={13} className="text-blue-600" />
            WIP limit — In Progress {inProgress}/{DEFAULT_WIP_LIMIT}
          </p>
          {wipState === 'violation' && (
            <span className="text-[10px] px-2 py-0.5 rounded-full font-bold uppercase bg-red-100 text-red-700">
              WIP exceeded
            </span>
          )}
          {wipState === 'warning' && (
            <span className="text-[10px] px-2 py-0.5 rounded-full font-bold uppercase bg-amber-100 text-amber-700 flex items-center gap-1">
              <Flame size={10} /> Near limit
            </span>
          )}
        </div>
        <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${
              wipState === 'violation' ? 'bg-red-500' : wipState === 'warning' ? 'bg-amber-500' : 'bg-blue-600'
            }`}
            style={{ width: `${wipPct}%` }}
          />
        </div>
      </div>

      {/* Board columns */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {COLUMNS.map((col) => {
          const colTasks = tasks.filter((t) => t.status === col.key);
          return (
            <div
              key={col.key}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverCol(col.key);
              }}
              onDragLeave={() => setDragOverCol((prev) => (prev === col.key ? null : prev))}
              onDrop={() => handleDrop(col.key)}
              className={`bg-gray-50 rounded-xl border-2 border-dashed min-h-[220px] flex flex-col ${
                dragOverCol === col.key ? 'border-blue-400 bg-blue-50/40' : 'border-gray-200'
              }`}
            >
              <div className="px-4 py-2.5 flex items-center justify-between border-b border-gray-200">
                <p className={`text-xs font-bold uppercase tracking-wide ${col.accent}`}>{col.title}</p>
                <span className="text-[10px] font-semibold text-gray-400 bg-white rounded-full px-2 py-0.5 border border-gray-200">
                  {colTasks.length}
                </span>
              </div>
              <div className="p-3 space-y-2.5">
                {colTasks.map((task) => (
                  <div
                    key={task.id}
                    draggable={isMine(task)}
                    onDragStart={() => setDraggingId(task.id)}
                    onDragEnd={() => setDraggingId(null)}
                    className={`bg-white rounded-lg border border-gray-200 shadow-sm p-3 transition-all ${
                      isMine(task) ? 'cursor-grab active:cursor-grabbing hover:border-blue-300' : 'cursor-default'
                    } ${draggingId === task.id ? 'opacity-40' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <TaskTitle
                        task={task}
                        canManage={canManage}
                        onRenamed={() => onTasksChanged()}
                        className={`text-xs font-medium leading-snug ${
                          task.status === 'done' ? 'text-gray-400' : 'text-gray-800'
                        }`}
                      />
                      <div className="flex items-center gap-1 shrink-0">
                        <span className={`text-[9px] px-1.5 py-0.5 rounded font-semibold ${priorityStyles[task.priority]}`}>
                          {task.priority.toUpperCase()}
                        </span>
                        {canManage && onDelete && (
                          <button
                            onClick={() => onDelete(task.id)}
                            title="Delete task"
                            className="text-gray-300 hover:text-red-500 transition-colors"
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center justify-between mt-2.5">
                      {canManage && onReassign ? (
                        <AssigneeSelect task={task} members={members} onReassign={onReassign} />
                      ) : (
                        <span
                          className="text-[10px] flex items-center gap-1 text-gray-400"
                          title={task.assignee?.email}
                        >
                          <span className="h-4 w-4 rounded-full bg-slate-200 text-[8px] font-bold text-slate-600 flex items-center justify-center">
                            {(task.assignee?.name ?? '?').slice(0, 2).toUpperCase()}
                          </span>
                          {task.assignee?.name ?? 'Unassigned'}
                        </span>
                      )}
                      {task.due_date && (
                        <span className="text-[10px] text-gray-400">{new Date(task.due_date).toLocaleDateString()}</span>
                      )}
                    </div>
                    {task.status === 'done' && task.completed_by && (
                      <p className="mt-1.5 text-[10px] text-green-700 bg-green-50 border border-green-100 rounded px-1.5 py-0.5 flex items-center gap-1 w-fit">
                        <CheckCircle2 size={9} /> Completed by {task.completed_by.name}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <GuardrailDialog
        open={guardrail !== null}
        title="WIP limit reached"
        rule="Kanban · Work In Progress limit"
        explanation="Kanban enforces a cap on the In Progress column. Pulling a new card when all slots are taken builds hidden inventory: unfinished work piles up, cycle times grow and blockers stay invisible."
        suggestion="Finish or reassign a card currently In Progress before pulling the next one. If this work truly cannot wait, complete one card to free a slot."
        confirmLabel="Pull anyway (breaks the rule)"
        onConfirm={() => guardrail && applyMove(guardrail.taskId, 'in_progress')}
        onClose={() => setGuardrail(null)}
      />
    </div>
  );
};

export default KanbanBoard;
