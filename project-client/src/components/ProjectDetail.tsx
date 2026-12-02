import React, { useEffect, useState } from 'react';
import { ArrowLeft, Plus, Timer, Pencil, RefreshCw } from 'lucide-react';
import api from '../api/client';
import type { Methodology, Project, Task } from '../types';
import { methodologyOf } from '../lib/methodologies';
import { ConfettiBurst } from './ConfettiBurst';
import { MethodologyBanner } from './MethodologyBanner';
import { KanbanBoard } from './KanbanBoard';
import { ScrumBoard } from './ScrumBoard';
import { WaterfallView } from './WaterfallView';
import { SimpleView } from './SimpleView';

interface ProjectDetailProps {
  project: Project;
  onBack: () => void;
  onProjectUpdated: () => void;
  canManage: boolean;
  userRole: 'owner' | 'admin' | 'member';
  currentUserId?: number | null;
}

interface Member {
  id: number;
  name: string;
  email: string;
  role?: 'owner' | 'admin' | 'member';
}

export const ProjectDetail: React.FC<ProjectDetailProps> = ({
  project,
  onBack,
  onProjectUpdated,
  canManage,
  userRole,
  currentUserId,
}) => {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [dueDate, setDueDate] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Reassignment w/ reason flow
  const [pendingReassign, setPendingReassign] = useState<{
    taskId: number;
    task: Task;
    member: Member | null;
  } | null>(null);
  const [reassignReason, setReassignReason] = useState('');
  const [reassignError, setReassignError] = useState('');
  const [reassigning, setReassigning] = useState(false);
  const [successFlash, setSuccessFlash] = useState('');
  const [celebrationId, setCelebrationId] = useState(0);

  // Project (name/description/status) editing
  const [editingProject, setEditingProject] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftDesc, setDraftDesc] = useState('');
  const [draftStatus, setDraftStatus] = useState<Project['status']>(project.status);
  const [savingProject, setSavingProject] = useState(false);

  const fetchTasks = async () => {
    try {
      setLoading(true);
      const { data } = await api.get<Task[]>(`/projects/${project.id}/tasks`);
      setTasks(data);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to fetch tasks.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTasks();
    api.get<Member[]>('/organization/members').then((res) => setMembers(res.data)).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.id]);

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setError('');
    setSaving(true);
    try {
      const { data } = await api.post<Task>(`/projects/${project.id}/tasks`, {
        title,
        priority,
        status: 'todo',
        due_date: dueDate || null,
        assigned_to: assignedTo ? Number(assignedTo) : null,
      });
      setTasks((prev) => [data, ...prev]);
      setTitle('');
      setPriority('medium');
      setDueDate('');
      setAssignedTo('');
      onProjectUpdated();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to create task.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftName.trim()) return;
    setSavingProject(true);
    setError('');
    try {
      await api.put(`/projects/${project.id}`, {
        name: draftName.trim(),
        description: draftDesc.trim() || null,
        status: draftStatus,
      });
      setEditingProject(false);
      onProjectUpdated();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to update project.');
    } finally {
      setSavingProject(false);
    }
  };

  // Step 1: owner picks a member — the reassignment is only performed after a reason is given
  const handleReassign = (taskId: number, member: Member | null) => {
    const task = tasks.find((t) => t.id === taskId);
    if (!task || member?.id === task.assigned_to) return;
    setPendingReassign({ taskId, task, member });
    setReassignReason('');
    setReassignError('');
  };

  // Step 2: send it to the API with the mandatory reason
  const confirmReassign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingReassign) return;

    const { taskId, member } = pendingReassign;
    const reason = reassignReason.trim();
    if (!reason) {
      setReassignError('A reason is required for reassigning a task.');
      return;
    }

    const previous = tasks;
    setReassigning(true);
    setReassignError('');
    // Optimistic update
    setTasks((prev) => prev.map((t) => (t.id === taskId ? {
      ...t,
      assigned_to: member?.id ?? null,
      assignee: member ?? null,
    } : t)));
    try {
      const { data } = await api.post<{ task: Task; message: string }>(`/tasks/${taskId}/reassign`, {
        assigned_to: member?.id ?? null,
        reason,
      });
      setTasks((prev) => prev.map((t) => (t.id === taskId ? data.task : t)));
      setPendingReassign(null);
      setSuccessFlash(data.message || 'Task reassigned. Notification sent.');
      window.setTimeout(() => setSuccessFlash(''), 4000);
      onProjectUpdated();
    } catch (err: any) {
      setTasks(previous);
      setReassignError(err.response?.data?.message || 'Failed to reassign task.');
    } finally {
      setReassigning(false);
    }
  };

  const handleDeleteTask = async (taskId: number) => {
    try {
      await api.delete(`/tasks/${taskId}`);
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
      onProjectUpdated();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to delete task.');
    }
  };

  const methodology = methodologyOf(project.methodology);

  const refreshBoards = async () => {
    await fetchTasks();
    onProjectUpdated();
  };

  const handleSwitchMethodology = async (m: Methodology) => {
    setError('');
    try {
      await api.put(`/projects/${project.id}`, {
        name: project.name,
        description: project.description,
        status: project.status,
        methodology: m,
      });
      onProjectUpdated();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to switch methodology.');
    }
  };

  const done = tasks.filter((t) => t.status === 'done').length;
  const inProgress = tasks.filter((t) => t.status === 'in_progress').length;
  const todo = tasks.filter((t) => t.status === 'todo').length;
  const pct = tasks.length ? Math.round((done / tasks.length) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <button
        onClick={onBack}
        className="flex items-center gap-1.5 text-xs font-medium text-gray-500 hover:text-blue-600 transition-colors"
      >
        <ArrowLeft size={14} />
        Back to Projects
      </button>

      {/* Project header — editable by owner/admin */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            {editingProject ? (
              <form
                onSubmit={handleSaveProject}
                className="space-y-2.5"
              >
                <input
                  type="text"
                  required
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  placeholder="Project name"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm font-semibold focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                <textarea
                  rows={2}
                  value={draftDesc}
                  onChange={(e) => setDraftDesc(e.target.value)}
                  placeholder="Description"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm resize-none focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wide text-gray-400 mb-1">Status</label>
                  <select
                    value={draftStatus}
                    onChange={(e) => setDraftStatus(e.target.value as Project['status'])}
                    className="w-full sm:w-52 px-3 py-2 border border-gray-300 rounded-md text-sm bg-white"
                  >
                    <option value="draft">Draft</option>
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Completed</option>
                  </select>
                </div>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={savingProject}
                    className="px-3.5 py-1.5 bg-blue-600 text-white rounded-md text-xs font-semibold hover:bg-blue-700 disabled:opacity-50"
                  >
                    {savingProject ? 'Saving...' : 'Save changes'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingProject(false)}
                    disabled={savingProject}
                    className="px-3.5 py-1.5 rounded-md text-xs font-semibold text-gray-600 hover:bg-gray-100 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="flex items-center gap-2.5">
                  <h2 className="text-xl font-bold text-gray-900">{project.name}</h2>
                  <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold uppercase bg-blue-100 text-blue-700">
                    {project.status.replace('_', ' ')}
                  </span>
                  {canManage && (
                    <button
                      onClick={() => {
                        setDraftName(project.name);
                        setDraftDesc(project.description ?? '');
                        setDraftStatus(project.status);
                        setEditingProject(true);
                      }}
                      title="Edit project name and description"
                      className="text-gray-400 hover:text-blue-600 transition-colors"
                    >
                      <Pencil size={14} />
                    </button>
                  )}
                </div>
                <p className="text-xs text-gray-500 mt-1 max-w-xl">
                  {project.description || 'No description provided.'}
                </p>
              </>
            )}
          </div>

          {/* Tidy stat row */}
          <div className="flex items-center gap-5">
            {[
              { label: 'To Do', value: todo, color: 'text-gray-500' },
              { label: 'In Progress', value: inProgress, color: 'text-blue-600' },
              { label: 'Done', value: done, color: 'text-green-600' },
            ].map((s) => (
              <div key={s.label} className="text-center">
                <p className={`text-lg font-bold ${s.color}`}>{s.value}</p>
                <p className="text-[10px] uppercase tracking-wide text-gray-400">{s.label}</p>
              </div>
            ))}
            <div className="w-24">
              <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${pct === 100 ? 'bg-green-500' : 'bg-blue-600'}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
              <p className="text-[10px] text-gray-400 text-center mt-1">{pct}% complete</p>
            </div>
          </div>
        </div>
      </div>

      {successFlash && (
        <div className="bg-green-50 text-green-700 p-3 rounded-md text-sm border border-green-200">{successFlash}</div>
      )}
      {error && (
        <div className="bg-red-50 text-red-700 p-3 rounded-md text-sm border border-red-200">{error}</div>
      )}

      {/* Add task — owner/admin only, clean two-row layout */}
      {canManage && (
      <form onSubmit={handleCreateTask} className="bg-white rounded-xl border border-gray-200 shadow-sm p-4 space-y-3">
        <div className="flex gap-2">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="What needs to be done?"
            className="flex-1 px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 bg-blue-600 text-white rounded-md text-xs font-semibold hover:bg-blue-700 disabled:opacity-50 shrink-0"
          >
            <span className="flex items-center gap-1.5">
              {saving ? <Timer size={14} /> : <Plus size={14} strokeWidth={2.5} />}
              {saving ? 'Adding' : 'Add Task'}
            </span>
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as any)}
            className="px-2.5 py-2 border border-gray-300 rounded-md text-xs bg-white"
          >
            <option value="low">Low priority</option>
            <option value="medium">Medium priority</option>
            <option value="high">High priority</option>
          </select>
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="px-2.5 py-2 border border-gray-300 rounded-md text-xs text-gray-600"
          />
          <select
            value={assignedTo}
            onChange={(e) => setAssignedTo(e.target.value)}
            className="px-2.5 py-2 border border-gray-300 rounded-md text-xs bg-white"
          >
            <option value="">Unassigned</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>
        </div>
      </form>
      )}
      {!canManage && (
        <p className="text-[11px] text-gray-400">
          Task creation is limited to project owners and admins.
        </p>
      )}

      {/* Methodology container — grid driven by project.methodology */}
      <div className="space-y-4">
        <MethodologyBanner
          methodology={methodology}
          projectName={project.name}
          projectId={project.id}
          userRole={userRole}
          hasAssignments={currentUserId != null && tasks.some((t) => t.assignee?.id === currentUserId)}
          onSwitchMethodology={canManage ? handleSwitchMethodology : undefined}
        />

        {loading ? (
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm py-10 text-center text-sm text-gray-400">
            Loading workspace...
          </div>
        ) : (
          <>
            {methodology === 'kanban' && (
              <KanbanBoard
                projectId={project.id}
                tasks={tasks}
                members={members}
                canManage={canManage}
                currentUserId={currentUserId}
                onTasksChanged={refreshBoards}
                onDelete={canManage ? (id) => handleDeleteTask(id) : undefined}
                onReassign={canManage ? (id, member) => handleReassign(id, member) : undefined}
                onTaskCompleted={() => setCelebrationId((prev) => prev + 1)}
              />
            )}
            {methodology === 'scrum' && (
              <ScrumBoard
                projectId={project.id}
                tasks={tasks}
                members={members}
                canManage={canManage}
                currentUserId={currentUserId}
                onTasksChanged={refreshBoards}
                onDelete={canManage ? (id) => handleDeleteTask(id) : undefined}
                onReassign={canManage ? (id, member) => handleReassign(id, member) : undefined}
                onTaskCompleted={() => setCelebrationId((prev) => prev + 1)}
              />
            )}
            {methodology === 'waterfall' && (
              <WaterfallView
                projectId={project.id}
                tasks={tasks}
                members={members}
                canManage={canManage}
                currentUserId={currentUserId}
                onTasksChanged={refreshBoards}
                onDelete={canManage ? (id) => handleDeleteTask(id) : undefined}
                onReassign={canManage ? (id, member) => handleReassign(id, member) : undefined}
                onTaskCompleted={() => setCelebrationId((prev) => prev + 1)}
              />
            )}
            {methodology === 'simple' && (
              <SimpleView
                projectId={project.id}
                tasks={tasks}
                members={members}
                canManage={canManage}
                currentUserId={currentUserId}
                onTasksChanged={refreshBoards}
                onDelete={canManage ? (id) => handleDeleteTask(id) : undefined}
                onReassign={canManage ? (id, member) => handleReassign(id, member) : undefined}
                onTaskCompleted={() => setCelebrationId((prev) => prev + 1)}
              />
            )}
          </>
        )}
      </div>

      {/* Reassignment reason modal */}
      {pendingReassign && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={confirmReassign}
            className="bg-white rounded-xl shadow-xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-lg bg-blue-100 flex items-center justify-center">
                <RefreshCw size={18} className="text-blue-600" />
              </div>
              <div>
                <h3 className="text-base font-bold text-gray-900">Reassign task</h3>
                <p className="text-xs text-gray-500 truncate max-w-[320px]">{pendingReassign.task.title}</p>
              </div>
            </div>

            <div className="bg-gray-50 border border-gray-100 rounded-md px-3 py-2 text-xs text-gray-600">
              {pendingReassign.task.assignee ? (
                <>
                  Currently assigned to:{' '}
                  <span className="font-semibold">{pendingReassign.task.assignee.name}</span>
                </>
              ) : (
                'Currently unassigned'
              )}
              {' → '}
              {pendingReassign.member ? (
                <span className="font-semibold">{pendingReassign.member.name}</span>
              ) : (
                'Unassigned'
              )}
            </div>

            <div>
              <label htmlFor="reassign-reason" className="block text-xs font-semibold text-gray-700 uppercase tracking-wide">
                Reason <span className="text-red-500">*</span>
              </label>
              <textarea
                id="reassign-reason"
                required
                rows={3}
                autoFocus
                value={reassignReason}
                onChange={(e) => setReassignReason(e.target.value)}
                placeholder="e.g. Team member is on leave, worked better in this area, workload rebalancing..."
                className="mt-1.5 w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-blue-500 resize-none"
              />
              <p className="mt-1.5 text-[11px] text-gray-400">
                This reason will be forwarded to the current assignee before the change. The new assignee
                will also get an assignment notification.
              </p>
            </div>

            {reassignError && (
              <div className="p-2.5 bg-red-50 text-red-700 text-xs rounded border border-red-200">
                {reassignError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingReassign(null)}
                disabled={reassigning}
                className="px-4 py-2 rounded-md text-xs font-semibold text-gray-600 hover:bg-gray-100 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reassigning || !reassignReason.trim()}
                className="px-4 py-2 bg-blue-600 text-white rounded-md text-xs font-semibold hover:bg-blue-700 disabled:opacity-50"
              >
                {reassigning ? 'Reassigning...' : 'Confirm reassignment'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confectionary celebrating task completion */}
      {celebrationId > 0 && (
        <ConfettiBurst
          id={celebrationId}
          message="Task completed! Nice work — the team has been notified."
          onDone={() => setCelebrationId(0)}
        />
      )}
    </div>
  );
};
