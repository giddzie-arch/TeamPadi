import React, { useEffect, useState } from 'react';
import { Zap, Play, CheckCircle2, ListChecks, Minus, Plus, History, PanelRightClose, X, Trash2 } from 'lucide-react';
import api from '../api/client';
import type { Sprint, Task } from '../types';
import { GuardrailDialog } from './GuardrailDialog';
import type { BoardProps } from './KanbanBoard';
import { AssigneeSelect } from './AssigneeSelect';
import { TaskTitle } from './TaskTitle';

const priorityStyles: Record<Task['priority'], string> = {
  high: 'bg-red-100 text-red-700',
  medium: 'bg-amber-100 text-amber-800',
  low: 'bg-gray-100 text-gray-600',
};

export const ScrumBoard: React.FC<BoardProps> = ({
  projectId,
  tasks,
  members,
  canManage,
  currentUserId,
  onTasksChanged,
  onDelete,
  onReassign,
  onTaskCompleted,
}) => {
  /** Members move their own cards; owners/admins move anything */
  const isMine = (task: Task) =>
    canManage || (currentUserId != null && task.assignee?.id === currentUserId);

  const [sprints, setSprints] = useState<Sprint[]>([]);
  const [backlogOpen, setBacklogOpen] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [completeDialog, setCompleteDialog] = useState(false);

  const fetchSprints = async () => {
    try {
      const { data } = await api.get<Sprint[]>(`/projects/${projectId}/sprints`);
      setSprints(data);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to load sprints.');
    }
  };

  useEffect(() => {
    fetchSprints();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, tasks.length]);

  const activeSprint = sprints.find((s) => !s.completed_at) ?? null;
  const pastSprints = sprints.filter((s) => s.completed_at);
  const sprintTasks = activeSprint ? tasks.filter((t) => t.sprint_id === activeSprint.id) : [];
  const backlog = tasks.filter((t) => t.sprint_id === null && t.status === 'todo');

  const sprintPoints = sprintTasks.reduce((sum, t) => sum + (t.story_points ?? 0), 0);
  const donePoints = sprintTasks
    .filter((t) => t.status === 'done')
    .reduce((sum, t) => sum + (t.story_points ?? 0), 0);

  const run = async (fn: () => Promise<unknown>, successMsg?: string) => {
    setBusy(true);
    setError('');
    try {
      await fn();
      await fetchSprints();
      onTasksChanged();
      if (successMsg) setSuccessFlash(successMsg);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Sprint action failed.');
    } finally {
      setBusy(false);
    }
  };

  const [successFlash, setSuccessFlash] = useState('');

  const startSprint = () => run(() => api.post(`/projects/${projectId}/sprints`), 'Sprint started.');
  const completeSprint = () =>
    activeSprint &&
    run(() => api.post(`/sprints/${activeSprint.id}/complete`), 'Sprint completed — unfinished work returned to the backlog.');

  const bumpPoints = (task: Task, delta: number) =>
    run(async () => {
      const current = task.story_points ?? 0;
      const next = Math.max(0, Math.min(21, current + delta));
      await api.patch(`/tasks/${task.id}`, { story_points: next });
    });

  const TaskCard: React.FC<{ task: Task }> = ({ task }) => (
    <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-3">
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
            <span className="h-4 w-4 rounded-full bg-violet-100 text-[8px] font-bold text-violet-700 flex items-center justify-center">
              {(task.assignee?.name ?? '?').slice(0, 2).toUpperCase()}
            </span>
            {task.assignee?.name ?? 'Unassigned'}
          </span>
        )}
        {canManage ? (
          <span className="flex items-center gap-1 text-[10px] font-semibold text-violet-700 bg-violet-50 border border-violet-100 rounded-full px-1.5">
            <button onClick={() => bumpPoints(task, -1)} title="Remove a story point" className="hover:text-violet-900 px-0.5"><Minus size={10} /></button>
            {task.story_points ?? 0} SP
            <button onClick={() => bumpPoints(task, 1)} title="Add a story point" className="hover:text-violet-900 px-0.5"><Plus size={10} /></button>
          </span>
        ) : (
          <span className="text-[10px] font-semibold text-violet-700 bg-violet-50 border border-violet-100 rounded-full px-2">
            {task.story_points ?? 0} SP
          </span>
        )}
      </div>
      <div className="mt-2">
        <select
          value={task.status}
          disabled={!isMine(task)}
          onChange={(e) => {
            const to = e.target.value;
            run(async () => {
              await api.patch(`/tasks/${task.id}`, { status: to });
              if (to === 'done') onTaskCompleted?.();
            }, undefined);
          }}
          className={`text-[10px] font-semibold rounded border px-2 py-0.5 w-full disabled:opacity-60 ${
            task.status === 'done'
              ? 'bg-green-50 text-green-700 border-green-200'
              : task.status === 'in_progress'
              ? 'bg-blue-50 text-blue-700 border-blue-200'
              : 'bg-gray-50 text-gray-600 border-gray-200'
          }`}
        >
          <option value="todo">To Do</option>
          <option value="in_progress">In Progress</option>
          <option value="done">Done</option>
        </select>
        {task.status === 'done' && task.completed_by && (
          <p className="mt-1.5 text-[10px] text-green-700 bg-green-50 border border-green-100 rounded px-1.5 py-0.5 flex items-center gap-1 w-fit">
            <CheckCircle2 size={9} /> Completed by {task.completed_by.name}
          </p>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {error && (
        <div className="bg-red-50 text-red-700 p-2.5 rounded-md text-xs border border-red-200">{error}</div>
      )}
      {successFlash && (
        <div className="bg-green-50 text-green-700 p-2.5 rounded-md text-xs border border-green-200">{successFlash}</div>
      )}

      {/* Active sprint header */}
      <div className="bg-violet-50 rounded-xl border border-violet-200 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-violet-500 flex items-center gap-1.5">
              <Zap size={13} /> Active sprint
            </p>
            {activeSprint ? (
              <>
                <h3 className="text-base font-bold text-violet-900">{activeSprint.name}</h3>
                <p className="text-[11px] text-violet-600">
                  {activeSprint.starts_at ? new Date(activeSprint.starts_at).toLocaleDateString() : '—'}
                  {activeSprint.ends_at ? ` → ${new Date(activeSprint.ends_at).toLocaleDateString()}` : ' · open-ended'}
                  {' · '}Story points {donePoints}/{sprintPoints}
                </p>
              </>
            ) : (
              <h3 className="text-base font-bold text-violet-900">No sprint running</h3>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setBacklogOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-white border border-violet-200 text-violet-700 hover:bg-violet-100"
            >
              <ListChecks size={13} /> Backlog ({backlog.length})
            </button>

            {canManage && !activeSprint && (
              <button
                disabled={busy}
                onClick={startSprint}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-violet-600 text-white hover:bg-violet-700 disabled:opacity-50"
              >
                <Play size={12} /> Start sprint
              </button>
            )}
            {canManage && activeSprint && (
              <button
                disabled={busy}
                onClick={() => setCompleteDialog(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-green-600 text-white hover:bg-green-700 disabled:opacity-50"
              >
                <CheckCircle2 size={12} /> Complete sprint
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Board: sprint tasks by status, or empty state */}
      {activeSprint && sprintTasks.length === 0 ? (
        <div className="bg-white rounded-xl border border-dashed border-violet-300 p-10 text-center">
          <p className="text-sm text-gray-500">Sprint scope is empty.</p>
          <p className="text-xs text-gray-400 mt-1">Pull stories from the backlog into the sprint (owners can do this from the backlog drawer).</p>
        </div>
      ) : activeSprint ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {(['todo', 'in_progress', 'done'] as const).map((col) => {
            const colTasks = sprintTasks.filter((t) => t.status === col);
            return (
              <div key={col} className="bg-gray-50 rounded-xl border border-gray-200 min-h-[160px] flex flex-col">
                <div className="px-4 py-2.5 flex items-center justify-between border-b border-gray-200">
                  <p className={`text-xs font-bold uppercase tracking-wide ${
                    col === 'done' ? 'text-green-600' : col === 'in_progress' ? 'text-blue-600' : 'text-gray-500'
                  }`}>
                    {col.replace('_', ' ')}
                  </p>
                  <span className="text-[10px] font-semibold text-gray-400 bg-white rounded-full px-2 py-0.5 border border-gray-200">
                    {colTasks.length}
                  </span>
                </div>
                <div className="p-3 space-y-2.5">
                  {colTasks.map((t) => <TaskCard key={t.id} task={t} />)}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-dashed border-gray-300 p-10 text-center">
          <p className="text-sm text-gray-500">Start a sprint to see it here.</p>
          <p className="text-xs text-gray-400 mt-1">The sprint view shows committed stories with their story points while they move through the board.</p>
        </div>
      )}

      {/* Past sprints */}
      {pastSprints.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm divide-y divide-gray-100">
          <p className="px-4 py-2.5 text-[11px] font-semibold text-gray-500 uppercase tracking-wide flex items-center gap-1.5 border-b border-gray-100">
            <History size={12} /> Sprint history
          </p>
          {pastSprints.map((s) => (
            <div key={s.id} className="px-4 py-2 flex items-center justify-between text-xs">
              <span className="font-medium text-gray-700">{s.name}</span>
              <span className="text-[10px] text-gray-400">
                {s.starts_at ? new Date(s.starts_at).toLocaleDateString() : '—'} →{' '}
                {s.completed_at ? new Date(s.completed_at).toLocaleDateString() : ''}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Backlog drawer */}
      {backlogOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={() => setBacklogOpen(false)}>
          <div
            className="bg-white w-full max-w-sm h-full shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between">
              <p className="text-sm font-bold text-gray-900 flex items-center gap-1.5">
                <PanelRightClose size={15} className="text-violet-600" /> Backlog ({backlog.length})
              </p>
              <button onClick={() => setBacklogOpen(false)} className="text-gray-400 hover:text-gray-600"><X size={16} /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {backlog.length === 0 ? (
                <p className="text-xs text-gray-400 text-center py-8">No untouched stories — the backlog is clear.</p>
              ) : (
                backlog.map((task) => (
                  <div key={task.id} className="bg-gray-50 rounded-lg border border-gray-200 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-medium text-gray-800">{task.title}</p>
                      <span className={`text-[9px] px-1.5 py-0.5 rounded font-semibold shrink-0 ${priorityStyles[task.priority]}`}>
                        {task.priority.toUpperCase()}
                      </span>
                    </div>
                    <div className="flex items-center justify-between mt-2">
                      <span className="text-[10px] text-gray-400">{task.due_date ? new Date(task.due_date).toLocaleDateString() : 'no due date'}</span>
                      <input
                        type="number"
                        min={0}
                        max={21}
                        placeholder="SP"
                        defaultValue=""
                        onKeyDown={(e) => {
                          if (e.key !== 'Enter') return;
                          e.preventDefault();
                          const v = Number((e.target as HTMLInputElement).value);
                          run(async () => {
                            await api.patch(`/tasks/${task.id}`, { sprint_id: activeSprint?.id ?? null, story_points: Number.isFinite(v) ? v : null });
                          }, activeSprint ? 'Story pulled into the sprint.' : 'Start a sprint first.');
                        }}
                        className="w-14 px-1.5 py-1 text-[10px] border border-violet-200 rounded focus:outline-none focus:ring-1 focus:ring-violet-400"
                        title={activeSprint ? 'Story points, then press Enter to pull into sprint' : 'Start a sprint first'}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
            {activeSprint && canManage && backlog.length > 0 && (
              <div className="p-3 border-t border-gray-200">
                <p className="text-[10px] text-gray-400 text-center">
                  Set story points and press Enter to pull a story into {activeSprint.name}.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Scrum guardrail: sprint completion behavior */}
      <GuardrailDialog
        open={completeDialog}
        title="Complete this sprint?"
        rule="Scrum · Fixed sprint scope"
        explanation="In Scrum the sprint scope is protected: work is either finished or returned to the backlog. Finishing now will move any incomplete sprint stories back to the backlog (reset to To Do) so they are consciously re-planned instead of slipping into the next sprint silently."
        suggestion="Run the review first, then confirm. Unfinished stories will appear in your backlog — re-estimate and pull the important ones into the next sprint."
        confirmLabel={activeSprint ? `Complete ${activeSprint.name}` : undefined}
        onConfirm={completeSprint}
        onClose={() => setCompleteDialog(false)}
      />
    </div>
  );
};

export default ScrumBoard;
