import React from 'react';
import { CheckSquare, Square, Trash2 } from 'lucide-react';
import api from '../api/client';
import type { Task } from '../types';
import type { BoardProps } from './KanbanBoard';
import { AssigneeSelect } from './AssigneeSelect';
import { TaskTitle } from './TaskTitle';

const priorityStyles: Record<Task['priority'], string> = {
  high: 'bg-red-100 text-red-700',
  medium: 'bg-amber-100 text-amber-800',
  low: 'bg-gray-100 text-gray-600',
};

export const SimpleView: React.FC<BoardProps> = ({ tasks, members, canManage, currentUserId, onTasksChanged, onDelete, onReassign, onTaskCompleted }) => {
  /** Members tick their own tasks; owners/admins tick anything */
  const isMine = (task: Task) =>
    canManage || (currentUserId != null && task.assignee?.id === currentUserId);

  const toggle = async (task: Task) => {
    const to = task.status === 'done' ? 'todo' : 'done';
    try {
      await api.patch<Task>(`/tasks/${task.id}`, { status: to });
      if (to === 'done') onTaskCompleted?.();
      onTasksChanged();
    } catch (err: any) {
      // setErrors are surfaced by the parent in other views; keep simple mode silent-safe
      // eslint-disable-next-line no-console
      console.error(err);
    }
  };

  const done = tasks.filter((t) => t.status === 'done').length;
  const pct = tasks.length ? Math.round((done / tasks.length) * 100) : 0;

  if (tasks.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-dashed border-gray-300 p-10 text-center">
        <p className="text-sm text-gray-500">Your checklist is empty.</p>
        <p className="text-xs text-gray-400 mt-1">Add items above — anything worth doing goes on the list.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
        <div className="flex items-center justify-between text-xs font-semibold text-gray-700 mb-2">
          <span>Checklist progress</span>
          <span className="text-emerald-600">{done}/{tasks.length} · {pct}%</span>
        </div>
        <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm divide-y divide-gray-100 overflow-hidden">
        {tasks.map((task) => {
          const overdue = task.status !== 'done' && task.due_date && new Date(task.due_date) < new Date();
          return (
            <div
              key={task.id}
              onClick={() => isMine(task) && toggle(task)}
              className={`w-full px-5 py-3 flex items-center gap-3 group ${
                isMine(task) ? 'cursor-pointer hover:bg-gray-50/60' : 'cursor-default'
              }`}
            >
              {task.status === 'done' ? (
                <CheckSquare size={17} className="text-emerald-500 shrink-0" />
              ) : (
                <Square size={17} className="text-gray-300 group-hover:text-gray-400 transition-colors" />
              )}
              <TaskTitle
                task={task}
                canManage={canManage}
                onRenamed={() => onTasksChanged()}
                className={`flex-1 text-sm truncate font-medium ${
                  task.status === 'done' ? 'text-gray-400' : 'text-gray-800'
                }`}
              />

              {canManage && onReassign ? (
                <AssigneeSelect task={task} members={members} onReassign={onReassign} />
              ) : (
                task.assignee && (
                  <span className="text-[10px] text-gray-400 shrink-0" title={task.assignee.email}>
                    {task.assignee.name}
                  </span>
                )
              )}
              <span className={`text-[10px] px-2 py-0.5 rounded font-medium shrink-0 ${priorityStyles[task.priority]}`}>
                {task.priority}
              </span>
              {task.due_date && (
                <span className={`text-[11px] shrink-0 ${overdue ? 'text-red-500 font-semibold' : 'text-gray-400'}`}>
                  {new Date(task.due_date).toLocaleDateString()}
                </span>
              )}
              {canManage && onDelete && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(task.id);
                  }}
                  title="Delete task"
                  className="text-gray-300 hover:text-red-500 transition-colors shrink-0"
                >
                  <Trash2 size={14} />
                </button>
              )}
              {task.status === 'done' && task.completed_by && (
                <span
                  className="text-[10px] text-green-700 bg-green-50 border border-green-100 rounded px-1.5 py-0.5 flex items-center gap-1 shrink-0"
                  title={`Completed by ${task.completed_by.name}`}
                >
                  <CheckSquare size={9} /> {task.completed_by.name}
                </span>
              )}
            </div>
          );
        })}
      </div>

      <p className="text-[11px] text-gray-400 text-center">
        One click marks an item done — no ceremony needed.
      </p>
    </div>
  );
};

export default SimpleView;
