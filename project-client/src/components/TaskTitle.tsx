import React, { useState } from 'react';
import { Pencil } from 'lucide-react';
import api from '../api/client';
import type { Task } from '../types';

interface TaskTitleProps {
  task: Task;
  canManage: boolean;
  className?: string;
  onRenamed?: () => void;
}

/** Shared inline task rename control used inside the methodology boards */
export const TaskTitle: React.FC<TaskTitleProps> = ({ task, canManage, className = '', onRenamed }) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(task.title);

  const save = async () => {
    setEditing(false);
    const next = draft.trim();
    if (!next || next === task.title) return;
    try {
      await api.patch<Task>(`/tasks/${task.id}`, { title: next });
      onRenamed?.();
    } catch (err: any) {
      // eslint-disable-next-line no-console
      console.error('Rename failed', err);
    }
  };

  if (editing) {
    return (
      <input
        autoFocus
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            save();
          }
          if (e.key === 'Escape') setEditing(false);
        }}
        onBlur={save}
        onClick={(e) => e.stopPropagation()}
        className={`text-sm px-2 py-1 border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500 ${className}`}
      />
    );
  }

  return (
    <span className={`inline-flex items-center gap-1 min-w-0 ${className}`}>
      <span className={task.status === 'done' ? 'line-through' : undefined}>{task.title}</span>
      {canManage && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            setDraft(task.title);
            setEditing(true);
          }}
          title="Edit task name"
          className="text-gray-300 hover:text-blue-600 transition-colors shrink-0"
        >
          <Pencil size={11} />
        </button>
      )}
    </span>
  );
};

export default TaskTitle;
