import React from 'react';
import { UserCog } from 'lucide-react';
import type { Task } from '../types';
import type { BoardMember } from './KanbanBoard';

interface AssigneeSelectProps {
  task: Task;
  members: BoardMember[];
  onReassign: (taskId: number, member: BoardMember | null) => void;
}

/** Shared owner/admin reassign control used inside the methodology boards */
export const AssigneeSelect: React.FC<AssigneeSelectProps> = ({ task, members, onReassign }) => (
  <span
    className="inline-flex items-center gap-1 text-[10px] rounded-full border border-gray-200 bg-white text-gray-600 px-2 py-1 max-w-[150px] hover:border-blue-400 transition-colors"
    title="Reassign task (requires a reason)"
  >
    <UserCog size={11} className="text-gray-400 shrink-0" />
    <select
      value={task.assigned_to ?? ''}
      onChange={(e) => {
        const id = Number(e.target.value);
        const member = members.find((m) => m.id === id) ?? null;
        onReassign(task.id, member);
      }}
      className="bg-transparent text-[10px] font-medium text-gray-600 max-w-[120px] truncate focus:outline-none"
    >
      <option value="">Unassigned</option>
      {task.assignee && <option value={task.assignee.id}>{task.assignee.name}</option>}
      {members
        .filter((m) => m.id !== task.assigned_to)
        .map((m) => (
          <option key={m.id} value={m.id}>{m.name}</option>
        ))}
    </select>
  </span>
);

export default AssigneeSelect;
